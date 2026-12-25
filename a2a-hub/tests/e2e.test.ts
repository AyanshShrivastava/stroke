import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startHubServer } from "../src/server.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

function parseToolJson(result: Awaited<ReturnType<Client["callTool"]>>) {
  const content = result.content as Array<{ type: string; text?: string }>;
  assert.ok(content.length > 0 && content[0].text, "Expected text content from MCP tool");
  return JSON.parse(content[0].text);
}

async function connectPeerClient(baseUrl: string, agentId: string) {
  const client = new Client({
    name: `test-${agentId}`,
    version: "1.0.0",
  });
  const transport = new StreamableHTTPClientTransport(
    new URL(`${baseUrl}/mcp/${agentId}`)
  );
  await client.connect(transport);
  return {
    client,
    transport,
    call: async (name: string, args: Record<string, unknown> = {}) =>
      client.callTool({ name, arguments: args }),
  };
}

test("Peer-to-Peer A2A Hub full multi-agent collaboration, concurrency, review, handoff, SSE, and persistence", async () => {
  const tempDir = mkdtempSync(join(tmpdir(), "a2a-hub-test-"));
  const dbPath = join(tempDir, "hub.db");

  let hub = await startHubServer({ port: 0, host: "127.0.0.1", dbPath });
  const sseEvents: string[] = [];
  const sseAbort = new AbortController();

  // Start listening to live dashboard SSE stream
  const sseTask = (async () => {
    const res = await fetch(`${hub.baseUrl}/api/events`, {
      signal: sseAbort.signal,
    });
    assert.equal(res.status, 200);
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += dec.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";
        for (const chunk of parts) {
          if (chunk.includes("event:")) {
            sseEvents.push(chunk);
          }
        }
      }
    } catch {
      // Aborted at end of test
    }
  })();

  const antigravity = await connectPeerClient(hub.baseUrl, "antigravity");
  const freebuff = await connectPeerClient(hub.baseUrl, "freebuff");
  const copilot = await connectPeerClient(hub.baseUrl, "copilot");

  try {
    // 1. Register all three peers concurrently with distinct capabilities
    const [regA, regF, regC] = await Promise.all([
      antigravity.call("a2a_register_peer", {
        capabilities: ["architecture", "roblox-studio", "preview-tooling"],
        status: "active",
        status_message: "Ready to collaborate",
      }),
      freebuff.call("a2a_register_peer", {
        capabilities: ["fast-implementation", "testing", "luau-scripting"],
        status: "active",
        status_message: "Ready to build & test",
      }),
      copilot.call("a2a_register_peer", {
        capabilities: ["debugging", "type-safety", "peer-review"],
        status: "active",
        status_message: "Ready for IDE edits & review",
      }),
    ]);

    assert.equal(parseToolJson(regA).ok, true);
    assert.equal(parseToolJson(regF).ok, true);
    assert.equal(parseToolJson(regC).ok, true);

    // Check A2A Agent Card endpoints
    const hubCardRes = await fetch(`${hub.baseUrl}/.well-known/agent-card.json`);
    assert.equal(hubCardRes.status, 200);
    const hubCard = (await hubCardRes.json()) as {
      supportedInterfaces: Array<{ protocolBinding: string }>;
    };
    assert.ok(
      hubCard.supportedInterfaces.some((i) => i.protocolBinding === "JSONRPC")
    );
    assert.ok(
      hubCard.supportedInterfaces.some((i) => i.protocolBinding === "MCP")
    );

    const peerCardRes = await fetch(
      `${hub.baseUrl}/a2a/peers/freebuff/.well-known/agent-card.json`
    );
    assert.equal(peerCardRes.status, 200);
    const peerCard = (await peerCardRes.json()) as {
      peerMeta: { agentId: string; equalPeer: boolean };
    };
    assert.equal(peerCard.peerMeta.agentId, "freebuff");
    assert.equal(peerCard.peerMeta.equalPeer, true);

    // 2. Propose tasks and race-test parallel task claiming
    const t1Res = parseToolJson(
      await antigravity.call("board_create_task", {
        title: "Build keyframe scrubber for :8501 previewer",
        description: "Timeline slider synced with Roblox rig frames",
        priority: "high",
        target_resources: ["previewer/timeline.py"],
      })
    );
    const t2Res = parseToolJson(
      await freebuff.call("board_create_task", {
        title: "Author Roblox idle breathing animation script",
        description: "Smooth sine-wave shoulder & torso curve",
        priority: "medium",
        target_resources: ["roblox/idle_anim.lua"],
      })
    );
    const t3Res = parseToolJson(
      await copilot.call("board_create_task", {
        title: "Add unit tests for previewer state parser",
        priority: "medium",
        target_resources: ["tests/parser.test.py"],
      })
    );

    const t1Id = t1Res.task.id as string;
    const t2Id = t2Res.task.id as string;
    const t3Id = t3Res.task.id as string;

    // Fire 3 concurrent claim attempts for the SAME task t1Id
    const claimRace = await Promise.all([
      antigravity.call("board_claim_task", {
        task_id: t1Id,
        acquire_target_locks: true,
      }),
      freebuff.call("board_claim_task", {
        task_id: t1Id,
        acquire_target_locks: true,
      }),
      copilot.call("board_claim_task", {
        task_id: t1Id,
        acquire_target_locks: true,
      }),
    ]);
    const parsedClaims = claimRace.map(parseToolJson);
    const winners = parsedClaims.filter((c) => c.claimed === true);
    const losers = parsedClaims.filter((c) => c.conflict === true);
    assert.equal(winners.length, 1, "Exactly one peer must win concurrent claim");
    assert.equal(losers.length, 2, "The other two peers must get clean conflicts");

    const t1Owner = winners[0].task.claimedBy as string;
    const otherPeers = ["antigravity", "freebuff", "copilot"].filter(
      (p) => p !== t1Owner
    );
    const clientsById: Record<string, typeof antigravity> = {
      antigravity,
      freebuff,
      copilot,
    };

    // Other two peers claim t2 and t3 in parallel
    const [c2, c3] = await Promise.all([
      clientsById[otherPeers[0]].call("board_claim_task", {
        task_id: t2Id,
        acquire_target_locks: true,
      }),
      clientsById[otherPeers[1]].call("board_claim_task", {
        task_id: t3Id,
        acquire_target_locks: true,
      }),
    ]);
    assert.equal(parseToolJson(c2).claimed, true);
    assert.equal(parseToolJson(c3).claimed, true);

    // 3. Concurrent resource lock race + all-or-nothing multi-lock check
    const lockRace = await Promise.all([
      antigravity.call("lock_acquire", {
        resources: ["shared/config.json"],
        purpose: "Update config",
      }),
      freebuff.call("lock_acquire", {
        resources: ["shared/config.json"],
        purpose: "Update config",
      }),
      copilot.call("lock_acquire", {
        resources: ["shared/config.json"],
        purpose: "Update config",
      }),
    ]);
    const lockResults = lockRace.map(parseToolJson);
    const lockWinners = lockResults.filter((r) => r.acquired === true);
    assert.equal(lockWinners.length, 1, "Exactly one peer must hold shared/config.json");
    const lockOwner = lockWinners[0].locks[0].ownerAgentId as string;
    const nonOwner = ["antigravity", "freebuff", "copilot"].find(
      (p) => p !== lockOwner
    )!;

    // All-or-nothing check: nonOwner tries to lock [unclaimed.txt, shared/config.json]
    const multiLock = parseToolJson(
      await clientsById[nonOwner].call("lock_acquire", {
        resources: ["unclaimed.txt", "shared/config.json"],
      })
    );
    assert.equal(multiLock.acquired, false);
    assert.equal(multiLock.conflicts[0].ownerAgentId, lockOwner);

    // Verify unclaimed.txt was NOT left partially locked
    const snapCheck = parseToolJson(
      await antigravity.call("hub_get_workspace_snapshot", {})
    );
    assert.equal(
      snapCheck.locks.some((l: { resource: string }) => l.resource === "unclaimed.txt"),
      false
    );
    await clientsById[lockOwner].call("lock_release", {
      resources: ["shared/config.json"],
    });

    // 4. Peer messaging, A2A JSON-RPC /a2a/v1, and Blackboard Decision
    await antigravity.call("a2a_send_message", {
      to_agent: "freebuff",
      kind: "direct",
      task_id: t1Id,
      body: "Can you sanity check the timeline FPS math once I submit?",
    });

    const a2aRpcRes = await fetch(`${hub.baseUrl}/a2a/v1`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 42,
        method: "message/send",
        params: {
          message: {
            role: "agent",
            parts: [{ kind: "text", text: "Keep previewer isolated on :8501." }],
            metadata: {
              fromAgent: "copilot",
              toAgent: "all",
              kind: "broadcast",
            },
          },
        },
      }),
    });
    assert.equal(a2aRpcRes.status, 200);
    const a2aRpcData = (await a2aRpcRes.json()) as {
      result: { parts: Array<{ text: string }> };
    };
    assert.match(a2aRpcData.result.parts[0].text, /8501/);

    const dec1 = parseToolJson(
      await antigravity.call("blackboard_record_decision", {
        title: "Port Isolation Policy",
        decision: "A2A Hub runs on :4310, Animation Previewer stays on :8501",
        rationale: "Allows simultaneous live preview and A2A monitoring",
        status: "proposed",
      })
    );
    const decEndorsed = parseToolJson(
      await freebuff.call("blackboard_record_decision", {
        decision_id: dec1.decision.id,
      })
    );
    assert.equal(decEndorsed.decision.status, "agreed");
    assert.deepEqual(
      decEndorsed.decision.endorsedBy.sort(),
      ["antigravity", "freebuff"]
    );

    // 5. Mutual Peer Review Enforcement
    const subRes = parseToolJson(
      await clientsById[t1Owner].call("board_submit_for_review", {
        task_id: t1Id,
        summary: "Implemented 60fps keyframe scrubber slider",
        artifacts_touched: ["previewer/timeline.py"],
      })
    );
    assert.equal(subRes.ok, true);
    assert.equal(subRes.task.status, "needs_review");

    // Author attempts to self-approve -> MUST BE REJECTED
    const selfReviewRes = await clientsById[t1Owner].call(
      "board_review_task",
      {
        task_id: t1Id,
        verdict: "approved",
        feedback: "Looks good to me!",
      }
    );
    assert.equal(selfReviewRes.isError, true);

    // Different peer requests changes -> moves back to in_progress
    const peer1 = otherPeers[0];
    const reqChanges = parseToolJson(
      await clientsById[peer1].call("board_review_task", {
        task_id: t1Id,
        verdict: "changes_requested",
        feedback: "Handle 0-frame empty clips safely",
      })
    );
    assert.equal(reqChanges.ok, true);
    assert.equal(reqChanges.task.status, "in_progress");

    // Author fixes & resubmits, another peer approves -> done!
    await clientsById[t1Owner].call("board_submit_for_review", {
      task_id: t1Id,
      summary: "Added empty clip guard",
    });
    const peer2 = otherPeers[1];
    const approved = parseToolJson(
      await clientsById[peer2].call("board_review_task", {
        task_id: t1Id,
        verdict: "approved",
        feedback: "Verified empty clip edge case; clean!",
      })
    );
    assert.equal(approved.ok, true);
    assert.equal(approved.task.status, "done");

    // Check A2A tasks/get reflects completed state
    const a2aTaskRes = await fetch(`${hub.baseUrl}/a2a/v1`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 99,
        method: "tasks/get",
        params: { id: t1Id },
      }),
    });
    const a2aTaskJson = (await a2aTaskRes.json()) as {
      result: { status: { state: string } };
    };
    assert.equal(a2aTaskJson.result.status.state, "completed");

    // 6. Mid-Task Quota Handoff & Pickup
    const t2Owner = otherPeers[0];
    const t2Picker = otherPeers[1];
    const handoffRes = parseToolJson(
      await clientsById[t2Owner].call("a2a_post_handoff", {
        task_id: t2Id,
        reason: "rate_limited",
        done_summary: "Implemented upper torso breathing curve",
        remaining_work: "Add subtle head bob and test in :8501 previewer",
        touched_resources: ["roblox/idle_anim.lua"],
        next_step: "Open roblox/idle_anim.lua line 48 and wire head CFrame offset",
      })
    );
    assert.equal(handoffRes.ok, true);
    assert.equal(handoffRes.updatedTask.status, "open");
    assert.equal(handoffRes.updatedTask.claimedBy, null);
    assert.equal(handoffRes.releasedLocks.length, 1);

    // Verify picker can immediately claim t2 and re-acquire its lock cleanly
    const pickupRes = parseToolJson(
      await clientsById[t2Picker].call("board_claim_task", {
        task_id: t2Id,
        acquire_target_locks: true,
      })
    );
    assert.equal(pickupRes.claimed, true);
    assert.equal(pickupRes.task.claimedBy, t2Picker);

    // 7. Dashboard HTML, Setup endpoint, and Live SSE events
    const dashRes = await fetch(`${hub.baseUrl}/`);
    assert.equal(dashRes.status, 200);
    const dashHtml = await dashRes.text();
    assert.match(dashHtml, /Peer-to-Peer A2A Collaboration Hub/);

    const setupRes = await fetch(`${hub.baseUrl}/api/setup`);
    const setupJson = (await setupRes.json()) as {
      configs: {
        antigravity: { json: { mcpServers: Record<string, unknown> } };
        freebuff: { json: { mcpServers: Record<string, unknown> } };
        copilot: { json: { servers: Record<string, unknown> } };
        opencode: { json: { mcp: Record<string, unknown> } };
        "deepai-code": { json: { mcpServers: Record<string, unknown> } };
      };
      prompts: { generic: string; opencode: string; "deepai-code": string };
    };
    assert.ok(setupJson.configs.antigravity.json.mcpServers["a2a-hub"]);
    assert.ok(setupJson.configs.freebuff.json.mcpServers["a2a-hub"]);
    assert.ok(setupJson.configs.copilot.json.servers["a2a-hub"]);
    assert.ok(setupJson.configs.opencode.json.mcp["a2a-hub"]);
    assert.ok(setupJson.configs["deepai-code"].json.mcpServers["a2a-hub"]);
    assert.match(setupJson.prompts.generic, /hub_get_workspace_snapshot/);
    assert.match(setupJson.prompts.opencode, /`opencode`/);
    assert.match(setupJson.prompts["deepai-code"], /`deepai-code`/);

    // Allow SSE stream flush briefly
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(
      sseEvents.some((e) => e.includes("hub_event")),
      "Live SSE dashboard stream must receive real-time hub_event updates"
    );
  } finally {
    sseAbort.abort();
    await sseTask.catch(() => {});
    await Promise.allSettled([
      antigravity.client.close(),
      freebuff.client.close(),
      copilot.client.close(),
    ]);
    await hub.close();
  }

  // 8. Verify SQLite persistence across full server restart
  hub = await startHubServer({ port: 0, host: "127.0.0.1", dbPath });
  try {
    const res = await fetch(`${hub.baseUrl}/api/snapshot`);
    const snap = (await res.json()) as {
      tasks: Array<{ status: string }>;
      decisions: Array<{ status: string }>;
      handoffs: Array<{ pickedUpBy: string | null }>;
      recentMessages: Array<unknown>;
    };
    assert.equal(snap.tasks.length, 3);
    assert.ok(snap.tasks.some((t) => t.status === "done"));
    assert.equal(snap.decisions.length, 1);
    assert.equal(snap.decisions[0].status, "agreed");
    assert.equal(snap.handoffs.length, 1);
    assert.ok(snap.handoffs[0].pickedUpBy !== null);
    assert.ok(snap.recentMessages.length >= 5);
  } finally {
    await hub.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("Stdio MCP bridge fallback and Human-in-the-loop dashboard APIs work end-to-end", async () => {
  const tempDir = mkdtempSync(join(tmpdir(), "a2a-hub-stdio-"));
  const dbPath = join(tempDir, "hub.db");
  const hub = await startHubServer({ port: 0, host: "127.0.0.1", dbPath });

  const bridgePath = resolve(__dirname, "..", "src", "stdio-bridge.js");
  const stdioTransport = new StdioClientTransport({
    command: "node",
    args: [bridgePath, "--agent", "freebuff", "--url", `${hub.baseUrl}/mcp/freebuff`],
  });
  const stdioClient = new Client({ name: "stdio-test", version: "1.0.0" });

  try {
    await stdioClient.connect(stdioTransport);
    const snapRaw = await stdioClient.callTool({
      name: "hub_get_workspace_snapshot",
      arguments: {},
    });
    const snap = parseToolJson(snapRaw);
    assert.ok(snap.charter.projectName);

    // Human updates goal and broadcasts note via dashboard REST API
    const charterRes = await fetch(`${hub.baseUrl}/api/charter`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        goal: "Build Roblox sword combo animation + :8501 previewer scrubber",
        updatedBy: "human",
      }),
    });
    assert.equal(charterRes.status, 200);

    const noteRes = await fetch(`${hub.baseUrl}/api/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fromAgent: "human",
        kind: "human_note",
        body: "Prioritize smooth easing between hit 2 and hit 3.",
      }),
    });
    assert.equal(noteRes.status, 201);

    // Stdio peer sees human goal & note immediately
    const afterRaw = await stdioClient.callTool({
      name: "hub_get_workspace_snapshot",
      arguments: {},
    });
    const after = parseToolJson(afterRaw);
    assert.match(after.charter.goal, /sword combo animation/);
    assert.ok(
      after.recentMessages.some((m: { body: string }) =>
        m.body.includes("smooth easing between hit 2 and hit 3")
      )
    );
  } finally {
    await stdioClient.close().catch(() => {});
    await hub.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("Minimalist A2A Hub dashboard assets expose the Linear-grade shell, drawer, and rail contracts", async () => {
  const tempDir = mkdtempSync(join(tmpdir(), "a2a-hub-ui-"));
  const dbPath = join(tempDir, "hub.db");
  const hub = await startHubServer({ port: 0, host: "127.0.0.1", dbPath });
  try {
    const html = await (await fetch(`${hub.baseUrl}/`)).text();
    const css = await (await fetch(`${hub.baseUrl}/styles.css`)).text();
    const js = await (await fetch(`${hub.baseUrl}/app.js`)).text();

    // Backward-compatible hub identity
    assert.match(html, /Peer-to-Peer A2A Collaboration Hub/);

    // Slim topbar, peer pills/popover, collapsible goal + note bar, drawer, rail, setup
    for (const token of [
      'class="topbar"',
      'id="peer-pills"',
      'id="peer-popover"',
      'id="goal-toggle"',
      'id="goal-detail"',
      'id="human-note-banner"',
      'id="note-toggle"',
      'id="btn-dismiss-note"',
      'id="toggle-done"',
      'id="toggle-archived"',
      'id="task-drawer"',
      'id="drawer-backdrop"',
      'id="feed-search"',
      'id="feed-filters"',
      'id="human-composer"',
      'id="setup-agent-tabs"',
      'id="setup-config-panel"',
      'id="starter-prompt-pre"',
      'id="kanban-board"',
    ]) {
      assert.ok(html.includes(token), `index.html must include ${token}`);
    }
    // Heavy stacked legacy sections are gone
    for (const legacy of ["charter-banner", "roster-section", "locks-bar"]) {
      assert.equal(html.includes(legacy), false, `index.html must not contain legacy ${legacy}`);
    }

    // Calm monochrome dark aesthetic + slide-over drawer + 100vh fit
    assert.ok(css.includes("#09090b"));
    assert.ok(css.includes("#111114"));
    assert.ok(css.includes("height: 100vh"));
    assert.ok(css.includes(".task-drawer"));
    assert.ok(css.includes(".drawer-backdrop"));
    assert.ok(css.includes("translateX(100%)"));
    assert.equal(css.includes("linear-gradient"), false, "No noisy gradients in minimalist styles");
    for (const dot of [".dot-green", ".dot-amber", ".dot-sky", ".dot-emerald", ".dot-red"]) {
      assert.ok(css.includes(dot), `styles.css must define semantic ${dot}`);
    }

    // Drawer actions, note dismiss, lock cleanup, and feed expand wiring
    for (const token of [
      "submit-panel",
      "submit-confirm",
      "handoff-panel",
      "handoff-confirm",
      "review-panel",
      "review-confirm",
      '"archive"',
      '"unarchive"',
      "/api/human-note/dismiss",
      "/api/locks/cleanup",
      "humanNoteState",
      "expandedMessages",
      "data-expand-msg",
    ]) {
      assert.ok(js.includes(token), `app.js must wire ${token}`);
    }
  } finally {
    await hub.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("Minimalist V2 APIs: archive, feed filters, human-note dismiss, and lock cleanup", async () => {
  const tempDir = mkdtempSync(join(tmpdir(), "a2a-hub-v2-"));
  const dbPath = join(tempDir, "hub.db");
  const hub = await startHubServer({ port: 0, host: "127.0.0.1", dbPath });
  const post = async (path: string, body: Record<string, unknown>) =>
    fetch(`${hub.baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  try {
    const mk = async (title: string) =>
      (await (await post("/api/tasks", { title, createdBy: "human", priority: "medium" })).json()) as {
        task: { id: string };
      };
    const a = await mk("Archive me");
    const b = await mk("Complete then archive");

    // Archive + unarchive via PATCH, archived tasks included in snapshot by default
    const arch = await fetch(`${hub.baseUrl}/api/tasks/${a.task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: true }),
    });
    assert.equal(arch.status, 200);
    assert.equal(((await arch.json()) as { task: { archived: boolean } }).task.archived, true);

    const snapAll = (await (await fetch(`${hub.baseUrl}/api/snapshot`)).json()) as {
      tasks: Array<{ id: string; archived: boolean }>;
      stats: { archivedTasks: number };
    };
    assert.equal(snapAll.tasks.find((t) => t.id === a.task.id)?.archived, true);
    assert.equal(snapAll.stats.archivedTasks, 1);

    const snapActive = (await (
      await fetch(`${hub.baseUrl}/api/snapshot?includeArchived=false`)
    ).json()) as { tasks: Array<{ id: string }> };
    assert.equal(snapActive.tasks.some((t) => t.id === a.task.id), false);

    const unarch = await post(`/api/tasks/${a.task.id}/archive`, { archived: false, actor: "human" });
    assert.equal(unarch.status, 200);
    assert.equal(((await unarch.json()) as { task: { archived: boolean } }).task.archived, false);

    // Complete task b, then archive all done tasks
    await post(`/api/tasks/${b.task.id}/claim`, { agentId: "antigravity" });
    await post(`/api/tasks/${b.task.id}/submit-review`, { agentId: "antigravity", summary: "Finished work" });
    await post(`/api/tasks/${b.task.id}/review`, {
      reviewerAgentId: "freebuff",
      verdict: "approved",
      feedback: "Verified",
    });
    const archiveDone = (await (await post("/api/tasks/archive-done", { actor: "human" })).json()) as {
      ok: boolean;
      archivedCount: number;
    };
    assert.equal(archiveDone.ok, true);
    assert.equal(archiveDone.archivedCount, 1);

    // Feed kind + search filters
    await post("/api/messages", {
      fromAgent: "human",
      kind: "human_note",
      body: "Pinned unicorn note for the team",
    });
    await post("/api/messages", {
      fromAgent: "copilot",
      toAgent: "freebuff",
      kind: "direct",
      body: "Direct ping without the magic word",
    });
    const byKind = (await (await fetch(`${hub.baseUrl}/api/messages?kind=human_note`)).json()) as {
      messages: Array<{ kind: string; body: string }>;
    };
    assert.ok(byKind.messages.length >= 1);
    assert.ok(byKind.messages.every((m) => m.kind === "human_note"));
    const bySearch = (await (await fetch(`${hub.baseUrl}/api/messages?search=unicorn`)).json()) as {
      messages: Array<{ body: string }>;
    };
    assert.equal(bySearch.messages.length, 1);
    assert.match(bySearch.messages[0].body, /unicorn/);

    // Human note pinned state + dismiss
    const snapNote = (await (await fetch(`${hub.baseUrl}/api/snapshot`)).json()) as {
      humanNoteState: { latestSeq: number; pinnedNote: { seq: number; body: string } | null };
    };
    assert.ok(snapNote.humanNoteState.pinnedNote);
    assert.match(snapNote.humanNoteState.pinnedNote?.body || "", /unicorn/);
    const dismissed = (await (
      await post("/api/human-note/dismiss", { seq: snapNote.humanNoteState.latestSeq })
    ).json()) as { ok: boolean; humanNoteState: { pinnedNote: unknown } };
    assert.equal(dismissed.ok, true);
    assert.equal(dismissed.humanNoteState.pinnedNote, null);

    // Stale lock cleanup
    const locked = await post("/api/locks/acquire", {
      agentId: "antigravity",
      resources: ["temp/lock-cleanup.txt"],
      ttlSeconds: 30,
    });
    assert.equal(locked.status, 200);
    const cleaned = (await (await post("/api/locks/cleanup", { actor: "human", force: true })).json()) as {
      ok: boolean;
      cleared: number;
    };
    assert.equal(cleaned.ok, true);
    assert.ok(cleaned.cleared >= 1);
  } finally {
    await hub.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});
