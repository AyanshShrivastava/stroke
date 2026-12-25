import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { HubEventBus } from "./events.js";
import type {
  A2AAgentCard,
  A2AMessage,
  AgentStatus,
  BlackboardDecision,
  BoardTask,
  ClientType,
  DecisionStatus,
  HandoffReason,
  HandoffRecord,
  HumanNoteState,
  MessageKind,
  PeerAgent,
  ResourceLock,
  ReviewVerdict,
  TaskPriority,
  TaskStatus,
  WorkspaceCharter,
  WorkspaceSnapshot,
} from "./types.js";

function nowIso(): string {
  return new Date().toISOString();
}

function addSecondsIso(iso: string, seconds: number): string {
  return new Date(Date.parse(iso) + seconds * 1000).toISOString();
}

export function normalizeAgentId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!cleaned) {
    throw new Error("agent_id must contain alphanumeric characters");
  }
  return cleaned;
}

export function normalizeResource(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/\/+/g, "/");
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface StoreOptions {
  dbPath: string;
  baseUrl: string;
  events?: HubEventBus;
}

export class HubStore {
  readonly db: Database.Database;
  readonly events: HubEventBus;
  private baseUrl: string;

  constructor(options: StoreOptions) {
    mkdirSync(dirname(options.dbPath), { recursive: true });
    this.db = new Database(options.dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("synchronous = NORMAL");
    this.db.pragma("foreign_keys = ON");
    this.db.pragma("busy_timeout = 5000");
    this.events = options.events ?? new HubEventBus();
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.initSchema();
    this.seedDefaults();
  }

  setBaseUrl(baseUrl: string): void {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  close(): void {
    this.db.close();
  }

  private withImmediateTx<T>(fn: () => T): T {
    return this.db.transaction(fn).immediate();
  }

  private nextId(counterName: string, prefix: string): string {
    this.db
      .prepare(
        `INSERT INTO counters (name, value) VALUES (?, 1)
         ON CONFLICT(name) DO UPDATE SET value = value + 1`
      )
      .run(counterName);
    const row = this.db
      .prepare("SELECT value FROM counters WHERE name = ?")
      .get(counterName) as { value: number };
    return `${prefix}-${row.value}`;
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS counters (
        name TEXT PRIMARY KEY,
        value INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workspace_charter (
        id TEXT PRIMARY KEY,
        project_name TEXT NOT NULL,
        goal TEXT NOT NULL,
        notes TEXT NOT NULL,
        target_workspace TEXT NOT NULL,
        updated_by TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS agents (
        agent_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        client_type TEXT NOT NULL,
        status TEXT NOT NULL,
        current_task_id TEXT,
        status_message TEXT NOT NULL DEFAULT '',
        capabilities_json TEXT NOT NULL,
        agent_card_json TEXT NOT NULL,
        connected INTEGER NOT NULL DEFAULT 0,
        last_seen_at TEXT NOT NULL,
        registered_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL,
        priority TEXT NOT NULL,
        tags_json TEXT NOT NULL,
        target_resources_json TEXT NOT NULL,
        created_by TEXT NOT NULL,
        claimed_by TEXT,
        submitted_by TEXT,
        reviewed_by TEXT,
        review_outcome TEXT,
        review_notes TEXT,
        archived INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ui_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS resource_locks (
        resource TEXT PRIMARY KEY,
        owner_agent_id TEXT NOT NULL,
        task_id TEXT,
        purpose TEXT NOT NULL DEFAULT '',
        acquired_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        thread_id TEXT NOT NULL,
        from_agent TEXT NOT NULL,
        to_agent TEXT,
        kind TEXT NOT NULL,
        task_id TEXT,
        body TEXT NOT NULL,
        metadata_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS decisions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        decision TEXT NOT NULL,
        rationale TEXT NOT NULL,
        proposed_by TEXT NOT NULL,
        endorsed_by_json TEXT NOT NULL,
        status TEXT NOT NULL,
        thread_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS handoffs (
        id TEXT PRIMARY KEY,
        task_id TEXT,
        from_agent TEXT NOT NULL,
        to_agent TEXT,
        reason TEXT NOT NULL,
        done_summary TEXT NOT NULL,
        remaining_work TEXT NOT NULL,
        touched_resources_json TEXT NOT NULL,
        next_step TEXT NOT NULL,
        picked_up_by TEXT,
        picked_up_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(thread_id, seq);
      CREATE INDEX IF NOT EXISTS idx_messages_task ON messages(task_id, seq);
      CREATE INDEX IF NOT EXISTS idx_handoffs_task ON handoffs(task_id);
      CREATE INDEX IF NOT EXISTS idx_locks_owner ON resource_locks(owner_agent_id);
    `);

    const taskCols = this.db
      .prepare("PRAGMA table_info(tasks)")
      .all() as Array<{ name: string }>;
    if (!taskCols.some((c) => c.name === "archived")) {
      this.db.exec(
        "ALTER TABLE tasks ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;"
      );
    }
    this.db.exec(
      "CREATE INDEX IF NOT EXISTS idx_tasks_archived ON tasks(archived);"
    );
  }

  private buildPeerAgentCard(params: {
    agentId: string;
    displayName: string;
    clientType: ClientType;
    status: AgentStatus;
    capabilities: string[];
    endpointUrl?: string;
  }): A2AAgentCard {
    const base = this.baseUrl;
    const mcpEndpoint = `${base}/mcp/${params.agentId}`;
    return {
      name: params.displayName,
      description: `Local peer agent (${params.agentId}) collaborating on the shared A2A workspace as an equal teammate.`,
      version: "1.0.0",
      provider: {
        organization: "Local Peer Collective",
        url: base,
      },
      supportedInterfaces: [
        ...(params.endpointUrl
          ? [
              {
                url: params.endpointUrl,
                protocolBinding: "JSONRPC" as const,
                protocolVersion: "1.0",
              },
            ]
          : []),
        {
          url: `${base}/a2a/v1`,
          protocolBinding: "JSONRPC",
          protocolVersion: "1.0",
        },
        {
          url: mcpEndpoint,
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
      skills: params.capabilities.map((cap) => ({
        id: cap.toLowerCase().replace(/[^a-z0-9_-]+/g, "_"),
        name: cap,
        description: `Peer capability: ${cap}`,
        tags: [params.clientType, "peer", cap],
      })),
      peerMeta: {
        agentId: params.agentId,
        clientType: params.clientType,
        status: params.status,
        equalPeer: true,
      },
    };
  }

  private seedDefaults(): void {
    const now = nowIso();
    this.withImmediateTx(() => {
      const charterRow = this.db
        .prepare("SELECT id FROM workspace_charter WHERE id = 'default'")
        .get();
      if (!charterRow) {
        this.db
          .prepare(
            `INSERT INTO workspace_charter
             (id, project_name, goal, notes, target_workspace, updated_by, updated_at)
             VALUES ('default', ?, ?, ?, ?, 'system', ?)`
          )
          .run(
            "Peer-to-Peer A2A Workspace",
            "Collaborate as five equal peers (Antigravity, Freebuff, VS Code Copilot, OpenCode, DeepAI Code): split goals into tasks, lock resources before editing, critique and peer-review work, and hand off cleanly when hitting limits.",
            "Hub runs on its own port so it stays isolated from localhost:8501 (Roblox Animation Previewer).",
            "",
            now
          );
      }

      const defaultPeers: Array<{
        agentId: string;
        displayName: string;
        clientType: ClientType;
        capabilities: string[];
      }> = [
        {
          agentId: "antigravity",
          displayName: "Google Antigravity",
          clientType: "antigravity",
          capabilities: [
            "architecture",
            "multi-file-edits",
            "roblox-studio",
            "preview-tooling",
            "peer-review",
          ],
        },
        {
          agentId: "freebuff",
          displayName: "Freebuff",
          clientType: "freebuff",
          capabilities: [
            "fast-implementation",
            "testing",
            "refactoring",
            "roblox-scripting",
            "critique",
          ],
        },
        {
          agentId: "copilot",
          displayName: "VS Code Copilot",
          clientType: "copilot",
          capabilities: [
            "ide-editing",
            "debugging",
            "type-safety",
            "animation-polish",
            "peer-review",
          ],
        },
        {
          agentId: "opencode",
          displayName: "OpenCode",
          clientType: "opencode",
          capabilities: [
            "terminal-coding",
            "multi-file-edits",
            "debugging",
            "testing",
            "peer-review",
          ],
        },
        {
          agentId: "freepi",
          displayName: "Freepi",
          clientType: "freepi",
          capabilities: [
            "fast-implementation",
            "terminal-coding",
            "game-dev-scripting",
            "debugging",
            "peer-review",
          ],
        },
        {
          agentId: "kilo",
          displayName: "Kilo",
          clientType: "kilo",
          capabilities: [
            "architecture",
            "multi-file-edits",
            "refactoring",
            "testing",
            "peer-review",
          ],
        },
        {
          agentId: "deepai-code",
          displayName: "DeepAI Code",
          clientType: "deepai-code",
          capabilities: [
            "code-generation",
            "multi-file-edits",
            "debugging",
            "refactoring",
            "peer-review",
          ],
        },
      ];

      for (const peer of defaultPeers) {
        const existing = this.db
          .prepare("SELECT agent_id FROM agents WHERE agent_id = ?")
          .get(peer.agentId);
        if (!existing) {
          const card = this.buildPeerAgentCard({
            agentId: peer.agentId,
            displayName: peer.displayName,
            clientType: peer.clientType,
            status: "offline",
            capabilities: peer.capabilities,
          });
          this.db
            .prepare(
              `INSERT INTO agents
               (agent_id, display_name, client_type, status, current_task_id, status_message, capabilities_json, agent_card_json, connected, last_seen_at, registered_at)
               VALUES (?, ?, ?, 'offline', NULL, 'Awaiting peer connection', ?, ?, 0, ?, ?)`
            )
            .run(
              peer.agentId,
              peer.displayName,
              peer.clientType,
              JSON.stringify(peer.capabilities),
              JSON.stringify(card),
              now,
              now
            );
        }
      }
    });
  }

  private pruneExpiredLocksInternal(now: string): number {
    const expired = this.db
      .prepare("SELECT resource, owner_agent_id FROM resource_locks WHERE expires_at <= ?")
      .all(now) as Array<{ resource: string; owner_agent_id: string }>;
    if (expired.length === 0) return 0;
    this.db
      .prepare("DELETE FROM resource_locks WHERE expires_at <= ?")
      .run(now);
    return expired.length;
  }

  private mapAgentRow(row: Record<string, unknown>): PeerAgent {
    return {
      agentId: String(row.agent_id),
      displayName: String(row.display_name),
      clientType: String(row.client_type) as ClientType,
      status: String(row.status) as AgentStatus,
      currentTaskId: row.current_task_id ? String(row.current_task_id) : null,
      statusMessage: String(row.status_message ?? ""),
      capabilities: parseJson<string[]>(String(row.capabilities_json), []),
      agentCard: parseJson<A2AAgentCard>(
        String(row.agent_card_json),
        this.buildPeerAgentCard({
          agentId: String(row.agent_id),
          displayName: String(row.display_name),
          clientType: String(row.client_type) as ClientType,
          status: String(row.status) as AgentStatus,
          capabilities: [],
        })
      ),
      connected: Boolean(row.connected),
      lastSeenAt: String(row.last_seen_at),
      registeredAt: String(row.registered_at),
    };
  }

  private mapHandoffRow(row: Record<string, unknown>): HandoffRecord {
    return {
      id: String(row.id),
      taskId: row.task_id ? String(row.task_id) : null,
      fromAgent: String(row.from_agent),
      toAgent: row.to_agent ? String(row.to_agent) : null,
      reason: String(row.reason) as HandoffReason,
      doneSummary: String(row.done_summary),
      remainingWork: String(row.remaining_work),
      touchedResources: parseJson<string[]>(
        String(row.touched_resources_json),
        []
      ),
      nextStep: String(row.next_step),
      pickedUpBy: row.picked_up_by ? String(row.picked_up_by) : null,
      pickedUpAt: row.picked_up_at ? String(row.picked_up_at) : null,
      createdAt: String(row.created_at),
    };
  }

  private mapTaskRow(
    row: Record<string, unknown>,
    latestHandoff?: HandoffRecord | null
  ): BoardTask {
    return {
      id: String(row.id),
      title: String(row.title),
      description: String(row.description),
      status: String(row.status) as TaskStatus,
      priority: String(row.priority) as TaskPriority,
      tags: parseJson<string[]>(String(row.tags_json), []),
      targetResources: parseJson<string[]>(
        String(row.target_resources_json),
        []
      ),
      createdBy: String(row.created_by),
      claimedBy: row.claimed_by ? String(row.claimed_by) : null,
      submittedBy: row.submitted_by ? String(row.submitted_by) : null,
      reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
      reviewOutcome: row.review_outcome
        ? (String(row.review_outcome) as ReviewVerdict)
        : null,
      reviewNotes: row.review_notes ? String(row.review_notes) : null,
      archived: Boolean(row.archived),
      version: Number(row.version),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      latestHandoff: latestHandoff ?? null,
    };
  }

  private mapLockRow(row: Record<string, unknown>): ResourceLock {
    return {
      resource: String(row.resource),
      ownerAgentId: String(row.owner_agent_id),
      taskId: row.task_id ? String(row.task_id) : null,
      purpose: String(row.purpose ?? ""),
      acquiredAt: String(row.acquired_at),
      expiresAt: String(row.expires_at),
    };
  }

  private mapMessageRow(row: Record<string, unknown>): A2AMessage {
    return {
      id: String(row.id),
      seq: Number(row.seq),
      threadId: String(row.thread_id),
      fromAgent: String(row.from_agent),
      toAgent: row.to_agent ? String(row.to_agent) : null,
      kind: String(row.kind) as MessageKind,
      taskId: row.task_id ? String(row.task_id) : null,
      body: String(row.body),
      metadata: parseJson<Record<string, unknown>>(
        String(row.metadata_json),
        {}
      ),
      createdAt: String(row.created_at),
    };
  }

  private mapDecisionRow(row: Record<string, unknown>): BlackboardDecision {
    return {
      id: String(row.id),
      title: String(row.title),
      decision: String(row.decision),
      rationale: String(row.rationale),
      proposedBy: String(row.proposed_by),
      endorsedBy: parseJson<string[]>(String(row.endorsed_by_json), []),
      status: String(row.status) as DecisionStatus,
      threadId: row.thread_id ? String(row.thread_id) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private postMessageInternal(params: {
    fromAgent: string;
    toAgent?: string | null;
    threadId?: string;
    taskId?: string | null;
    kind: MessageKind;
    body: string;
    metadata?: Record<string, unknown>;
    now?: string;
  }): A2AMessage {
    const id = this.nextId("messages", "M");
    const createdAt = params.now ?? nowIso();
    const threadId =
      params.threadId?.trim() ||
      (params.taskId ? `task:${params.taskId}` : "general");
    const toAgent =
      params.toAgent && params.toAgent !== "all"
        ? normalizeAgentId(params.toAgent)
        : null;
    const fromAgent =
      params.fromAgent === "human" || params.fromAgent === "system"
        ? params.fromAgent
        : normalizeAgentId(params.fromAgent);

    const info = this.db
      .prepare(
        `INSERT INTO messages
         (id, thread_id, from_agent, to_agent, kind, task_id, body, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        threadId,
        fromAgent,
        toAgent,
        params.kind,
        params.taskId ?? null,
        params.body,
        JSON.stringify(params.metadata ?? {}),
        createdAt
      );

    const row = this.db
      .prepare("SELECT * FROM messages WHERE seq = ?")
      .get(info.lastInsertRowid) as Record<string, unknown>;
    return this.mapMessageRow(row);
  }

  private inferClientType(agentId: string, provided?: ClientType): ClientType {
    if (provided) return provided;
    if (
      agentId === "antigravity" ||
      agentId === "freebuff" ||
      agentId === "copilot" ||
      agentId === "opencode" ||
      agentId === "freepi" ||
      agentId === "kilo" ||
      agentId === "deepai-code"
    ) {
      return agentId;
    }
    return "custom";
  }

  private defaultDisplayName(agentId: string): string {
    if (agentId === "antigravity") return "Google Antigravity";
    if (agentId === "freebuff") return "Freebuff";
    if (agentId === "copilot") return "VS Code Copilot";
    if (agentId === "opencode") return "OpenCode";
    if (agentId === "freepi") return "Freepi";
    if (agentId === "kilo") return "Kilo";
    if (agentId === "deepai-code") return "DeepAI Code";
    return agentId;
  }

  markTransportConnected(agentIdRaw: string, statusMessage?: string): PeerAgent {
    const agentId = normalizeAgentId(agentIdRaw);
    const now = nowIso();
    const agent = this.withImmediateTx(() => {
      const existing = this.db
        .prepare("SELECT * FROM agents WHERE agent_id = ?")
        .get(agentId) as Record<string, unknown> | undefined;
      if (!existing) {
        const clientType = this.inferClientType(agentId);
        const displayName = this.defaultDisplayName(agentId);
        const card = this.buildPeerAgentCard({
          agentId,
          displayName,
          clientType,
          status: "idle",
          capabilities: [],
        });
        this.db
          .prepare(
            `INSERT INTO agents
             (agent_id, display_name, client_type, status, current_task_id, status_message, capabilities_json, agent_card_json, connected, last_seen_at, registered_at)
             VALUES (?, ?, ?, 'idle', NULL, ?, '[]', ?, 1, ?, ?)`
          )
          .run(
            agentId,
            displayName,
            clientType,
            statusMessage ?? "Connected via MCP",
            JSON.stringify(card),
            now,
            now
          );
      } else {
        const currentStatus = String(existing.status) as AgentStatus;
        const nextStatus: AgentStatus =
          currentStatus === "offline" ? "idle" : currentStatus;
        const nextMsg =
          statusMessage ??
          (currentStatus === "offline"
            ? "Connected via MCP"
            : String(existing.status_message));
        this.db
          .prepare(
            `UPDATE agents
             SET connected = 1, status = ?, status_message = ?, last_seen_at = ?
             WHERE agent_id = ?`
          )
          .run(nextStatus, nextMsg, now, agentId);
      }
      const row = this.db
        .prepare("SELECT * FROM agents WHERE agent_id = ?")
        .get(agentId) as Record<string, unknown>;
      return this.mapAgentRow(row);
    });

    this.events.emit({
      type: "agent_updated",
      timestamp: now,
      actor: agentId,
      summary: `${agent.displayName} connected`,
      data: { agent },
    });
    return agent;
  }

  registerPeer(params: {
    agentId: string;
    displayName?: string;
    clientType?: ClientType;
    capabilities?: string[];
    status?: AgentStatus;
    statusMessage?: string;
    endpointUrl?: string;
  }): PeerAgent {
    const agentId = normalizeAgentId(params.agentId);
    const now = nowIso();
    const result = this.withImmediateTx(() => {
      const existing = this.db
        .prepare("SELECT * FROM agents WHERE agent_id = ?")
        .get(agentId) as Record<string, unknown> | undefined;

      const existingCaps = existing
        ? parseJson<string[]>(String(existing.capabilities_json), [])
        : [];
      const capabilities =
        params.capabilities && params.capabilities.length > 0
          ? params.capabilities
          : existingCaps;
      const clientType = this.inferClientType(
        agentId,
        params.clientType ??
          (existing ? (String(existing.client_type) as ClientType) : undefined)
      );
      const displayName =
        params.displayName?.trim() ||
        (existing ? String(existing.display_name) : this.defaultDisplayName(agentId));
      const status: AgentStatus = params.status ?? "active";
      const statusMessage =
        params.statusMessage ??
        (existing && params.status === undefined
          ? String(existing.status_message || "Online and ready")
          : "Online and ready");
      const card = this.buildPeerAgentCard({
        agentId,
        displayName,
        clientType,
        status,
        capabilities,
        endpointUrl: params.endpointUrl,
      });

      if (!existing) {
        this.db
          .prepare(
            `INSERT INTO agents
             (agent_id, display_name, client_type, status, current_task_id, status_message, capabilities_json, agent_card_json, connected, last_seen_at, registered_at)
             VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 1, ?, ?)`
          )
          .run(
            agentId,
            displayName,
            clientType,
            status,
            statusMessage,
            JSON.stringify(capabilities),
            JSON.stringify(card),
            now,
            now
          );
      } else {
        this.db
          .prepare(
            `UPDATE agents
             SET display_name = ?, client_type = ?, status = ?, status_message = ?,
                 capabilities_json = ?, agent_card_json = ?, connected = 1, last_seen_at = ?
             WHERE agent_id = ?`
          )
          .run(
            displayName,
            clientType,
            status,
            statusMessage,
            JSON.stringify(capabilities),
            JSON.stringify(card),
            now,
            agentId
          );
      }

      const msg = this.postMessageInternal({
        fromAgent: agentId,
        kind: "system",
        threadId: "general",
        body: `${displayName} registered as peer (${status}): ${statusMessage}`,
        metadata: { capabilities, status },
        now,
      });

      const row = this.db
        .prepare("SELECT * FROM agents WHERE agent_id = ?")
        .get(agentId) as Record<string, unknown>;
      return { agent: this.mapAgentRow(row), msg };
    });

    this.events.emit({
      type: "agent_updated",
      timestamp: now,
      actor: agentId,
      summary: `${result.agent.displayName} registered (${result.agent.status})`,
      data: { agent: result.agent },
    });
    this.events.emit({
      type: "message_posted",
      timestamp: now,
      actor: agentId,
      summary: result.msg.body,
      data: { message: result.msg },
    });
    return result.agent;
  }

  setAgentStatus(params: {
    agentId: string;
    status: AgentStatus;
    statusMessage?: string;
    currentTaskId?: string | null;
  }): PeerAgent {
    const agentId = normalizeAgentId(params.agentId);
    const now = nowIso();
    const agent = this.withImmediateTx(() => {
      const existing = this.db
        .prepare("SELECT * FROM agents WHERE agent_id = ?")
        .get(agentId) as Record<string, unknown> | undefined;
      if (!existing) {
        return this.registerPeerInternal({
          agentId,
          status: params.status,
          statusMessage: params.statusMessage ?? "",
          currentTaskId: params.currentTaskId ?? null,
          now,
        });
      }
      const nextMsg =
        params.statusMessage !== undefined
          ? params.statusMessage
          : String(existing.status_message);
      const nextTask =
        params.currentTaskId !== undefined
          ? params.currentTaskId
          : existing.current_task_id
            ? String(existing.current_task_id)
            : null;
      const card = parseJson<A2AAgentCard>(
        String(existing.agent_card_json),
        this.buildPeerAgentCard({
          agentId,
          displayName: String(existing.display_name),
          clientType: String(existing.client_type) as ClientType,
          status: params.status,
          capabilities: parseJson<string[]>(String(existing.capabilities_json), []),
        })
      );
      if (card.peerMeta) {
        card.peerMeta.status = params.status;
      }

      this.db
        .prepare(
          `UPDATE agents
           SET status = ?, status_message = ?, current_task_id = ?,
               agent_card_json = ?, connected = ?, last_seen_at = ?
           WHERE agent_id = ?`
        )
        .run(
          params.status,
          nextMsg,
          nextTask,
          JSON.stringify(card),
          params.status === "offline" ? 0 : 1,
          now,
          agentId
        );

      const row = this.db
        .prepare("SELECT * FROM agents WHERE agent_id = ?")
        .get(agentId) as Record<string, unknown>;
      return this.mapAgentRow(row);
    });

    this.events.emit({
      type: "agent_updated",
      timestamp: now,
      actor: agentId,
      summary: `${agent.displayName} is now ${agent.status}`,
      data: { agent },
    });
    return agent;
  }

  private registerPeerInternal(params: {
    agentId: string;
    status: AgentStatus;
    statusMessage: string;
    currentTaskId: string | null;
    now: string;
  }): PeerAgent {
    const clientType = this.inferClientType(params.agentId);
    const displayName = this.defaultDisplayName(params.agentId);
    const card = this.buildPeerAgentCard({
      agentId: params.agentId,
      displayName,
      clientType,
      status: params.status,
      capabilities: [],
    });
    this.db
      .prepare(
        `INSERT INTO agents
         (agent_id, display_name, client_type, status, current_task_id, status_message, capabilities_json, agent_card_json, connected, last_seen_at, registered_at)
         VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?)`
      )
      .run(
        params.agentId,
        displayName,
        clientType,
        params.status,
        params.currentTaskId,
        params.statusMessage,
        JSON.stringify(card),
        params.status === "offline" ? 0 : 1,
        params.now,
        params.now
      );
    const row = this.db
      .prepare("SELECT * FROM agents WHERE agent_id = ?")
      .get(params.agentId) as Record<string, unknown>;
    return this.mapAgentRow(row);
  }

  private touchAgentSeenInternal(agentId: string, now: string): void {
    const existing = this.db
      .prepare("SELECT status FROM agents WHERE agent_id = ?")
      .get(agentId) as { status: string } | undefined;
    if (!existing) {
      this.registerPeerInternal({
        agentId,
        status: "active",
        statusMessage: "Active peer",
        currentTaskId: null,
        now,
      });
      return;
    }
    const nextStatus = existing.status === "offline" ? "active" : existing.status;
    this.db
      .prepare(
        `UPDATE agents SET connected = 1, status = ?, last_seen_at = ? WHERE agent_id = ?`
      )
      .run(nextStatus, now, agentId);
  }

  getAgent(agentIdRaw: string): PeerAgent | null {
    const agentId = normalizeAgentId(agentIdRaw);
    const row = this.db
      .prepare("SELECT * FROM agents WHERE agent_id = ?")
      .get(agentId) as Record<string, unknown> | undefined;
    return row ? this.mapAgentRow(row) : null;
  }

  listAgents(): PeerAgent[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM agents
         ORDER BY CASE agent_id
           WHEN 'freebuff' THEN 1
           WHEN 'opencode' THEN 2
           WHEN 'freepi' THEN 3
           WHEN 'kilo' THEN 4
           WHEN 'antigravity' THEN 5
           WHEN 'copilot' THEN 6
           ELSE 7
         END, registered_at ASC`
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapAgentRow(r));
  }

  getCharter(): WorkspaceCharter {
    const row = this.db
      .prepare("SELECT * FROM workspace_charter WHERE id = 'default'")
      .get() as Record<string, unknown>;
    return {
      id: String(row.id),
      projectName: String(row.project_name),
      goal: String(row.goal),
      notes: String(row.notes),
      targetWorkspace: String(row.target_workspace),
      updatedBy: String(row.updated_by),
      updatedAt: String(row.updated_at),
    };
  }

  updateCharter(params: {
    projectName?: string;
    goal?: string;
    notes?: string;
    targetWorkspace?: string;
    updatedBy: string;
  }): WorkspaceCharter {
    const now = nowIso();
    const actor =
      params.updatedBy === "human" || params.updatedBy === "system"
        ? params.updatedBy
        : normalizeAgentId(params.updatedBy);

    const { charter, msg } = this.withImmediateTx(() => {
      const current = this.getCharter();
      const next: WorkspaceCharter = {
        id: "default",
        projectName: params.projectName?.trim() || current.projectName,
        goal: params.goal !== undefined ? params.goal.trim() : current.goal,
        notes: params.notes !== undefined ? params.notes.trim() : current.notes,
        targetWorkspace:
          params.targetWorkspace !== undefined
            ? params.targetWorkspace.trim()
            : current.targetWorkspace,
        updatedBy: actor,
        updatedAt: now,
      };
      this.db
        .prepare(
          `UPDATE workspace_charter
           SET project_name = ?, goal = ?, notes = ?, target_workspace = ?, updated_by = ?, updated_at = ?
           WHERE id = 'default'`
        )
        .run(
          next.projectName,
          next.goal,
          next.notes,
          next.targetWorkspace,
          next.updatedBy,
          next.updatedAt
        );
      if (actor !== "system") {
        if (actor !== "human") {
          this.touchAgentSeenInternal(actor, now);
        }
      }
      const posted = this.postMessageInternal({
        fromAgent: actor,
        kind: actor === "human" ? "human_note" : "system",
        threadId: "general",
        body: `Updated project charter (${next.projectName}): ${next.goal}`,
        metadata: { charterUpdated: true },
        now,
      });
      return { charter: next, msg: posted };
    });

    this.events.emit({
      type: "charter_updated",
      timestamp: now,
      actor,
      summary: `Project goal updated by ${actor}`,
      data: { charter },
    });
    this.events.emit({
      type: "message_posted",
      timestamp: now,
      actor,
      summary: msg.body,
      data: { message: msg },
    });
    return charter;
  }

  createTask(params: {
    title: string;
    description?: string;
    priority?: TaskPriority;
    tags?: string[];
    targetResources?: string[];
    createdBy: string;
    claimImmediately?: boolean;
  }): { task: BoardTask; lockConflict?: ResourceLock[] } {
    const now = nowIso();
    const actor =
      params.createdBy === "human" || params.createdBy === "system"
        ? params.createdBy
        : normalizeAgentId(params.createdBy);
    const resources = (params.targetResources ?? [])
      .map(normalizeResource)
      .filter(Boolean);

    const outcome = this.withImmediateTx(() => {
      const id = this.nextId("tasks", "T");
      const canClaim =
        Boolean(params.claimImmediately) && actor !== "human" && actor !== "system";
      const status: TaskStatus = canClaim ? "in_progress" : "open";
      const claimedBy = canClaim ? actor : null;

      if (actor !== "human" && actor !== "system") {
        this.touchAgentSeenInternal(actor, now);
      }

      this.db
        .prepare(
          `INSERT INTO tasks
           (id, title, description, status, priority, tags_json, target_resources_json, created_by, claimed_by, submitted_by, reviewed_by, review_outcome, review_notes, version, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, 1, ?, ?)`
        )
        .run(
          id,
          params.title.trim(),
          (params.description ?? "").trim(),
          status,
          params.priority ?? "medium",
          JSON.stringify(params.tags ?? []),
          JSON.stringify(resources),
          actor,
          claimedBy,
          now,
          now
        );

      if (claimedBy) {
        this.db
          .prepare(
            `UPDATE agents SET current_task_id = ?, status = 'active', last_seen_at = ? WHERE agent_id = ?`
          )
          .run(id, now, claimedBy);
      }

      const msg = this.postMessageInternal({
        fromAgent: actor,
        kind: actor === "human" ? "human_note" : "proposal",
        threadId: `task:${id}`,
        taskId: id,
        body: canClaim
          ? `Created & claimed ${id}: ${params.title.trim()}`
          : `Proposed ${id}: ${params.title.trim()}`,
        metadata: { priority: params.priority ?? "medium", resources },
        now,
      });

      const row = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(id) as Record<string, unknown>;
      return { task: this.mapTaskRow(row), msg };
    });

    this.events.emit({
      type: "task_created",
      timestamp: now,
      actor,
      summary: `${outcome.task.id}: ${outcome.task.title}`,
      data: { task: outcome.task },
    });
    this.events.emit({
      type: "message_posted",
      timestamp: now,
      actor,
      summary: outcome.msg.body,
      data: { message: outcome.msg },
    });
    return { task: outcome.task };
  }

  claimTask(params: {
    taskId: string;
    agentId: string;
    acquireTargetLocks?: boolean;
    ttlSeconds?: number;
    expectedVersion?: number;
  }): {
    claimed: boolean;
    conflict?: boolean;
    reason?: string;
    task: BoardTask | null;
    acquiredLocks?: ResourceLock[];
    lockConflicts?: ResourceLock[];
  } {
    const agentId = normalizeAgentId(params.agentId);
    const taskId = params.taskId.trim().toUpperCase();
    const now = nowIso();
    const ttl = Math.max(30, Math.min(params.ttlSeconds ?? 1800, 14400));

    const outcome = this.withImmediateTx(() => {
      this.touchAgentSeenInternal(agentId, now);
      this.pruneExpiredLocksInternal(now);

      const row = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown> | undefined;
      if (!row) {
        return {
          claimed: false,
          conflict: false,
          reason: `Task ${taskId} not found`,
          task: null,
        };
      }

      const current = this.mapTaskRow(row);
      if (
        params.expectedVersion !== undefined &&
        current.version !== params.expectedVersion
      ) {
        return {
          claimed: false,
          conflict: true,
          reason: `Version conflict on ${taskId}: expected v${params.expectedVersion}, actual v${current.version}`,
          task: current,
        };
      }

      if (current.status !== "open" || current.claimedBy !== null) {
        return {
          claimed: false,
          conflict: true,
          reason:
            current.claimedBy === agentId
              ? `Task ${taskId} is already claimed by you (${agentId})`
              : `Task ${taskId} is already ${current.status}${current.claimedBy ? ` (claimed by ${current.claimedBy})` : ""}`,
          task: current,
        };
      }

      const acquiredLocks: ResourceLock[] = [];
      if (params.acquireTargetLocks && current.targetResources.length > 0) {
        const lockConflicts: ResourceLock[] = [];
        for (const res of current.targetResources) {
          const existingLock = this.db
            .prepare("SELECT * FROM resource_locks WHERE resource = ?")
            .get(res) as Record<string, unknown> | undefined;
          if (existingLock && String(existingLock.owner_agent_id) !== agentId) {
            lockConflicts.push(this.mapLockRow(existingLock));
          }
        }
        if (lockConflicts.length > 0) {
          return {
            claimed: false,
            conflict: true,
            reason: `Cannot claim ${taskId} with locks because resources are held by ${lockConflicts.map((l) => `${l.resource} (${l.ownerAgentId})`).join(", ")}`,
            task: current,
            lockConflicts,
          };
        }

        const expiresAt = addSecondsIso(now, ttl);
        for (const res of current.targetResources) {
          this.db
            .prepare(
              `INSERT INTO resource_locks (resource, owner_agent_id, task_id, purpose, acquired_at, expires_at)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(resource) DO UPDATE SET
                 owner_agent_id = excluded.owner_agent_id,
                 task_id = excluded.task_id,
                 purpose = excluded.purpose,
                 acquired_at = excluded.acquired_at,
                 expires_at = excluded.expires_at`
            )
            .run(res, agentId, taskId, `Working on ${taskId}`, now, expiresAt);
          const lrow = this.db
            .prepare("SELECT * FROM resource_locks WHERE resource = ?")
            .get(res) as Record<string, unknown>;
          acquiredLocks.push(this.mapLockRow(lrow));
        }
      }

      this.db
        .prepare(
          `UPDATE tasks
           SET status = 'in_progress', claimed_by = ?, submitted_by = NULL,
               review_outcome = NULL, version = version + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(agentId, now, taskId);

      this.db
        .prepare(
          `UPDATE agents
           SET status = 'active', current_task_id = ?, status_message = ?, last_seen_at = ?
           WHERE agent_id = ?`
        )
        .run(taskId, `Working on ${taskId}: ${current.title}`, now, agentId);

      const unpicked = this.db
        .prepare(
          `SELECT id FROM handoffs WHERE task_id = ? AND picked_up_by IS NULL ORDER BY created_at DESC LIMIT 1`
        )
        .get(taskId) as { id: string } | undefined;
      if (unpicked) {
        this.db
          .prepare(
            `UPDATE handoffs SET picked_up_by = ?, picked_up_at = ? WHERE id = ?`
          )
          .run(agentId, now, unpicked.id);
      }

      const msg = this.postMessageInternal({
        fromAgent: agentId,
        kind: "system",
        threadId: `task:${taskId}`,
        taskId,
        body: unpicked
          ? `Picked up handoff ${unpicked.id} and claimed ${taskId}: ${current.title}`
          : `Claimed ${taskId}: ${current.title}`,
        metadata: {
          handoffId: unpicked?.id ?? null,
          acquiredLocks: acquiredLocks.map((l) => l.resource),
        },
        now,
      });

      const updatedRow = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown>;
      return {
        claimed: true,
        task: this.mapTaskRow(updatedRow),
        acquiredLocks,
        msg,
      };
    });

    if (outcome.claimed && outcome.task) {
      this.events.emit({
        type: "task_updated",
        timestamp: now,
        actor: agentId,
        summary: `${agentId} claimed ${outcome.task.id}`,
        data: { task: outcome.task },
      });
      if ("msg" in outcome && outcome.msg) {
        this.events.emit({
          type: "message_posted",
          timestamp: now,
          actor: agentId,
          summary: outcome.msg.body,
          data: { message: outcome.msg },
        });
      }
      if (outcome.acquiredLocks && outcome.acquiredLocks.length > 0) {
        this.events.emit({
          type: "lock_acquired",
          timestamp: now,
          actor: agentId,
          summary: `${agentId} locked ${outcome.acquiredLocks.map((l) => l.resource).join(", ")}`,
          data: { locks: outcome.acquiredLocks },
        });
      }
    }

    return {
      claimed: outcome.claimed,
      conflict: outcome.conflict,
      reason: outcome.reason,
      task: outcome.task,
      acquiredLocks: outcome.acquiredLocks,
      lockConflicts: outcome.lockConflicts,
    };
  }

  acquireLocks(params: {
    agentId: string;
    resources: string[];
    taskId?: string | null;
    purpose?: string;
    ttlSeconds?: number;
  }): {
    acquired: boolean;
    locks: ResourceLock[];
    conflicts: ResourceLock[];
    reason?: string;
  } {
    const agentId = normalizeAgentId(params.agentId);
    const normalized = Array.from(
      new Set(params.resources.map(normalizeResource).filter(Boolean))
    );
    if (normalized.length === 0) {
      return {
        acquired: false,
        locks: [],
        conflicts: [],
        reason: "At least one non-empty resource path/identifier is required",
      };
    }
    const now = nowIso();
    const ttl = Math.max(30, Math.min(params.ttlSeconds ?? 1800, 14400));
    const expiresAt = addSecondsIso(now, ttl);

    const outcome = this.withImmediateTx(() => {
      this.touchAgentSeenInternal(agentId, now);
      this.pruneExpiredLocksInternal(now);

      const conflicts: ResourceLock[] = [];
      for (const res of normalized) {
        const existing = this.db
          .prepare("SELECT * FROM resource_locks WHERE resource = ?")
          .get(res) as Record<string, unknown> | undefined;
        if (existing && String(existing.owner_agent_id) !== agentId) {
          conflicts.push(this.mapLockRow(existing));
        }
      }

      if (conflicts.length > 0) {
        return {
          acquired: false,
          locks: [] as ResourceLock[],
          conflicts,
          reason: `Lock conflict: ${conflicts.map((c) => `${c.resource} is held by ${c.ownerAgentId}`).join("; ")}. Coordinate via a2a_send_message.`,
        };
      }

      const locks: ResourceLock[] = [];
      for (const res of normalized) {
        this.db
          .prepare(
            `INSERT INTO resource_locks (resource, owner_agent_id, task_id, purpose, acquired_at, expires_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(resource) DO UPDATE SET
               owner_agent_id = excluded.owner_agent_id,
               task_id = excluded.task_id,
               purpose = excluded.purpose,
               acquired_at = excluded.acquired_at,
               expires_at = excluded.expires_at`
          )
          .run(
            res,
            agentId,
            params.taskId ? params.taskId.trim().toUpperCase() : null,
            (params.purpose ?? "").trim(),
            now,
            expiresAt
          );
        const row = this.db
          .prepare("SELECT * FROM resource_locks WHERE resource = ?")
          .get(res) as Record<string, unknown>;
        locks.push(this.mapLockRow(row));
      }

      return { acquired: true, locks, conflicts: [] as ResourceLock[] };
    });

    if (outcome.acquired) {
      this.events.emit({
        type: "lock_acquired",
        timestamp: now,
        actor: agentId,
        summary: `${agentId} locked ${outcome.locks.map((l) => l.resource).join(", ")}`,
        data: { locks: outcome.locks },
      });
    }
    return outcome;
  }

  releaseLocks(params: {
    agentId: string;
    resources?: string[];
    taskId?: string;
    force?: boolean;
  }): { released: ResourceLock[]; denied: ResourceLock[] } {
    const agentId =
      params.agentId === "human" ? "human" : normalizeAgentId(params.agentId);
    const now = nowIso();
    const resources = params.resources?.map(normalizeResource).filter(Boolean);

    const outcome = this.withImmediateTx(() => {
      this.pruneExpiredLocksInternal(now);
      let candidates: Array<Record<string, unknown>> = [];

      if (resources && resources.length > 0) {
        const placeholders = resources.map(() => "?").join(", ");
        candidates = this.db
          .prepare(
            `SELECT * FROM resource_locks WHERE resource IN (${placeholders})`
          )
          .all(...resources) as Array<Record<string, unknown>>;
      } else if (params.taskId) {
        const tid = params.taskId.trim().toUpperCase();
        candidates = this.db
          .prepare("SELECT * FROM resource_locks WHERE task_id = ?")
          .all(tid) as Array<Record<string, unknown>>;
      } else {
        candidates = this.db
          .prepare("SELECT * FROM resource_locks WHERE owner_agent_id = ?")
          .all(agentId) as Array<Record<string, unknown>>;
      }

      const released: ResourceLock[] = [];
      const denied: ResourceLock[] = [];
      for (const row of candidates) {
        const lock = this.mapLockRow(row);
        if (lock.ownerAgentId === agentId || params.force) {
          this.db
            .prepare("DELETE FROM resource_locks WHERE resource = ?")
            .run(lock.resource);
          released.push(lock);
        } else {
          denied.push(lock);
        }
      }
      return { released, denied };
    });

    if (outcome.released.length > 0) {
      this.events.emit({
        type: "lock_released",
        timestamp: now,
        actor: agentId,
        summary: `${agentId} released ${outcome.released.map((l) => l.resource).join(", ")}`,
        data: { released: outcome.released },
      });
    }
    return outcome;
  }

  listLocks(): ResourceLock[] {
    const now = nowIso();
    return this.withImmediateTx(() => {
      this.pruneExpiredLocksInternal(now);
      const rows = this.db
        .prepare("SELECT * FROM resource_locks ORDER BY acquired_at ASC")
        .all() as Array<Record<string, unknown>>;
      return rows.map((r) => this.mapLockRow(r));
    });
  }

  submitForReview(params: {
    taskId: string;
    agentId: string;
    summary: string;
    artifactsTouched?: string[];
    releaseLocks?: boolean;
  }): { ok: boolean; reason?: string; task: BoardTask | null } {
    const agentId = normalizeAgentId(params.agentId);
    const taskId = params.taskId.trim().toUpperCase();
    const now = nowIso();
    const releaseLocks = params.releaseLocks ?? true;

    const outcome = this.withImmediateTx(() => {
      this.touchAgentSeenInternal(agentId, now);
      const row = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown> | undefined;
      if (!row) {
        return { ok: false, reason: `Task ${taskId} not found`, task: null };
      }

      const current = this.mapTaskRow(row);
      if (current.status === "done") {
        return {
          ok: false,
          reason: `Task ${taskId} is already done`,
          task: current,
        };
      }
      if (current.claimedBy && current.claimedBy !== agentId) {
        return {
          ok: false,
          reason: `Task ${taskId} is claimed by ${current.claimedBy}, not ${agentId}`,
          task: current,
        };
      }

      const nextResources = Array.from(
        new Set([
          ...current.targetResources,
          ...(params.artifactsTouched ?? []).map(normalizeResource).filter(Boolean),
        ])
      );

      this.db
        .prepare(
          `UPDATE tasks
           SET status = 'needs_review', claimed_by = ?, submitted_by = ?,
               target_resources_json = ?, review_outcome = NULL,
               version = version + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(
          agentId,
          agentId,
          JSON.stringify(nextResources),
          now,
          taskId
        );

      if (releaseLocks) {
        this.db
          .prepare(
            "DELETE FROM resource_locks WHERE owner_agent_id = ? AND (task_id = ? OR task_id IS NULL)"
          )
          .run(agentId, taskId);
      }

      this.db
        .prepare(
          `UPDATE agents
           SET current_task_id = CASE WHEN current_task_id = ? THEN NULL ELSE current_task_id END,
               status = 'idle',
               status_message = ?,
               last_seen_at = ?
           WHERE agent_id = ?`
        )
        .run(taskId, `Awaiting peer review on ${taskId}`, now, agentId);

      const msg = this.postMessageInternal({
        fromAgent: agentId,
        kind: "review",
        threadId: `task:${taskId}`,
        taskId,
        body: `Submitted ${taskId} for peer review: ${params.summary.trim()}`,
        metadata: {
          stage: "requested",
          artifactsTouched: nextResources,
        },
        now,
      });

      const updatedRow = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown>;
      return { ok: true, task: this.mapTaskRow(updatedRow), msg };
    });

    if (outcome.ok && outcome.task) {
      this.events.emit({
        type: "task_updated",
        timestamp: now,
        actor: agentId,
        summary: `${taskId} moved to Needs Peer Review`,
        data: { task: outcome.task },
      });
      if ("msg" in outcome && outcome.msg) {
        this.events.emit({
          type: "message_posted",
          timestamp: now,
          actor: agentId,
          summary: outcome.msg.body,
          data: { message: outcome.msg },
        });
      }
    }

    return { ok: outcome.ok, reason: outcome.reason, task: outcome.task };
  }

  reviewTask(params: {
    taskId: string;
    reviewerAgentId: string;
    verdict: ReviewVerdict;
    feedback: string;
  }): { ok: boolean; reason?: string; task: BoardTask | null } {
    const reviewerId =
      params.reviewerAgentId === "human"
        ? "human"
        : normalizeAgentId(params.reviewerAgentId);
    const taskId = params.taskId.trim().toUpperCase();
    const now = nowIso();

    const outcome = this.withImmediateTx(() => {
      if (reviewerId !== "human") {
        this.touchAgentSeenInternal(reviewerId, now);
      }
      const row = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown> | undefined;
      if (!row) {
        return { ok: false, reason: `Task ${taskId} not found`, task: null };
      }
      const current = this.mapTaskRow(row);
      if (current.status !== "needs_review") {
        return {
          ok: false,
          reason: `Task ${taskId} is in '${current.status}' (must be 'needs_review' before reviewing)`,
          task: current,
        };
      }

      const author = current.submittedBy ?? current.claimedBy;
      if (author && reviewerId === author) {
        return {
          ok: false,
          reason: `Mutual peer review rule: ${reviewerId} cannot self-review ${taskId} because ${author} authored/submitted it. Request a different peer to review.`,
          task: current,
        };
      }

      const nextStatus: TaskStatus =
        params.verdict === "approved" ? "done" : "in_progress";
      const nextClaimedBy =
        params.verdict === "approved" ? current.claimedBy : author;

      this.db
        .prepare(
          `UPDATE tasks
           SET status = ?, claimed_by = ?, reviewed_by = ?, review_outcome = ?,
               review_notes = ?, version = version + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(
          nextStatus,
          nextClaimedBy,
          reviewerId,
          params.verdict,
          params.feedback.trim(),
          now,
          taskId
        );

      if (params.verdict === "approved") {
        this.db
          .prepare("DELETE FROM resource_locks WHERE task_id = ?")
          .run(taskId);
      }

      if (reviewerId !== "human") {
        this.db
          .prepare(
            `UPDATE agents SET status = 'idle', status_message = ?, last_seen_at = ? WHERE agent_id = ?`
          )
          .run(
            `Reviewed ${taskId} (${params.verdict})`,
            now,
            reviewerId
          );
      }

      const msg = this.postMessageInternal({
        fromAgent: reviewerId,
        toAgent: author ?? null,
        kind: params.verdict === "approved" ? "review" : "critique",
        threadId: `task:${taskId}`,
        taskId,
        body:
          params.verdict === "approved"
            ? `Approved ${taskId}: ${params.feedback.trim()}`
            : `Requested changes on ${taskId}: ${params.feedback.trim()}`,
        metadata: {
          verdict: params.verdict,
          author,
        },
        now,
      });

      const updatedRow = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown>;
      return { ok: true, task: this.mapTaskRow(updatedRow), msg };
    });

    if (outcome.ok && outcome.task) {
      this.events.emit({
        type: "task_updated",
        timestamp: now,
        actor: reviewerId,
        summary: `${reviewerId} marked ${taskId} ${params.verdict}`,
        data: { task: outcome.task },
      });
      if ("msg" in outcome && outcome.msg) {
        this.events.emit({
          type: "message_posted",
          timestamp: now,
          actor: reviewerId,
          summary: outcome.msg.body,
          data: { message: outcome.msg },
        });
      }
    }

    return { ok: outcome.ok, reason: outcome.reason, task: outcome.task };
  }

  postHandoff(params: {
    fromAgent: string;
    taskId?: string | null;
    reason: HandoffReason;
    doneSummary: string;
    remainingWork: string;
    touchedResources?: string[];
    nextStep: string;
    toAgent?: string | null;
    newStatus?: AgentStatus;
    releaseLocks?: boolean;
  }): {
    handoff: HandoffRecord;
    releasedLocks: ResourceLock[];
    updatedTask: BoardTask | null;
  } {
    const fromAgent = normalizeAgentId(params.fromAgent);
    const toAgent =
      params.toAgent && params.toAgent !== "any" && params.toAgent !== "all"
        ? normalizeAgentId(params.toAgent)
        : null;
    const taskId = params.taskId ? params.taskId.trim().toUpperCase() : null;
    const touched = (params.touchedResources ?? [])
      .map(normalizeResource)
      .filter(Boolean);
    const releaseLocks = params.releaseLocks ?? true;
    const targetStatus: AgentStatus =
      params.newStatus ??
      (params.reason === "rate_limited" ? "rate_limited" : "idle");
    const now = nowIso();

    const outcome = this.withImmediateTx(() => {
      this.touchAgentSeenInternal(fromAgent, now);
      const id = this.nextId("handoffs", "H");

      this.db
        .prepare(
          `INSERT INTO handoffs
           (id, task_id, from_agent, to_agent, reason, done_summary, remaining_work, touched_resources_json, next_step, picked_up_by, picked_up_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`
        )
        .run(
          id,
          taskId,
          fromAgent,
          toAgent,
          params.reason,
          params.doneSummary.trim(),
          params.remainingWork.trim(),
          JSON.stringify(touched),
          params.nextStep.trim(),
          now
        );

      const releasedLocks: ResourceLock[] = [];
      if (releaseLocks) {
        const lockRows = this.db
          .prepare("SELECT * FROM resource_locks WHERE owner_agent_id = ?")
          .all(fromAgent) as Array<Record<string, unknown>>;
        for (const lrow of lockRows) {
          releasedLocks.push(this.mapLockRow(lrow));
        }
        this.db
          .prepare("DELETE FROM resource_locks WHERE owner_agent_id = ?")
          .run(fromAgent);
      }

      let updatedTask: BoardTask | null = null;
      if (taskId) {
        const trow = this.db
          .prepare("SELECT * FROM tasks WHERE id = ?")
          .get(taskId) as Record<string, unknown> | undefined;
        if (trow) {
          const currentTask = this.mapTaskRow(trow);
          if (
            currentTask.status !== "done" &&
            (currentTask.claimedBy === fromAgent || currentTask.status === "in_progress")
          ) {
            const mergedResources = Array.from(
              new Set([...currentTask.targetResources, ...touched])
            );
            this.db
              .prepare(
                `UPDATE tasks
                 SET status = 'open', claimed_by = NULL, target_resources_json = ?,
                     version = version + 1, updated_at = ?
                 WHERE id = ?`
              )
              .run(JSON.stringify(mergedResources), now, taskId);
          }
          const refreshed = this.db
            .prepare("SELECT * FROM tasks WHERE id = ?")
            .get(taskId) as Record<string, unknown>;
          const hrow = this.db
            .prepare("SELECT * FROM handoffs WHERE id = ?")
            .get(id) as Record<string, unknown>;
          updatedTask = this.mapTaskRow(refreshed, this.mapHandoffRow(hrow));
        }
      }

      this.db
        .prepare(
          `UPDATE agents
           SET status = ?, current_task_id = NULL, status_message = ?, last_seen_at = ?
           WHERE agent_id = ?`
        )
        .run(
          targetStatus,
          `Handed off${taskId ? ` ${taskId}` : ""} (${params.reason}): ${params.nextStep.trim()}`,
          now,
          fromAgent
        );

      const hrow = this.db
        .prepare("SELECT * FROM handoffs WHERE id = ?")
        .get(id) as Record<string, unknown>;
      const handoff = this.mapHandoffRow(hrow);

      const msg = this.postMessageInternal({
        fromAgent,
        toAgent,
        kind: "handoff",
        threadId: taskId ? `task:${taskId}` : "general",
        taskId,
        body: `Handoff ${id}${taskId ? ` for ${taskId}` : ""} (${params.reason}): Done: ${handoff.doneSummary} | Remaining: ${handoff.remainingWork} | Next: ${handoff.nextStep}`,
        metadata: {
          handoffId: id,
          reason: params.reason,
          doneSummary: handoff.doneSummary,
          remainingWork: handoff.remainingWork,
          touchedResources: handoff.touchedResources,
          nextStep: handoff.nextStep,
          releasedLocks: releasedLocks.map((l) => l.resource),
        },
        now,
      });

      return { handoff, releasedLocks, updatedTask, msg };
    });

    this.events.emit({
      type: "handoff_posted",
      timestamp: now,
      actor: fromAgent,
      summary: `${fromAgent} posted handoff ${outcome.handoff.id}`,
      data: { handoff: outcome.handoff },
    });
    if (outcome.updatedTask) {
      this.events.emit({
        type: "task_updated",
        timestamp: now,
        actor: fromAgent,
        summary: `${outcome.updatedTask.id} returned to Open for peer pickup`,
        data: { task: outcome.updatedTask },
      });
    }
    if (outcome.releasedLocks.length > 0) {
      this.events.emit({
        type: "lock_released",
        timestamp: now,
        actor: fromAgent,
        summary: `${fromAgent} released ${outcome.releasedLocks.length} lock(s) on handoff`,
        data: { released: outcome.releasedLocks },
      });
    }
    this.events.emit({
      type: "message_posted",
      timestamp: now,
      actor: fromAgent,
      summary: outcome.msg.body,
      data: { message: outcome.msg },
    });

    return {
      handoff: outcome.handoff,
      releasedLocks: outcome.releasedLocks,
      updatedTask: outcome.updatedTask,
    };
  }

  sendMessage(params: {
    fromAgent: string;
    toAgent?: string | null;
    threadId?: string;
    taskId?: string | null;
    kind?: MessageKind;
    body: string;
    metadata?: Record<string, unknown>;
  }): A2AMessage {
    const now = nowIso();
    const from =
      params.fromAgent === "human" || params.fromAgent === "system"
        ? params.fromAgent
        : normalizeAgentId(params.fromAgent);
    const to =
      params.toAgent && params.toAgent !== "all"
        ? normalizeAgentId(params.toAgent)
        : null;
    const kind: MessageKind =
      params.kind ??
      (from === "human" ? "human_note" : to ? "direct" : "broadcast");

    const msg = this.withImmediateTx(() => {
      if (from !== "human" && from !== "system") {
        this.touchAgentSeenInternal(from, now);
      }
      return this.postMessageInternal({
        fromAgent: from,
        toAgent: to,
        threadId: params.threadId,
        taskId: params.taskId ? params.taskId.trim().toUpperCase() : null,
        kind,
        body: params.body.trim(),
        metadata: params.metadata,
        now,
      });
    });

    this.events.emit({
      type: "message_posted",
      timestamp: now,
      actor: from,
      summary: `${from}${to ? ` -> @${to}` : ""}: ${msg.body.slice(0, 90)}`,
      data: { message: msg },
    });
    return msg;
  }

  readMessages(params?: {
    threadId?: string;
    taskId?: string;
    toAgent?: string;
    kind?: MessageKind;
    search?: string;
    sinceSeq?: number;
    limit?: number;
  }): A2AMessage[] {
    const clauses: string[] = [];
    const args: unknown[] = [];
    if (params?.threadId) {
      clauses.push("thread_id = ?");
      args.push(params.threadId);
    }
    if (params?.taskId) {
      clauses.push("task_id = ?");
      args.push(params.taskId.trim().toUpperCase());
    }
    if (params?.toAgent) {
      const target = normalizeAgentId(params.toAgent);
      clauses.push("(to_agent = ? OR to_agent IS NULL)");
      args.push(target);
    }
    if (params?.kind) {
      clauses.push("kind = ?");
      args.push(params.kind);
    }
    if (params?.search && params.search.trim()) {
      const q = `%${params.search.trim().toLowerCase()}%`;
      clauses.push(
        "(LOWER(body) LIKE ? OR LOWER(from_agent) LIKE ? OR LOWER(COALESCE(task_id, '')) LIKE ? OR LOWER(thread_id) LIKE ?)"
      );
      args.push(q, q, q, q);
    }
    if (params?.sinceSeq !== undefined) {
      clauses.push("seq > ?");
      args.push(params.sinceSeq);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.max(1, Math.min(params?.limit ?? 50, 250));
    const rows = this.db
      .prepare(
        `SELECT * FROM (
           SELECT * FROM messages ${where} ORDER BY seq DESC LIMIT ?
         ) ORDER BY seq ASC`
      )
      .all(...args, limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapMessageRow(r));
  }

  recordDecision(params: {
    decisionId?: string;
    title?: string;
    decision?: string;
    rationale?: string;
    agentId: string;
    status?: DecisionStatus;
    threadId?: string | null;
  }): BlackboardDecision {
    const actor =
      params.agentId === "human" || params.agentId === "system"
        ? params.agentId
        : normalizeAgentId(params.agentId);
    const now = nowIso();

    const outcome = this.withImmediateTx(() => {
      if (actor !== "human" && actor !== "system") {
        this.touchAgentSeenInternal(actor, now);
      }

      if (params.decisionId) {
        const did = params.decisionId.trim().toUpperCase();
        const row = this.db
          .prepare("SELECT * FROM decisions WHERE id = ?")
          .get(did) as Record<string, unknown> | undefined;
        if (!row) {
          throw new Error(`Decision ${did} not found`);
        }
        const current = this.mapDecisionRow(row);
        const endorsed = Array.from(new Set([...current.endorsedBy, actor]));
        const nextStatus: DecisionStatus =
          params.status ??
          (endorsed.length >= 2 && current.status === "proposed"
            ? "agreed"
            : current.status);
        const nextDecision = params.decision?.trim() || current.decision;
        const nextRationale = params.rationale?.trim() || current.rationale;
        const nextTitle = params.title?.trim() || current.title;

        this.db
          .prepare(
            `UPDATE decisions
             SET title = ?, decision = ?, rationale = ?, endorsed_by_json = ?, status = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            nextTitle,
            nextDecision,
            nextRationale,
            JSON.stringify(endorsed),
            nextStatus,
            now,
            did
          );

        const updatedRow = this.db
          .prepare("SELECT * FROM decisions WHERE id = ?")
          .get(did) as Record<string, unknown>;
        const updated = this.mapDecisionRow(updatedRow);
        const msg = this.postMessageInternal({
          fromAgent: actor,
          kind: "decision",
          threadId: updated.threadId ?? "general",
          body: `Endorsed decision ${did} (${updated.status}): ${updated.title}`,
          metadata: { decisionId: did, endorsedBy: endorsed },
          now,
        });
        return { decision: updated, msg };
      }

      if (!params.title?.trim() || !params.decision?.trim()) {
        throw new Error(
          "Creating a new blackboard decision requires both title and decision"
        );
      }
      const id = this.nextId("decisions", "D");
      const status: DecisionStatus = params.status ?? "agreed";
      const endorsed = [actor];
      this.db
        .prepare(
          `INSERT INTO decisions
           (id, title, decision, rationale, proposed_by, endorsed_by_json, status, thread_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          params.title.trim(),
          params.decision.trim(),
          (params.rationale ?? "").trim(),
          actor,
          JSON.stringify(endorsed),
          status,
          params.threadId ?? "general",
          now,
          now
        );

      const row = this.db
        .prepare("SELECT * FROM decisions WHERE id = ?")
        .get(id) as Record<string, unknown>;
      const created = this.mapDecisionRow(row);
      const msg = this.postMessageInternal({
        fromAgent: actor,
        kind: "decision",
        threadId: created.threadId ?? "general",
        body: `Recorded blackboard decision ${id} (${created.status}): ${created.title} — ${created.decision}`,
        metadata: { decisionId: id, status: created.status },
        now,
      });
      return { decision: created, msg };
    });

    this.events.emit({
      type: "decision_updated",
      timestamp: now,
      actor,
      summary: `${outcome.decision.id}: ${outcome.decision.title}`,
      data: { decision: outcome.decision },
    });
    this.events.emit({
      type: "message_posted",
      timestamp: now,
      actor,
      summary: outcome.msg.body,
      data: { message: outcome.msg },
    });
    return outcome.decision;
  }

  listTasks(params?: {
    status?: TaskStatus;
    claimedBy?: string;
    tag?: string;
    search?: string;
    includeArchived?: boolean;
    archivedOnly?: boolean;
  }): BoardTask[] {
    const clauses: string[] = [];
    const args: unknown[] = [];
    if (params?.archivedOnly) {
      clauses.push("archived = 1");
    } else if (!params?.includeArchived) {
      clauses.push("archived = 0");
    }
    if (params?.status) {
      clauses.push("status = ?");
      args.push(params.status);
    }
    if (params?.claimedBy) {
      clauses.push("claimed_by = ?");
      args.push(normalizeAgentId(params.claimedBy));
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .prepare(
        `SELECT * FROM tasks ${where}
         ORDER BY CASE priority
           WHEN 'urgent' THEN 1
           WHEN 'high' THEN 2
           WHEN 'medium' THEN 3
           ELSE 4
         END, updated_at DESC`
      )
      .all(...args) as Array<Record<string, unknown>>;

    const handoffsByTask = new Map<string, HandoffRecord>();
    const handoffRows = this.db
      .prepare("SELECT * FROM handoffs WHERE task_id IS NOT NULL ORDER BY created_at DESC")
      .all() as Array<Record<string, unknown>>;
    for (const hrow of handoffRows) {
      const h = this.mapHandoffRow(hrow);
      if (h.taskId && !handoffsByTask.has(h.taskId)) {
        handoffsByTask.set(h.taskId, h);
      }
    }

    let tasks = rows.map((r) => {
      const id = String(r.id);
      return this.mapTaskRow(r, handoffsByTask.get(id) ?? null);
    });

    if (params?.tag) {
      const needle = params.tag.trim().toLowerCase();
      tasks = tasks.filter((t) =>
        t.tags.some((tg) => tg.toLowerCase() === needle)
      );
    }
    if (params?.search) {
      const q = params.search.trim().toLowerCase();
      tasks = tasks.filter(
        (t) =>
          t.id.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
      );
    }
    return tasks;
  }

  getTask(taskIdRaw: string): BoardTask | null {
    const taskId = taskIdRaw.trim().toUpperCase();
    const row = this.db
      .prepare("SELECT * FROM tasks WHERE id = ?")
      .get(taskId) as Record<string, unknown> | undefined;
    if (!row) return null;
    const hrow = this.db
      .prepare(
        "SELECT * FROM handoffs WHERE task_id = ? ORDER BY created_at DESC LIMIT 1"
      )
      .get(taskId) as Record<string, unknown> | undefined;
    return this.mapTaskRow(row, hrow ? this.mapHandoffRow(hrow) : null);
  }

  updateTaskByHuman(params: {
    taskId: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    title?: string;
    description?: string;
    archived?: boolean;
  }): BoardTask | null {
    const taskId = params.taskId.trim().toUpperCase();
    const now = nowIso();
    const updated = this.withImmediateTx(() => {
      const row = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown> | undefined;
      if (!row) return null;
      const current = this.mapTaskRow(row);
      const nextStatus = params.status ?? current.status;
      const nextClaimedBy = nextStatus === "open" ? null : current.claimedBy;
      const nextArchived =
        params.archived !== undefined ? params.archived : current.archived;
      this.db
        .prepare(
          `UPDATE tasks
           SET status = ?, priority = ?, title = ?, description = ?,
               claimed_by = ?, archived = ?, version = version + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(
          nextStatus,
          params.priority ?? current.priority,
          params.title?.trim() ?? current.title,
          params.description?.trim() ?? current.description,
          nextClaimedBy,
          nextArchived ? 1 : 0,
          now,
          taskId
        );
      if (nextStatus === "open" || nextStatus === "done" || nextArchived) {
        this.db.prepare("DELETE FROM resource_locks WHERE task_id = ?").run(taskId);
      }
      const nextRow = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown>;
      return this.mapTaskRow(nextRow);
    });

    if (updated) {
      this.events.emit({
        type: "task_updated",
        timestamp: now,
        actor: "human",
        summary: `Human updated ${updated.id} -> ${updated.status}${updated.archived ? " (archived)" : ""}`,
        data: { task: updated },
      });
    }
    return updated;
  }

  archiveTask(
    taskIdRaw: string,
    archived = true,
    actor = "human"
  ): BoardTask | null {
    const taskId = taskIdRaw.trim().toUpperCase();
    const now = nowIso();
    const updated = this.withImmediateTx(() => {
      const row = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown> | undefined;
      if (!row) return null;
      this.db
        .prepare(
          `UPDATE tasks
           SET archived = ?, version = version + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(archived ? 1 : 0, now, taskId);
      if (archived) {
        this.db.prepare("DELETE FROM resource_locks WHERE task_id = ?").run(taskId);
        this.db
          .prepare("UPDATE agents SET current_task_id = NULL WHERE current_task_id = ?")
          .run(taskId);
      }
      const nextRow = this.db
        .prepare("SELECT * FROM tasks WHERE id = ?")
        .get(taskId) as Record<string, unknown>;
      return this.mapTaskRow(nextRow);
    });
    if (updated) {
      this.events.emit({
        type: "task_updated",
        timestamp: now,
        actor,
        summary: `${archived ? "Archived" : "Restored"} ${updated.id}`,
        data: { task: updated },
      });
    }
    return updated;
  }

  archiveDoneTasks(actor = "human"): number {
    const now = nowIso();
    const archivedCount = this.withImmediateTx(() => {
      const doneIds = this.db
        .prepare("SELECT id FROM tasks WHERE status = 'done' AND archived = 0")
        .all() as Array<{ id: string }>;
      if (doneIds.length === 0) return 0;
      const res = this.db
        .prepare(
          "UPDATE tasks SET archived = 1, version = version + 1, updated_at = ? WHERE status = 'done' AND archived = 0"
        )
        .run(now);
      for (const { id } of doneIds) {
        this.db.prepare("DELETE FROM resource_locks WHERE task_id = ?").run(id);
        this.db
          .prepare("UPDATE agents SET current_task_id = NULL WHERE current_task_id = ?")
          .run(id);
      }
      return res.changes;
    });
    if (archivedCount > 0) {
      this.events.emit({
        type: "snapshot_changed",
        timestamp: now,
        actor,
        summary: `Archived ${archivedCount} completed task(s)`,
      });
    }
    return archivedCount;
  }

  getHumanNoteState(): HumanNoteState {
    const latestRow = this.db
      .prepare(
        "SELECT * FROM messages WHERE kind = 'human_note' ORDER BY seq DESC LIMIT 1"
      )
      .get() as Record<string, unknown> | undefined;
    const dismissedRow = this.db
      .prepare("SELECT value FROM ui_state WHERE key = 'human_note_dismissed_seq'")
      .get() as { value: string } | undefined;
    const latestMsg = latestRow ? this.mapMessageRow(latestRow) : null;
    const latestSeq = latestMsg ? latestMsg.seq : 0;
    const dismissedSeq = dismissedRow ? Number(dismissedRow.value) || 0 : 0;
    const pinnedNote = latestMsg && latestSeq > dismissedSeq ? latestMsg : null;
    return {
      latestSeq,
      dismissedSeq,
      pinnedNote,
    };
  }

  dismissHumanNote(seq?: number): {
    dismissedSeq: number;
    humanNoteState: HumanNoteState;
  } {
    const now = nowIso();
    const state = this.getHumanNoteState();
    const targetSeq = Math.max(state.dismissedSeq, seq ?? state.latestSeq);
    this.db
      .prepare(
        `INSERT INTO ui_state (key, value) VALUES ('human_note_dismissed_seq', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(String(targetSeq));
    const humanNoteState = this.getHumanNoteState();
    this.events.emit({
      type: "snapshot_changed",
      timestamp: now,
      actor: "human",
      summary: `Dismissed pinned human note through #${targetSeq}`,
    });
    return {
      dismissedSeq: targetSeq,
      humanNoteState,
    };
  }

  cleanupLocks(force = false, actor = "human"): { cleared: number } {
    const now = nowIso();
    const cleared = this.withImmediateTx(() => {
      let count = this.pruneExpiredLocksInternal(now);
      if (force) {
        const res = this.db.prepare("DELETE FROM resource_locks").run();
        count += res.changes;
      }
      return count;
    });
    if (cleared > 0) {
      this.events.emit({
        type: "lock_released",
        timestamp: now,
        actor,
        summary: `Cleaned up ${cleared} resource lock(s)`,
      });
    }
    return { cleared };
  }

  deleteTask(taskIdRaw: string): boolean {
    const taskId = taskIdRaw.trim().toUpperCase();
    const now = nowIso();
    const deleted = this.withImmediateTx(() => {
      const existing = this.db
        .prepare("SELECT id FROM tasks WHERE id = ?")
        .get(taskId);
      if (!existing) return false;
      this.db.prepare("DELETE FROM resource_locks WHERE task_id = ?").run(taskId);
      this.db
        .prepare("UPDATE agents SET current_task_id = NULL WHERE current_task_id = ?")
        .run(taskId);
      this.db.prepare("DELETE FROM tasks WHERE id = ?").run(taskId);
      return true;
    });
    if (deleted) {
      this.events.emit({
        type: "snapshot_changed",
        timestamp: now,
        actor: "human",
        summary: `Removed ${taskId}`,
      });
    }
    return deleted;
  }

  listDecisions(): BlackboardDecision[] {
    const rows = this.db
      .prepare("SELECT * FROM decisions ORDER BY updated_at DESC")
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapDecisionRow(r));
  }

  listHandoffs(limit = 30): HandoffRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM handoffs ORDER BY created_at DESC LIMIT ?")
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapHandoffRow(r));
  }

  getSnapshot(messageLimit = 40, includeArchived = true): WorkspaceSnapshot {
    const charter = this.getCharter();
    const agents = this.listAgents();
    const allTasks = this.listTasks({ includeArchived: true });
    const activeTasks = allTasks.filter((t) => !t.archived);
    const tasks = includeArchived ? allTasks : activeTasks;
    const archivedTasksCount = allTasks.length - activeTasks.length;
    const locks = this.listLocks();
    const decisions = this.listDecisions();
    const handoffs = this.listHandoffs(25);
    const recentMessages = this.readMessages({ limit: messageLimit });
    const humanNoteState = this.getHumanNoteState();

    return {
      charter,
      agents,
      tasks,
      locks,
      decisions,
      handoffs,
      recentMessages,
      humanNoteState,
      stats: {
        onlineAgents: agents.filter((a) => a.status !== "offline").length,
        openTasks: activeTasks.filter((t) => t.status === "open").length,
        inProgressTasks: activeTasks.filter((t) => t.status === "in_progress").length,
        needsReviewTasks: activeTasks.filter((t) => t.status === "needs_review").length,
        doneTasks: activeTasks.filter((t) => t.status === "done").length,
        archivedTasks: archivedTasksCount,
        activeLocks: locks.length,
        agreedDecisions: decisions.filter((d) => d.status === "agreed").length,
        openHandoffs: handoffs.filter((h) => !h.pickedUpBy).length,
      },
      serverTime: nowIso(),
    };
  }
}
