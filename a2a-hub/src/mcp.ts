import { randomUUID } from "node:crypto";
import express, { type Request, type Response, type Router } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { HubStore, normalizeAgentId } from "./db.js";
import { buildPeerTeamProtocolPrompt } from "./charter-template.js";
import {
  AgentStatusSchema,
  ClientTypeSchema,
  DecisionStatusSchema,
  HandoffReasonSchema,
  MessageKindSchema,
  ReviewVerdictSchema,
  TaskPrioritySchema,
  TaskStatusSchema,
} from "./types.js";

function jsonResult(data: unknown, isError = false) {
  return {
    isError,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function createPeerMcpServer(
  store: HubStore,
  defaultAgentId?: string
): McpServer {
  const normalizedDefault = defaultAgentId
    ? normalizeAgentId(defaultAgentId)
    : undefined;

  const resolveAgent = (explicit?: string): string => {
    const candidate = explicit?.trim() || normalizedDefault;
    if (!candidate) {
      throw new Error(
        "Missing agent_id. Specify your peer identity ('freebuff', 'opencode', 'freepi', 'kilo', 'antigravity', 'copilot', or 'deepai-code') or connect to /mcp/<agent_id>."
      );
    }
    return normalizeAgentId(candidate);
  };

  const server = new McpServer({
    name: "a2a-peer-hub",
    version: "1.0.0",
  });

  server.registerTool(
    "hub_get_workspace_snapshot",
    {
      title: "Get Shared Workspace Snapshot",
      description:
        "Read the shared brain in one call: project charter/goal, all peer Agent Cards and live statuses, Kanban tasks (open/in_progress/needs_review/done), active resource locks, agreed blackboard decisions, open handoffs, and recent A2A messages. Call this first on every session.",
      inputSchema: {
        message_limit: z
          .number()
          .int()
          .min(1)
          .max(200)
          .optional()
          .describe("How many recent A2A messages to include (default 40)."),
        include_archived: z
          .boolean()
          .optional()
          .describe("Include archived tasks on the board (default false)."),
      },
    },
    async ({ message_limit, include_archived }) => {
      return jsonResult(
        store.getSnapshot(message_limit ?? 40, Boolean(include_archived))
      );
    }
  );

  server.registerTool(
    "a2a_register_peer",
    {
      title: "Register Peer Agent Card & Presence",
      description:
        "Register or refresh your peer Agent Card, capabilities, and live status ('active', 'reviewing', 'idle', 'rate_limited'). All five agents (antigravity, freebuff, copilot, opencode, deepai-code) are equal peers.",
      inputSchema: {
        agent_id: z
          .string()
          .optional()
          .describe(
            "Peer identifier: 'antigravity', 'freebuff', 'copilot', 'opencode', 'deepai-code', or custom lowercase ID."
          ),
        display_name: z
          .string()
          .optional()
          .describe("Human-readable peer name (e.g. 'Freebuff')."),
        client_type: ClientTypeSchema.optional().describe(
          "Client kind ('antigravity', 'freebuff', 'copilot', 'opencode', 'deepai-code', 'custom')."
        ),
        capabilities: z
          .array(z.string())
          .optional()
          .describe("List of peer strengths/skills."),
        status: AgentStatusSchema.optional().describe(
          "Current live status (default 'active')."
        ),
        status_message: z
          .string()
          .optional()
          .describe("Short summary of what you are doing right now."),
      },
    },
    async (args) => {
      try {
        const agentId = resolveAgent(args.agent_id);
        const agent = store.registerPeer({
          agentId,
          displayName: args.display_name,
          clientType: args.client_type,
          capabilities: args.capabilities,
          status: args.status,
          statusMessage: args.status_message,
        });
        return jsonResult({ ok: true, agent });
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "a2a_set_status",
    {
      title: "Update Live Peer Status",
      description:
        "Update your peer status ('active', 'reviewing', 'idle', 'rate_limited', 'offline'), status message, or current task pointer.",
      inputSchema: {
        agent_id: z.string().optional().describe("Your peer ID."),
        status: AgentStatusSchema,
        status_message: z.string().optional(),
        current_task_id: z.string().nullable().optional(),
      },
    },
    async (args) => {
      try {
        const agentId = resolveAgent(args.agent_id);
        const agent = store.setAgentStatus({
          agentId,
          status: args.status,
          statusMessage: args.status_message,
          currentTaskId: args.current_task_id,
        });
        return jsonResult({ ok: true, agent });
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "board_set_goal",
    {
      title: "Update Shared Project Charter / Goal",
      description:
        "Set or refine the shared project name, overall goal, target workspace path, or shared charter notes visible to all three peers.",
      inputSchema: {
        agent_id: z.string().optional().describe("Your peer ID."),
        project_name: z.string().optional(),
        goal: z.string().optional(),
        notes: z.string().optional(),
        target_workspace: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const updatedBy = resolveAgent(args.agent_id);
        const charter = store.updateCharter({
          projectName: args.project_name,
          goal: args.goal,
          notes: args.notes,
          targetWorkspace: args.target_workspace,
          updatedBy,
        });
        return jsonResult({ ok: true, charter });
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "board_create_task",
    {
      title: "Propose or Create Shared Task",
      description:
        "Add a new task or sub-task to the shared Kanban board under Proposals / Open (or claim it immediately to In Progress). Any peer can propose tasks.",
      inputSchema: {
        created_by: z.string().optional().describe("Your peer ID."),
        title: z.string().min(1),
        description: z.string().optional(),
        priority: TaskPrioritySchema.optional(),
        tags: z.array(z.string()).optional(),
        target_resources: z
          .array(z.string())
          .optional()
          .describe(
            "Files, modules, or Roblox animation segments this task will touch."
          ),
        claim_immediately: z
          .boolean()
          .optional()
          .describe(
            "If true, immediately move to In Progress claimed by you (default false)."
          ),
      },
    },
    async (args) => {
      try {
        const createdBy = resolveAgent(args.created_by);
        const result = store.createTask({
          title: args.title,
          description: args.description,
          priority: args.priority,
          tags: args.tags,
          targetResources: args.target_resources,
          createdBy,
          claimImmediately: args.claim_immediately,
        });
        return jsonResult({ ok: true, ...result });
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "board_claim_task",
    {
      title: "Atomically Claim an Open Task",
      description:
        "Volunteer for and atomically claim an unclaimed 'open' task (including tasks returned to Open via handoff). Prevents race conditions when multiple peers claim concurrently.",
      inputSchema: {
        task_id: z.string().describe("Task ID like 'T-1'."),
        agent_id: z.string().optional().describe("Your peer ID."),
        acquire_target_locks: z
          .boolean()
          .optional()
          .describe(
            "If true, also atomically lock all target_resources on this task (all-or-nothing)."
          ),
        ttl_seconds: z
          .number()
          .int()
          .min(30)
          .max(14400)
          .optional()
          .describe("Lock TTL in seconds if acquire_target_locks is true."),
        expected_version: z
          .number()
          .int()
          .optional()
          .describe("Optional optimistic lock version check."),
      },
    },
    async (args) => {
      try {
        const agentId = resolveAgent(args.agent_id);
        const result = store.claimTask({
          taskId: args.task_id,
          agentId,
          acquireTargetLocks: args.acquire_target_locks,
          ttlSeconds: args.ttl_seconds,
          expectedVersion: args.expected_version,
        });
        return jsonResult(result, !result.claimed && !result.conflict);
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "board_list_tasks",
    {
      title: "List Shared Board Tasks",
      description:
        "List tasks on the shared Kanban board filtered by status, owner, tag, or text search.",
      inputSchema: {
        status: TaskStatusSchema.optional(),
        claimed_by: z.string().optional(),
        tag: z.string().optional(),
        search: z.string().optional(),
        include_archived: z.boolean().optional(),
        archived_only: z.boolean().optional(),
      },
    },
    async (args) => {
      const tasks = store.listTasks({
        status: args.status,
        claimedBy: args.claimed_by,
        tag: args.tag,
        search: args.search,
        includeArchived: args.include_archived,
        archivedOnly: args.archived_only,
      });
      return jsonResult({ tasks, count: tasks.length });
    }
  );

  server.registerTool(
    "lock_acquire",
    {
      title: "Acquire Conflict-Free Resource Lock(s)",
      description:
        "Atomically acquire exclusive edit lock(s) on one or more files, modules, or Roblox animation paths BEFORE editing. All-or-nothing: if any requested resource is locked by a peer, no locks are taken and conflict holder details are returned.",
      inputSchema: {
        agent_id: z.string().optional().describe("Your peer ID."),
        resources: z
          .array(z.string())
          .min(1)
          .describe("Normalized resource paths or identifiers to lock."),
        task_id: z.string().optional().describe("Associated task ID (e.g. 'T-1')."),
        purpose: z.string().optional().describe("Short description of the edit."),
        ttl_seconds: z
          .number()
          .int()
          .min(30)
          .max(14400)
          .optional()
          .describe("Lock lease duration in seconds (default 1800 = 30m)."),
      },
    },
    async (args) => {
      try {
        const agentId = resolveAgent(args.agent_id);
        const result = store.acquireLocks({
          agentId,
          resources: args.resources,
          taskId: args.task_id,
          purpose: args.purpose,
          ttlSeconds: args.ttl_seconds,
        });
        return jsonResult(result);
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "lock_release",
    {
      title: "Release Resource Lock(s)",
      description:
        "Release resource locks owned by you (specify resources, task_id, or omit both to release all locks you hold).",
      inputSchema: {
        agent_id: z.string().optional().describe("Your peer ID."),
        resources: z.array(z.string()).optional(),
        task_id: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const agentId = resolveAgent(args.agent_id);
        const result = store.releaseLocks({
          agentId,
          resources: args.resources,
          taskId: args.task_id,
        });
        return jsonResult({ ok: true, ...result });
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "a2a_send_message",
    {
      title: "Send Peer-to-Peer A2A Message",
      description:
        "Send a broadcast update, direct ping to a peer (@antigravity, @freebuff, @copilot, @opencode, @deepai-code), critique, or discussion reply on the A2A message bus.",
      inputSchema: {
        from_agent: z.string().optional().describe("Your peer ID."),
        to_agent: z
          .string()
          .optional()
          .describe("Target peer ID ('antigravity', 'freebuff', 'copilot', 'opencode', 'deepai-code') or 'all'/omit to broadcast."),
        thread_id: z
          .string()
          .optional()
          .describe("Thread topic (defaults to 'task:<id>' if task_id provided, else 'general')."),
        task_id: z.string().optional().describe("Optional related task ID."),
        kind: MessageKindSchema.optional().describe(
          "'broadcast', 'direct', 'critique', 'proposal', 'decision', 'review'"
        ),
        body: z.string().min(1),
        metadata: z.record(z.unknown()).optional(),
      },
    },
    async (args) => {
      try {
        const fromAgent = resolveAgent(args.from_agent);
        const message = store.sendMessage({
          fromAgent,
          toAgent: args.to_agent,
          threadId: args.thread_id,
          taskId: args.task_id,
          kind: args.kind,
          body: args.body,
          metadata: args.metadata,
        });
        return jsonResult({ ok: true, message });
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "a2a_read_messages",
    {
      title: "Read A2A Messages & Threads",
      description:
        "Read recent A2A messages filtered by thread_id, task_id, recipient, or cursor since_seq.",
      inputSchema: {
        thread_id: z.string().optional(),
        task_id: z.string().optional(),
        to_agent: z.string().optional(),
        since_seq: z.number().int().min(0).optional(),
        limit: z.number().int().min(1).max(250).optional(),
      },
    },
    async (args) => {
      const messages = store.readMessages({
        threadId: args.thread_id,
        taskId: args.task_id,
        toAgent: args.to_agent,
        sinceSeq: args.since_seq,
        limit: args.limit,
      });
      const lastSeq =
        messages.length > 0 ? messages[messages.length - 1].seq : args.since_seq ?? 0;
      return jsonResult({ messages, count: messages.length, lastSeq });
    }
  );

  server.registerTool(
    "blackboard_record_decision",
    {
      title: "Record or Endorse Blackboard Decision",
      description:
        "Record an agreed technical/creative decision on the shared blackboard, or endorse an existing proposal by passing decision_id.",
      inputSchema: {
        agent_id: z.string().optional().describe("Your peer ID."),
        decision_id: z
          .string()
          .optional()
          .describe("Existing decision ID (e.g. 'D-1') to endorse or update."),
        title: z.string().optional().describe("Short title for a new decision."),
        decision: z.string().optional().describe("The agreed choice/specification."),
        rationale: z.string().optional().describe("Why the team agreed on this."),
        status: DecisionStatusSchema.optional().describe(
          "'proposed', 'agreed', or 'superseded' (default 'agreed' for new decisions)."
        ),
        thread_id: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const agentId = resolveAgent(args.agent_id);
        const decision = store.recordDecision({
          decisionId: args.decision_id,
          title: args.title,
          decision: args.decision,
          rationale: args.rationale,
          agentId,
          status: args.status,
          threadId: args.thread_id,
        });
        return jsonResult({ ok: true, decision });
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "board_submit_for_review",
    {
      title: "Submit Task for Mutual Peer Review",
      description:
        "Move your task to 'needs_review' and notify peers so a DIFFERENT peer can inspect and approve or critique it. Automatically releases your locks for this task by default.",
      inputSchema: {
        task_id: z.string().describe("Task ID like 'T-1'."),
        agent_id: z.string().optional().describe("Your peer ID."),
        summary: z
          .string()
          .min(1)
          .describe("Summary of implementation, tests run, or visual output to inspect."),
        artifacts_touched: z.array(z.string()).optional(),
        release_locks: z.boolean().optional().describe("Default true."),
      },
    },
    async (args) => {
      try {
        const agentId = resolveAgent(args.agent_id);
        const result = store.submitForReview({
          taskId: args.task_id,
          agentId,
          summary: args.summary,
          artifactsTouched: args.artifacts_touched,
          releaseLocks: args.release_locks,
        });
        return jsonResult(result, !result.ok);
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "board_review_task",
    {
      title: "Peer Review Another Agent's Task",
      description:
        "Inspect a task in 'needs_review' and either approve it ('done') or request changes (back to 'in_progress' with feedback). Enforces mutual peer review: the author cannot self-approve.",
      inputSchema: {
        task_id: z.string().describe("Task ID in 'needs_review'."),
        reviewer_agent_id: z.string().optional().describe("Your peer ID."),
        verdict: ReviewVerdictSchema.describe("'approved' or 'changes_requested'."),
        feedback: z
          .string()
          .min(1)
          .describe("Specific code/logic/animation review notes."),
      },
    },
    async (args) => {
      try {
        const reviewerAgentId = resolveAgent(args.reviewer_agent_id);
        const result = store.reviewTask({
          taskId: args.task_id,
          reviewerAgentId,
          verdict: args.verdict,
          feedback: args.feedback,
        });
        return jsonResult(result, !result.ok);
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  server.registerTool(
    "a2a_post_handoff",
    {
      title: "Post Structured Quota / Blocker Handoff",
      description:
        "When hitting a rate limit, context limit, or blocker, post a structured handoff note (what is done, what remains, touched resources, next step), release your resource locks, and return your active task to Open for immediate peer pickup.",
      inputSchema: {
        from_agent: z.string().optional().describe("Your peer ID."),
        task_id: z.string().optional().describe("Task ID being handed off."),
        reason: HandoffReasonSchema.describe(
          "'rate_limited', 'context_limit', 'blocked', 'session_pause', or 'other'"
        ),
        done_summary: z.string().min(1),
        remaining_work: z.string().min(1),
        touched_resources: z.array(z.string()).optional(),
        next_step: z.string().min(1),
        to_agent: z
          .string()
          .optional()
          .describe("Optional preferred peer ID or omit/'any' for any available peer."),
        new_status: AgentStatusSchema.optional(),
        release_locks: z.boolean().optional().describe("Default true."),
      },
    },
    async (args) => {
      try {
        const fromAgent = resolveAgent(args.from_agent);
        const result = store.postHandoff({
          fromAgent,
          taskId: args.task_id,
          reason: args.reason,
          doneSummary: args.done_summary,
          remainingWork: args.remaining_work,
          touchedResources: args.touched_resources,
          nextStep: args.next_step,
          toAgent: args.to_agent,
          newStatus: args.new_status,
          releaseLocks: args.release_locks,
        });
        return jsonResult({ ok: true, ...result });
      } catch (err) {
        return jsonResult(
          { ok: false, error: (err as Error).message },
          true
        );
      }
    }
  );

  // MCP Resources for direct context reading
  server.registerResource(
    "workspace-snapshot",
    "a2a://snapshot",
    {
      title: "Shared A2A Workspace Snapshot",
      description: "Live JSON snapshot of peers, Kanban tasks, locks, decisions, handoffs, and messages.",
      mimeType: "application/json",
    },
    async () => ({
      contents: [
        {
          uri: "a2a://snapshot",
          mimeType: "application/json",
          text: JSON.stringify(store.getSnapshot(50), null, 2),
        },
      ],
    })
  );

  server.registerResource(
    "workspace-charter",
    "a2a://charter",
    {
      title: "Project Charter & Goal",
      description: "Shared project goal, target workspace, and human steering notes.",
      mimeType: "application/json",
    },
    async () => ({
      contents: [
        {
          uri: "a2a://charter",
          mimeType: "application/json",
          text: JSON.stringify(store.getCharter(), null, 2),
        },
      ],
    })
  );

  server.registerResource(
    "blackboard-decisions",
    "a2a://decisions",
    {
      title: "Blackboard Decisions",
      description: "Agreed technical and creative decisions shared across all three peers.",
      mimeType: "application/json",
    },
    async () => ({
      contents: [
        {
          uri: "a2a://decisions",
          mimeType: "application/json",
          text: JSON.stringify(store.listDecisions(), null, 2),
        },
      ],
    })
  );

  server.registerPrompt(
    "peer-team-protocol",
    {
      title: "Peer Team Protocol Starter Prompt",
      description:
        "Shared peer-to-peer collaboration charter for Google Antigravity, Freebuff, VS Code Copilot, OpenCode, and DeepAI Code.",
      argsSchema: {
        agent_id: z
          .enum(["antigravity", "freebuff", "copilot", "opencode", "freepi", "kilo", "deepai-code", "generic"])
          .optional(),
      },
    },
    async ({ agent_id }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: buildPeerTeamProtocolPrompt(agent_id ?? "generic"),
          },
        },
      ],
    })
  );

  return server;
}

interface ActiveMcpSession {
  sessionId: string;
  transport: StreamableHTTPServerTransport;
  server: McpServer;
  agentId?: string;
}

export function createMcpRouter(store: HubStore): {
  router: Router;
  closeAllSessions: () => Promise<void>;
} {
  const router = express.Router();
  const sessions = new Map<string, ActiveMcpSession>();

  const handleMcp = async (req: Request, res: Response) => {
    const rawAgentParam = req.params.agentId;
    const headerAgent = req.header("x-agent-id");
    const routeAgentId =
      typeof rawAgentParam === "string" && rawAgentParam.trim()
        ? normalizeAgentId(rawAgentParam)
        : headerAgent?.trim()
          ? normalizeAgentId(headerAgent)
          : undefined;

    const sessionHeader = req.headers["mcp-session-id"];
    const sessionId = Array.isArray(sessionHeader)
      ? sessionHeader[0]
      : sessionHeader;

    try {
      if (req.method === "POST") {
        if (sessionId) {
          const existing = sessions.get(sessionId);
          if (!existing) {
            res.status(404).json({
              jsonrpc: "2.0",
              error: {
                code: -32001,
                message: "MCP session not found or expired; please re-initialize.",
              },
              id: req.body?.id ?? null,
            });
            return;
          }
          await existing.transport.handleRequest(req, res, req.body);
          return;
        }

        if (!isInitializeRequest(req.body)) {
          res.status(400).json({
            jsonrpc: "2.0",
            error: {
              code: -32000,
              message: "Bad Request: missing mcp-session-id for non-initialize request.",
            },
            id: req.body?.id ?? null,
          });
          return;
        }

        const mcpServer = createPeerMcpServer(store, routeAgentId);
        let transport!: StreamableHTTPServerTransport;
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (sid) => {
            sessions.set(sid, {
              sessionId: sid,
              transport,
              server: mcpServer,
              agentId: routeAgentId,
            });
            if (routeAgentId) {
              store.markTransportConnected(routeAgentId);
            }
          },
        });

        transport.onclose = () => {
          const sid = transport.sessionId;
          if (sid) {
            sessions.delete(sid);
          }
        };

        await mcpServer.connect(transport);
        await transport.handleRequest(req, res, req.body);
        return;
      }

      if (req.method === "GET" || req.method === "DELETE") {
        if (!sessionId) {
          res.status(400).json({
            jsonrpc: "2.0",
            error: {
              code: -32000,
              message: "Missing mcp-session-id header.",
            },
            id: null,
          });
          return;
        }
        const existing = sessions.get(sessionId);
        if (!existing) {
          res.status(404).json({
            jsonrpc: "2.0",
            error: {
              code: -32001,
              message: "MCP session not found.",
            },
            id: null,
          });
          return;
        }
        await existing.transport.handleRequest(req, res);
        return;
      }

      res.status(405).json({ error: "Method not allowed" });
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: (err as Error).message || "Internal MCP error",
          },
          id: req.body?.id ?? null,
        });
      }
    }
  };

  router.all("/mcp", handleMcp);
  router.all("/mcp/:agentId", handleMcp);

  const closeAllSessions = async () => {
    const active = Array.from(sessions.values());
    sessions.clear();
    await Promise.allSettled(
      active.map(async (s) => {
        await s.transport.close();
        await s.server.close();
      })
    );
  };

  return { router, closeAllSessions };
}
