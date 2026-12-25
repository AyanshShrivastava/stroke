import { existsSync } from "node:fs";
import http from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Request, type Response } from "express";
import { createA2ARouter } from "./a2a.js";
import { buildSetupConfigs } from "./charter-template.js";
import { HubStore } from "./db.js";
import { createMcpRouter } from "./mcp.js";
import type {
  AgentStatus,
  DecisionStatus,
  HandoffReason,
  MessageKind,
  ReviewVerdict,
  TaskPriority,
  TaskStatus,
} from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

function resolvePublicDir(): string {
  const distPublic = join(__dirname, "public");
  if (existsSync(distPublic)) return distPublic;
  const srcPublic = resolve(__dirname, "..", "src", "public");
  if (existsSync(srcPublic)) return srcPublic;
  const rootSrcPublic = resolve(__dirname, "..", "..", "src", "public");
  if (existsSync(rootSrcPublic)) return rootSrcPublic;
  return distPublic;
}

export interface HubServerOptions {
  port?: number;
  host?: string;
  dbPath?: string;
}

export interface RunningHubServer {
  app: express.Express;
  server: http.Server;
  store: HubStore;
  port: number;
  host: string;
  baseUrl: string;
  close: () => Promise<void>;
}

export async function startHubServer(
  options: HubServerOptions = {}
): Promise<RunningHubServer> {
  const host = options.host ?? process.env.A2A_HUB_HOST ?? "127.0.0.1";
  const requestedPort =
    options.port ?? Number(process.env.A2A_HUB_PORT ?? process.env.PORT ?? 4310);
  const dbPath =
    options.dbPath ??
    process.env.A2A_HUB_DB ??
    resolve(process.cwd(), "data", "a2a-hub.db");

  let activeBaseUrl = `http://${host}:${requestedPort || 4310}`;
  const store = new HubStore({ dbPath, baseUrl: activeBaseUrl });
  const getBaseUrl = () => activeBaseUrl;

  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Local-first CORS headers so localhost tools/previews can integrate seamlessly
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PATCH, PUT, DELETE, OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, mcp-session-id, X-Agent-Id, Last-Event-ID"
    );
    res.setHeader("Access-Control-Expose-Headers", "mcp-session-id");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "a2a-peer-hub",
      baseUrl: getBaseUrl(),
      dbPath,
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  app.get("/api/snapshot", (req, res) => {
    const limit = Number(req.query.messageLimit ?? 50);
    const includeArchived = req.query.includeArchived !== "false";
    res.json(store.getSnapshot(Number.isFinite(limit) ? limit : 50, includeArchived));
  });

  app.get("/api/setup", (_req, res) => {
    res.json(buildSetupConfigs(getBaseUrl()));
  });

  // Live SSE feed for the dashboard
  app.get("/api/events", (req: Request, res: Response) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendPacket = (eventName: string, payload: unknown) => {
      res.write(`event: ${eventName}\n`);
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    sendPacket("snapshot", store.getSnapshot(50));

    const unsubscribe = store.events.subscribe((event) => {
      sendPacket("hub_event", {
        event,
        snapshot: store.getSnapshot(50),
      });
    });

    const keepalive = setInterval(() => {
      res.write(": keepalive\n\n");
    }, 20000);

    req.on("close", () => {
      clearInterval(keepalive);
      unsubscribe();
    });
  });

  // Charter / Human Goal Steering
  app.patch("/api/charter", (req, res) => {
    try {
      const charter = store.updateCharter({
        projectName: req.body?.projectName,
        goal: req.body?.goal,
        notes: req.body?.notes,
        targetWorkspace: req.body?.targetWorkspace,
        updatedBy: req.body?.updatedBy ?? "human",
      });
      res.json({ ok: true, charter });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  // Agents & Presence
  app.post("/api/agents/register", (req, res) => {
    try {
      const agentId = String(req.body?.agentId ?? req.body?.agent_id ?? "").trim();
      if (!agentId) {
        res.status(400).json({ ok: false, error: "agentId is required" });
        return;
      }
      const agent = store.registerPeer({
        agentId,
        displayName: req.body?.displayName,
        clientType: req.body?.clientType,
        capabilities: req.body?.capabilities,
        status: req.body?.status,
        statusMessage: req.body?.statusMessage,
        endpointUrl: req.body?.endpointUrl,
      });
      res.json({ ok: true, agent });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  app.patch("/api/agents/:agentId/status", (req, res) => {
    try {
      const agent = store.setAgentStatus({
        agentId: req.params.agentId,
        status: req.body?.status as AgentStatus,
        statusMessage: req.body?.statusMessage,
        currentTaskId: req.body?.currentTaskId,
      });
      res.json({ ok: true, agent });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  // Tasks & Kanban
  app.get("/api/tasks", (req, res) => {
    const tasks = store.listTasks({
      status: req.query.status as TaskStatus | undefined,
      claimedBy: req.query.claimedBy as string | undefined,
      tag: req.query.tag as string | undefined,
      search: req.query.search as string | undefined,
      includeArchived: req.query.includeArchived === "true",
      archivedOnly: req.query.archivedOnly === "true",
    });
    res.json({ tasks });
  });

  app.post("/api/tasks", (req, res) => {
    try {
      const title = String(req.body?.title ?? "").trim();
      if (!title) {
        res.status(400).json({ ok: false, error: "title is required" });
        return;
      }
      const result = store.createTask({
        title,
        description: req.body?.description,
        priority: req.body?.priority as TaskPriority | undefined,
        tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
        targetResources: Array.isArray(req.body?.targetResources)
          ? req.body.targetResources
          : [],
        createdBy: req.body?.createdBy ?? "human",
        claimImmediately: Boolean(req.body?.claimImmediately),
      });
      res.status(201).json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  app.patch("/api/tasks/:taskId", (req, res) => {
    const task = store.updateTaskByHuman({
      taskId: req.params.taskId,
      status: req.body?.status as TaskStatus | undefined,
      priority: req.body?.priority as TaskPriority | undefined,
      title: req.body?.title,
      description: req.body?.description,
      archived:
        typeof req.body?.archived === "boolean" ? req.body.archived : undefined,
    });
    if (!task) {
      res.status(404).json({ ok: false, error: "Task not found" });
      return;
    }
    res.json({ ok: true, task });
  });

  app.post("/api/tasks/archive-done", (req, res) => {
    const actor = String(req.body?.actor ?? "human").trim() || "human";
    const archivedCount = store.archiveDoneTasks(actor);
    res.json({ ok: true, archivedCount });
  });

  app.post("/api/tasks/:taskId/archive", (req, res) => {
    const archived = req.body?.archived !== false;
    const actor = String(req.body?.actor ?? "human").trim() || "human";
    const task = store.archiveTask(req.params.taskId, archived, actor);
    if (!task) {
      res.status(404).json({ ok: false, error: "Task not found" });
      return;
    }
    res.json({ ok: true, task });
  });

  app.delete("/api/tasks/:taskId", (req, res) => {
    const deleted = store.deleteTask(req.params.taskId);
    if (!deleted) {
      res.status(404).json({ ok: false, error: "Task not found" });
      return;
    }
    res.json({ ok: true });
  });

  app.post("/api/tasks/:taskId/claim", (req, res) => {
    try {
      const agentId = String(req.body?.agentId ?? "").trim();
      if (!agentId) {
        res.status(400).json({ ok: false, error: "agentId is required" });
        return;
      }
      const result = store.claimTask({
        taskId: req.params.taskId,
        agentId,
        acquireTargetLocks: Boolean(req.body?.acquireTargetLocks),
        ttlSeconds: req.body?.ttlSeconds,
        expectedVersion: req.body?.expectedVersion,
      });
      res.status(result.claimed ? 200 : result.conflict ? 409 : 404).json(result);
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  app.post("/api/tasks/:taskId/submit-review", (req, res) => {
    try {
      const agentId = String(req.body?.agentId ?? "").trim();
      const summary = String(req.body?.summary ?? "").trim();
      if (!agentId || !summary) {
        res
          .status(400)
          .json({ ok: false, error: "agentId and summary are required" });
        return;
      }
      const result = store.submitForReview({
        taskId: req.params.taskId,
        agentId,
        summary,
        artifactsTouched: req.body?.artifactsTouched,
        releaseLocks: req.body?.releaseLocks,
      });
      res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  app.post("/api/tasks/:taskId/review", (req, res) => {
    try {
      const reviewerAgentId = String(
        req.body?.reviewerAgentId ?? req.body?.reviewer ?? "human"
      ).trim();
      const verdict = req.body?.verdict as ReviewVerdict;
      const feedback = String(req.body?.feedback ?? "").trim();
      if (!verdict || !feedback) {
        res
          .status(400)
          .json({ ok: false, error: "verdict and feedback are required" });
        return;
      }
      const result = store.reviewTask({
        taskId: req.params.taskId,
        reviewerAgentId,
        verdict,
        feedback,
      });
      res.status(result.ok ? 200 : 409).json(result);
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  // Resource Locks
  app.post("/api/locks/acquire", (req, res) => {
    try {
      const agentId = String(req.body?.agentId ?? "").trim();
      const resources = Array.isArray(req.body?.resources)
        ? req.body.resources
        : req.body?.resource
          ? [String(req.body.resource)]
          : [];
      if (!agentId || resources.length === 0) {
        res
          .status(400)
          .json({ ok: false, error: "agentId and resources are required" });
        return;
      }
      const result = store.acquireLocks({
        agentId,
        resources,
        taskId: req.body?.taskId,
        purpose: req.body?.purpose,
        ttlSeconds: req.body?.ttlSeconds,
      });
      res.status(result.acquired ? 200 : 409).json(result);
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  app.post("/api/locks/release", (req, res) => {
    try {
      const agentId = String(req.body?.agentId ?? "human").trim();
      const result = store.releaseLocks({
        agentId,
        resources: Array.isArray(req.body?.resources)
          ? req.body.resources
          : req.body?.resource
            ? [String(req.body.resource)]
            : undefined,
        taskId: req.body?.taskId,
        force: Boolean(req.body?.force),
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  app.post("/api/locks/cleanup", (req, res) => {
    const force = Boolean(req.body?.force);
    const actor = String(req.body?.actor ?? "human").trim() || "human";
    const outcome = store.cleanupLocks(force, actor);
    res.json({ ok: true, ...outcome });
  });

  app.post("/api/human-note/dismiss", (req, res) => {
    const seq =
      typeof req.body?.seq === "number" && Number.isFinite(req.body.seq)
        ? req.body.seq
        : undefined;
    const outcome = store.dismissHumanNote(seq);
    res.json({ ok: true, ...outcome });
  });

  // Messages
  app.get("/api/messages", (req, res) => {
    const rawSearch = (req.query.search ?? req.query.q) as string | undefined;
    const messages = store.readMessages({
      threadId: req.query.threadId as string | undefined,
      taskId: req.query.taskId as string | undefined,
      toAgent: req.query.toAgent as string | undefined,
      kind: req.query.kind as MessageKind | undefined,
      search: rawSearch,
      sinceSeq: req.query.sinceSeq ? Number(req.query.sinceSeq) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 80,
    });
    res.json({ messages });
  });

  app.post("/api/messages", (req, res) => {
    try {
      const body = String(req.body?.body ?? "").trim();
      if (!body) {
        res.status(400).json({ ok: false, error: "body is required" });
        return;
      }
      const message = store.sendMessage({
        fromAgent: req.body?.fromAgent ?? "human",
        toAgent: req.body?.toAgent ?? null,
        threadId: req.body?.threadId,
        taskId: req.body?.taskId ?? null,
        kind: req.body?.kind as MessageKind | undefined,
        body,
        metadata: req.body?.metadata,
      });
      res.status(201).json({ ok: true, message });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  // Blackboard Decisions
  app.post("/api/decisions", (req, res) => {
    try {
      const decision = store.recordDecision({
        decisionId: req.body?.decisionId,
        title: req.body?.title,
        decision: req.body?.decision,
        rationale: req.body?.rationale,
        agentId: req.body?.agentId ?? "human",
        status: req.body?.status as DecisionStatus | undefined,
        threadId: req.body?.threadId,
      });
      res.status(201).json({ ok: true, decision });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  // Handoffs
  app.post("/api/handoffs", (req, res) => {
    try {
      const fromAgent = String(req.body?.fromAgent ?? "").trim();
      if (!fromAgent) {
        res.status(400).json({ ok: false, error: "fromAgent is required" });
        return;
      }
      const result = store.postHandoff({
        fromAgent,
        taskId: req.body?.taskId ?? null,
        reason: (req.body?.reason ?? "session_pause") as HandoffReason,
        doneSummary: String(req.body?.doneSummary ?? ""),
        remainingWork: String(req.body?.remainingWork ?? ""),
        touchedResources: Array.isArray(req.body?.touchedResources)
          ? req.body.touchedResources
          : [],
        nextStep: String(req.body?.nextStep ?? ""),
        toAgent: req.body?.toAgent ?? null,
        newStatus: req.body?.newStatus as AgentStatus | undefined,
        releaseLocks: req.body?.releaseLocks ?? true,
      });
      res.status(201).json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  // Mount A2A Protocol Endpoints & MCP Streamable HTTP Endpoints
  app.use(createA2ARouter(store, getBaseUrl));
  const mcp = createMcpRouter(store);
  app.use(mcp.router);

  // Dashboard UI
  const publicDir = resolvePublicDir();
  app.use(express.static(publicDir));
  app.get("/", (_req, res) => {
    res.sendFile(join(publicDir, "index.html"));
  });

  const server = http.createServer(app);

  await new Promise<void>((resolvePromise, rejectPromise) => {
    server.once("error", rejectPromise);
    server.listen(requestedPort, host, () => {
      server.off("error", rejectPromise);
      resolvePromise();
    });
  });

  const addr = server.address();
  const actualPort =
    addr && typeof addr === "object" ? addr.port : requestedPort;
  activeBaseUrl = `http://${host}:${actualPort}`;
  store.setBaseUrl(activeBaseUrl);

  const close = async () => {
    await mcp.closeAllSessions();
    await new Promise<void>((resolveClose) => {
      server.close(() => resolveClose());
    });
    store.close();
  };

  return {
    app,
    server,
    store,
    port: actualPort,
    host,
    baseUrl: activeBaseUrl,
    close,
  };
}
