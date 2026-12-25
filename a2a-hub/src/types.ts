import { z } from "zod";

export const AgentStatusSchema = z.enum([
  "active",
  "reviewing",
  "idle",
  "rate_limited",
  "offline",
]);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;

export const ClientTypeSchema = z.enum([
  "antigravity",
  "freebuff",
  "copilot",
  "opencode",
  "freepi",
  "kilo",
  "deepai-code",
  "custom",
]);
export type ClientType = z.infer<typeof ClientTypeSchema>;

export const TaskStatusSchema = z.enum([
  "open",
  "in_progress",
  "needs_review",
  "done",
]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const TaskPrioritySchema = z.enum(["low", "medium", "high", "urgent"]);
export type TaskPriority = z.infer<typeof TaskPrioritySchema>;

export const MessageKindSchema = z.enum([
  "broadcast",
  "direct",
  "critique",
  "proposal",
  "decision",
  "review",
  "handoff",
  "human_note",
  "system",
]);
export type MessageKind = z.infer<typeof MessageKindSchema>;

export const HandoffReasonSchema = z.enum([
  "rate_limited",
  "context_limit",
  "blocked",
  "session_pause",
  "other",
]);
export type HandoffReason = z.infer<typeof HandoffReasonSchema>;

export const DecisionStatusSchema = z.enum(["proposed", "agreed", "superseded"]);
export type DecisionStatus = z.infer<typeof DecisionStatusSchema>;

export const ReviewVerdictSchema = z.enum(["approved", "changes_requested"]);
export type ReviewVerdict = z.infer<typeof ReviewVerdictSchema>;

export interface A2ASkill {
  id: string;
  name: string;
  description: string;
  tags: string[];
  inputModes?: string[];
  outputModes?: string[];
}

export interface A2AAgentCard {
  name: string;
  description: string;
  version: string;
  provider?: {
    organization: string;
    url?: string;
  };
  supportedInterfaces: Array<{
    url: string;
    protocolBinding: "JSONRPC" | "HTTP+JSON" | "MCP";
    protocolVersion: string;
  }>;
  capabilities: {
    streaming: boolean;
    pushNotifications: boolean;
    extendedAgentCard: boolean;
  };
  defaultInputModes: string[];
  defaultOutputModes: string[];
  skills: A2ASkill[];
  peerMeta?: {
    agentId: string;
    clientType: ClientType;
    status: AgentStatus;
    equalPeer: true;
  };
}

export interface WorkspaceCharter {
  id: string;
  projectName: string;
  goal: string;
  notes: string;
  targetWorkspace: string;
  updatedBy: string;
  updatedAt: string;
}

export interface PeerAgent {
  agentId: string;
  displayName: string;
  clientType: ClientType;
  status: AgentStatus;
  currentTaskId: string | null;
  statusMessage: string;
  capabilities: string[];
  agentCard: A2AAgentCard;
  connected: boolean;
  lastSeenAt: string;
  registeredAt: string;
}

export interface ResourceLock {
  resource: string;
  ownerAgentId: string;
  taskId: string | null;
  purpose: string;
  acquiredAt: string;
  expiresAt: string;
}

export interface HandoffRecord {
  id: string;
  taskId: string | null;
  fromAgent: string;
  toAgent: string | null;
  reason: HandoffReason;
  doneSummary: string;
  remainingWork: string;
  touchedResources: string[];
  nextStep: string;
  pickedUpBy: string | null;
  pickedUpAt: string | null;
  createdAt: string;
}

export interface BoardTask {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  tags: string[];
  targetResources: string[];
  createdBy: string;
  claimedBy: string | null;
  submittedBy: string | null;
  reviewedBy: string | null;
  reviewOutcome: ReviewVerdict | null;
  reviewNotes: string | null;
  archived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  latestHandoff?: HandoffRecord | null;
}

export interface HumanNoteState {
  latestSeq: number;
  dismissedSeq: number;
  pinnedNote: A2AMessage | null;
}

export interface A2AMessage {
  id: string;
  seq: number;
  threadId: string;
  fromAgent: string;
  toAgent: string | null;
  kind: MessageKind;
  taskId: string | null;
  body: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface BlackboardDecision {
  id: string;
  title: string;
  decision: string;
  rationale: string;
  proposedBy: string;
  endorsedBy: string[];
  status: DecisionStatus;
  threadId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSnapshot {
  charter: WorkspaceCharter;
  agents: PeerAgent[];
  tasks: BoardTask[];
  locks: ResourceLock[];
  decisions: BlackboardDecision[];
  handoffs: HandoffRecord[];
  recentMessages: A2AMessage[];
  humanNoteState: HumanNoteState;
  stats: {
    onlineAgents: number;
    openTasks: number;
    inProgressTasks: number;
    needsReviewTasks: number;
    doneTasks: number;
    archivedTasks: number;
    activeLocks: number;
    agreedDecisions: number;
    openHandoffs: number;
  };
  serverTime: string;
}

export interface HubEvent {
  type:
    | "snapshot_changed"
    | "agent_updated"
    | "task_created"
    | "task_updated"
    | "lock_acquired"
    | "lock_released"
    | "message_posted"
    | "decision_updated"
    | "handoff_posted"
    | "charter_updated";
  timestamp: string;
  actor: string;
  summary: string;
  data?: Record<string, unknown>;
}
