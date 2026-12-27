export type AgentId = "freebuff" | "opencode" | "freepi" | "kilo";
export type RoutingMode = "auto" | "solo" | "team";
export type SettingsTab =
  | "general"
  | "agents"
  | "skills"
  | "mcp"
  | "swarm"
  | "terminals"
  | "updates"
  | "about";
export type AppView = "chat" | "settings";

export interface StrokeSettings {
  workspaceDir: string;
  a2aPort: number;
  autoStartA2a: boolean;
  autoSyncSkills: boolean;
  autoSyncA2aMcp: boolean;
  autoCheckUpdates: boolean;
  autoDownloadUpdates: boolean;
  routingMode: RoutingMode;
  theme: "dark" | "light";
  setupCompleted: boolean;
}

export interface CliStatus {
  id: AgentId;
  name: string;
  npmPackage: string;
  role: string;
  description: string;
  installed: boolean;
  authenticated: boolean;
  binaryPath: string | null;
  version: string | null;
  configPath: string;
  skillsPath: string;
  docsUrl: string;
  loginCommand: string[];
  hasNpxFallback: boolean;
  minNodeVersion: string | null;
  nodeCompatible: boolean;
}

export interface RuntimeEnvironment {
  os: string;
  arch: string;
  nodeInstalled: boolean;
  nodeVersion: string | null;
  nodePath: string | null;
  nodeMeetsFreepi: boolean;
  nodeIsLatestLts: boolean;
  npmInstalled: boolean;
  npmVersion: string | null;
  npmPath: string | null;
  npxPath: string | null;
  gitInstalled: boolean;
  brewInstalled: boolean;
  wingetInstalled: boolean;
  clis: CliStatus[];
}

export interface PtySessionInfo {
  id: string;
  agentId: string;
  title: string;
  cwd: string;
  running: boolean;
  exitCode: number | null;
  command: string;
}

export interface PtyOutputEvent {
  id: string;
  agentId: string;
  data: string;
}

export interface PtyExitEvent {
  id: string;
  agentId: string;
  exitCode: number | null;
}

export interface InstallLogEvent {
  target: string;
  line: string;
  done: boolean;
  ok: boolean | null;
}

export interface A2AStatus {
  running: boolean;
  baseUrl: string;
  installDir: string;
  installed: boolean;
  lastError: string | null;
  logPath: string;
}

export interface PeerAgent {
  agentId: string;
  displayName: string;
  clientType: string;
  status: "active" | "reviewing" | "idle" | "rate_limited" | "offline";
  currentTaskId: string | null;
  statusMessage: string;
  capabilities: string[];
  connected: boolean;
  lastSeenAt: string;
}

export interface BoardTask {
  id: string;
  title: string;
  description: string;
  status: "open" | "in_progress" | "needs_review" | "done";
  priority: "low" | "medium" | "high" | "urgent";
  tags: string[];
  targetResources: string[];
  createdBy: string;
  claimedBy: string | null;
  submittedBy: string | null;
  reviewedBy: string | null;
  reviewOutcome: "approved" | "changes_requested" | null;
  reviewNotes: string | null;
  updatedAt: string;
}

export interface ResourceLock {
  resource: string;
  ownerAgentId: string;
  taskId: string | null;
  purpose: string;
  expiresAt: string;
}

export interface BlackboardDecision {
  id: string;
  title: string;
  decision: string;
  rationale: string;
  proposedBy: string;
  endorsedBy: string[];
  status: "proposed" | "agreed" | "superseded";
}

export interface HandoffRecord {
  id: string;
  taskId: string | null;
  fromAgent: string;
  toAgent: string | null;
  reason: string;
  doneSummary: string;
  remainingWork: string;
  nextStep: string;
  pickedUpBy: string | null;
  createdAt: string;
}

export interface A2AMessage {
  id: string;
  seq: number;
  fromAgent: string;
  toAgent: string | null;
  kind: string;
  taskId: string | null;
  body: string;
  createdAt: string;
}

export interface A2ASnapshot {
  charter: {
    projectName: string;
    goal: string;
    notes: string;
    targetWorkspace: string;
    updatedBy: string;
    updatedAt: string;
  };
  agents: PeerAgent[];
  tasks: BoardTask[];
  locks: ResourceLock[];
  decisions: BlackboardDecision[];
  handoffs: HandoffRecord[];
  recentMessages: A2AMessage[];
  stats: {
    onlineAgents: number;
    openTasks: number;
    inProgressTasks: number;
    needsReviewTasks: number;
    doneTasks: number;
    activeLocks: number;
    agreedDecisions: number;
    openHandoffs: number;
  };
}

export interface UnifiedMcpServer {
  id: string;
  transport: "http" | "stdio";
  url: string | null;
  command: string | null;
  args: string[];
  env: Record<string, string>;
  headers: Record<string, string>;
  enabled: boolean;
  syncedClients: string[];
  isManagedA2a: boolean;
}

export interface ClientSyncResult {
  clientId: string;
  clientName: string;
  configPath: string;
  ok: boolean;
  message: string;
}

export interface McpSyncSummary {
  serverId: string;
  results: ClientSyncResult[];
}

export interface SkillSummary {
  id: string;
  name: string;
  description: string;
  category: string;
  hasScripts: boolean;
  hasRefs: boolean;
  sizeBytes: number;
  source: "bundled" | "local" | "custom";
  path: string;
}

export interface SkillSyncReport {
  totalSkills: number;
  targets: {
    clientName: string;
    path: string;
    syncedCount: number;
    ok: boolean;
    message: string;
  }[];
}

export interface WorkspaceProject {
  id: string;
  name: string;
  path: string;
  createdAt: string;
}

export interface SavedAttachment {
  id: string;
  kind: "file" | "folder" | "image" | "screen";
  name: string;
  path: string;
  previewDataUrl?: string | null;
}

export interface SavedChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  rawActivity?: string | null;
  agentId?: string | null;
  activeAgents?: string[] | null;
  escalated?: boolean | null;
  authRequired?: boolean | null;
  timestamp: string;
  skillsMentioned?: string[] | null;
  attachments?: SavedAttachment[] | null;
}

export interface SavedConversation {
  id: string;
  projectId: string | null;
  title: string;
  messages: SavedChatMessage[];
  updatedAt: string;
  createdAt: string;
}

export interface WorkspaceData {
  projects: WorkspaceProject[];
  conversations: SavedConversation[];
  activeProjectId: string | null;
  activeConversationId: string | null;
}

export interface ChatRouteResult {
  messageId: string;
  mode: "simple" | "team";
  escalated: boolean;
  primaryAgent: string;
  activeAgents: string[];
  a2aActive: boolean;
}

export interface ChatStreamEvent {
  messageId: string;
  agentId: string;
  activeAgents: string[];
  a2aActive: boolean;
  text: string;
  rawActivity: string;
  mode: "simple" | "team";
  escalated: boolean;
  authRequired: boolean;
  cancelled: boolean;
  done: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  rawActivity?: string;
  agentId?: string;
  activeAgents?: string[];
  escalated?: boolean;
  authRequired?: boolean;
  cancelled?: boolean;
  pending?: boolean;
  timestamp: string;
  skillsMentioned?: string[];
  attachments?: SavedAttachment[];
}

export type UpdatePhase =
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "ready"
  | "error";

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  assetName: string | null;
  assetUrl: string | null;
  assetSizeBytes: number | null;
  notes: string;
}

export interface UpdateProgressEvent {
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  done: boolean;
  path: string | null;
}

export interface ApiKeysStatus {
  hasFalKey: boolean;
  falKeyMasked: string | null;
  hasElevenlabsKey: boolean;
  elevenlabsKeyMasked: string | null;
  storagePath: string;
}
