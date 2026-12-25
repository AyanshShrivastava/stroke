import { randomUUID } from "node:crypto";
import express, { type Request, type Response, type Router } from "express";
import { HubStore } from "./db.js";
import type { A2AAgentCard, BoardTask, MessageKind } from "./types.js";

function mapTaskToA2AState(status: BoardTask["status"]): string {
  switch (status) {
    case "open":
      return "submitted";
    case "in_progress":
      return "working";
    case "needs_review":
      return "input-required";
    case "done":
      return "completed";
  }
}

function buildHubAgentCard(baseUrl: string): A2AAgentCard {
  const clean = baseUrl.replace(/\/+$/, "");
  return {
    name: "Local Peer-to-Peer A2A Collaboration Hub",
    description:
      "Equal five-peer local A2A + MCP coordination server bridging Google Antigravity, Freebuff, VS Code GitHub Copilot, OpenCode, and DeepAI Code with shared Kanban tasks, atomic resource locks, blackboard decisions, mutual peer review, and quota handoffs.",
    version: "1.0.0",
    provider: {
      organization: "Local Peer Collective",
      url: clean,
    },
    supportedInterfaces: [
      {
        url: `${clean}/a2a/v1`,
        protocolBinding: "JSONRPC",
        protocolVersion: "1.0",
      },
      {
        url: `${clean}/mcp`,
        protocolBinding: "MCP",
        protocolVersion: "2025-03-26",
      },
    ],
    capabilities: {
      streaming: true,
      pushNotifications: false,
      extendedAgentCard: false,
    },
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["text/plain", "application/json"],
    skills: [
      {
        id: "peer_discovery",
        name: "Peer Discovery & Agent Cards",
        description: "Register and inspect equal peer agents (freebuff, opencode, freepi, kilo, antigravity, copilot, deepai-code) and live presence.",
        tags: ["a2a", "presence", "discovery"],
      },
      {
        id: "shared_kanban_board",
        name: "Self-Organizing Shared Task Board",
        description: "Propose, volunteer, claim, and peer-review tasks without a central dictator.",
        tags: ["kanban", "tasks", "peer-review"],
      },
      {
        id: "conflict_free_locks",
        name: "Atomic Resource Locking",
        description: "Acquire and release exclusive file/module/animation locks with SQLite WAL concurrency safety.",
        tags: ["locks", "concurrency"],
      },
      {
        id: "peer_messaging_and_handoffs",
        name: "Direct Peer Messaging & Quota Handoffs",
        description: "Broadcast updates, critique peers, record blackboard decisions, and execute clean mid-task handoffs.",
        tags: ["messaging", "blackboard", "handoff"],
      },
    ],
  };
}

function extractTextFromA2AParts(parts: unknown): string {
  if (!Array.isArray(parts)) return "";
  const chunks: string[] = [];
  for (const part of parts) {
    if (part && typeof part === "object") {
      const p = part as Record<string, unknown>;
      if (typeof p.text === "string" && p.text.trim()) {
        chunks.push(p.text.trim());
      } else if (p.data !== undefined) {
        chunks.push(JSON.stringify(p.data));
      }
    }
  }
  return chunks.join("\n").trim();
}

export function createA2ARouter(store: HubStore, getBaseUrl: () => string): Router {
  const router = express.Router();

  const serveHubCard = (_req: Request, res: Response) => {
    res.json(buildHubAgentCard(getBaseUrl()));
  };

  router.get("/.well-known/agent-card.json", serveHubCard);
  router.get("/.well-known/agent.json", serveHubCard);

  router.get("/a2a/peers", (_req, res) => {
    const peers = store.listAgents().map((agent) => ({
      agentId: agent.agentId,
      displayName: agent.displayName,
      status: agent.status,
      connected: agent.connected,
      currentTaskId: agent.currentTaskId,
      lastSeenAt: agent.lastSeenAt,
      agentCardUrl: `${getBaseUrl()}/a2a/peers/${agent.agentId}/.well-known/agent-card.json`,
      agentCard: agent.agentCard,
    }));
    res.json({ peers });
  });

  router.get("/a2a/peers/:agentId/.well-known/agent-card.json", (req, res) => {
    try {
      const agent = store.getAgent(req.params.agentId);
      if (!agent) {
        res.status(404).json({ error: `Peer '${req.params.agentId}' not found` });
        return;
      }
      res.json(agent.agentCard);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post("/a2a/v1", (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
      res.status(400).json({
        jsonrpc: "2.0",
        error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" },
        id: body?.id ?? null,
      });
      return;
    }

    const rpcId = (body.id as string | number | null | undefined) ?? null;
    const method = body.method;
    const params = (body.params as Record<string, unknown> | undefined) ?? {};

    try {
      if (method === "peers/list") {
        const peers = store.listAgents();
        res.json({ jsonrpc: "2.0", id: rpcId, result: { peers } });
        return;
      }

      if (method === "peers/register") {
        const agentId = String(params.agentId ?? params.agent_id ?? "").trim();
        if (!agentId) {
          res.status(400).json({
            jsonrpc: "2.0",
            id: rpcId,
            error: { code: -32602, message: "Missing agentId" },
          });
          return;
        }
        const agent = store.registerPeer({
          agentId,
          displayName:
            typeof params.displayName === "string"
              ? params.displayName
              : undefined,
          capabilities: Array.isArray(params.capabilities)
            ? params.capabilities.map(String)
            : undefined,
          status:
            typeof params.status === "string"
              ? (params.status as "active" | "reviewing" | "idle" | "rate_limited" | "offline")
              : "active",
          statusMessage:
            typeof params.statusMessage === "string"
              ? params.statusMessage
              : undefined,
        });
        res.json({ jsonrpc: "2.0", id: rpcId, result: { agent } });
        return;
      }

      if (method === "tasks/get" || method === "GetTask") {
        const id = String(params.id ?? params.taskId ?? "").trim();
        const task = store.getTask(id);
        if (!task) {
          res.status(404).json({
            jsonrpc: "2.0",
            id: rpcId,
            error: { code: -32001, message: `Task '${id}' not found` },
          });
          return;
        }
        const history = store.readMessages({ taskId: task.id, limit: 50 }).map((m) => ({
          messageId: m.id,
          role: m.fromAgent === "human" ? "user" : "agent",
          parts: [{ kind: "text", text: `[${m.fromAgent}] ${m.body}` }],
          metadata: {
            fromAgent: m.fromAgent,
            toAgent: m.toAgent,
            kind: m.kind,
            createdAt: m.createdAt,
          },
        }));
        res.json({
          jsonrpc: "2.0",
          id: rpcId,
          result: {
            id: task.id,
            contextId: `task:${task.id}`,
            status: {
              state: mapTaskToA2AState(task.status),
              timestamp: task.updatedAt,
              message: {
                messageId: randomUUID(),
                role: "agent",
                parts: [{ kind: "text", text: task.title }],
              },
            },
            history,
            metadata: {
              boardTask: task,
            },
          },
        });
        return;
      }

      if (method === "tasks/cancel" || method === "CancelTask") {
        const id = String(params.id ?? params.taskId ?? "").trim();
        const updated = store.updateTaskByHuman({ taskId: id, status: "open" });
        if (!updated) {
          res.status(404).json({
            jsonrpc: "2.0",
            id: rpcId,
            error: { code: -32001, message: `Task '${id}' not found` },
          });
          return;
        }
        res.json({
          jsonrpc: "2.0",
          id: rpcId,
          result: {
            id: updated.id,
            status: { state: "canceled", timestamp: updated.updatedAt },
            metadata: { boardTask: updated },
          },
        });
        return;
      }

      if (
        method === "message/send" ||
        method === "SendMessage" ||
        method === "message/stream" ||
        method === "SendStreamingMessage"
      ) {
        const msgObj = (params.message as Record<string, unknown> | undefined) ?? params;
        const meta = (msgObj.metadata as Record<string, unknown> | undefined) ?? {};
        const text =
          extractTextFromA2AParts(msgObj.parts) ||
          (typeof msgObj.text === "string" ? msgObj.text.trim() : "") ||
          (typeof msgObj.body === "string" ? msgObj.body.trim() : "");

        if (!text) {
          res.status(400).json({
            jsonrpc: "2.0",
            id: rpcId,
            error: {
              code: -32602,
              message: "Message must contain non-empty parts or text",
            },
          });
          return;
        }

        const fromAgent = String(
          meta.fromAgent ?? params.fromAgent ?? "antigravity"
        );
        const toAgent =
          typeof (meta.toAgent ?? params.toAgent) === "string"
            ? String(meta.toAgent ?? params.toAgent)
            : null;
        const taskId =
          typeof (msgObj.taskId ?? meta.taskId ?? params.taskId) === "string"
            ? String(msgObj.taskId ?? meta.taskId ?? params.taskId)
            : null;
        const threadId =
          typeof (msgObj.contextId ?? meta.threadId ?? params.threadId) === "string"
            ? String(msgObj.contextId ?? meta.threadId ?? params.threadId)
            : undefined;
        const kind = (typeof meta.kind === "string"
          ? meta.kind
          : toAgent
            ? "direct"
            : "broadcast") as MessageKind;

        const posted = store.sendMessage({
          fromAgent,
          toAgent,
          taskId,
          threadId,
          kind,
          body: text,
          metadata: meta,
        });

        const a2aResponseMessage = {
          messageId: posted.id,
          contextId: posted.threadId,
          taskId: posted.taskId ?? undefined,
          role: "agent",
          parts: [{ kind: "text", text: posted.body }],
          metadata: {
            seq: posted.seq,
            fromAgent: posted.fromAgent,
            toAgent: posted.toAgent,
            kind: posted.kind,
            createdAt: posted.createdAt,
          },
        };

        if (method === "message/stream" || method === "SendStreamingMessage") {
          res.setHeader("Content-Type", "text/event-stream");
          res.setHeader("Cache-Control", "no-cache");
          res.setHeader("Connection", "keep-alive");
          res.write(
            `data: ${JSON.stringify({
              jsonrpc: "2.0",
              id: rpcId,
              result: {
                kind: "message",
                message: a2aResponseMessage,
              },
            })}\n\n`
          );
          const unsub = store.events.subscribe((ev) => {
            res.write(
              `data: ${JSON.stringify({
                jsonrpc: "2.0",
                id: rpcId,
                result: {
                  kind: "hub-event",
                  event: ev,
                },
              })}\n\n`
            );
          });
          req.on("close", () => {
            unsub();
          });
          return;
        }

        res.json({
          jsonrpc: "2.0",
          id: rpcId,
          result: a2aResponseMessage,
        });
        return;
      }

      res.status(404).json({
        jsonrpc: "2.0",
        id: rpcId,
        error: { code: -32601, message: `Method '${method}' not found` },
      });
    } catch (err) {
      res.status(500).json({
        jsonrpc: "2.0",
        id: rpcId,
        error: { code: -32603, message: (err as Error).message },
      });
    }
  });

  return router;
}
