import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  A2ASnapshot,
  A2AStatus,
  ApiKeysStatus,
  ChatRouteResult,
  ChatStreamEvent,
  CliStatus,
  InstallLogEvent,
  McpSyncSummary,
  PtyExitEvent,
  PtyOutputEvent,
  PtySessionInfo,
  RuntimeEnvironment,
  SavedAttachment,
  SkillSummary,
  SkillSyncReport,
  StrokeSettings,
  UnifiedMcpServer,
  UpdateInfo,
  UpdateProgressEvent,
  WorkspaceData,
} from "../types/stroke";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function assertTauri(): void {
  if (!isTauriRuntime()) {
    throw new Error("Stroke runs inside the native desktop app (.dmg, .exe, or Linux package).");
  }
}

export const strokeApi = {
  getSettings: () => {
    assertTauri();
    return invoke<StrokeSettings>("get_settings");
  },
  saveSettings: (settings: StrokeSettings) => {
    assertTauri();
    return invoke<StrokeSettings>("save_settings", { settings });
  },
  checkEnvironment: () => {
    assertTauri();
    return invoke<RuntimeEnvironment>("check_environment");
  },
  upgradeNode: () => {
    assertTauri();
    return invoke<RuntimeEnvironment>("upgrade_node");
  },
  startFreshOauth: (cliId: string) => {
    assertTauri();
    return invoke<PtySessionInfo>("start_fresh_oauth", { cliId });
  },
  markCliOauthDone: (cliId: string) => {
    assertTauri();
    return invoke<RuntimeEnvironment>("mark_cli_oauth_done", { cliId });
  },
  installCliTool: (cliId: string) => {
    assertTauri();
    return invoke<CliStatus>("install_cli_tool", { cliId });
  },
  bootstrapStroke: () => {
    assertTauri();
    return invoke<{
      skills: SkillSyncReport | null;
      mcp: McpSyncSummary | null;
      a2a: A2AStatus | null;
      settings: StrokeSettings;
    }>("bootstrap_stroke");
  },
  applyA2aPort: (newPort: number) => {
    assertTauri();
    return invoke<{
      settings: StrokeSettings;
      a2a: A2AStatus;
    }>("apply_a2a_port", { newPort });
  },
  ptyList: () => {
    assertTauri();
    return invoke<PtySessionInfo[]>("pty_list");
  },
  ptySpawnAgent: (agentId: string, cwd?: string, extraArgs?: string[], title?: string) => {
    assertTauri();
    return invoke<PtySessionInfo>("pty_spawn_agent", { agentId, cwd, extraArgs, title });
  },
  ptySpawnShell: (cwd?: string, title?: string) => {
    assertTauri();
    return invoke<PtySessionInfo>("pty_spawn_shell", { cwd, title });
  },
  ptyWrite: (id: string, data: string) => {
    assertTauri();
    return invoke<void>("pty_write", { id, data });
  },
  ptyResize: (id: string, cols: number, rows: number) => {
    assertTauri();
    return invoke<void>("pty_resize", { id, cols, rows });
  },
  ptyKill: (id: string) => {
    assertTauri();
    return invoke<void>("pty_kill", { id });
  },
  ptyHistory: (id: string) => {
    assertTauri();
    return invoke<string>("pty_history", { id });
  },
  openTerminalWindow: (ptyId: string, agentId: string, title: string) => {
    assertTauri();
    return invoke<string>("open_terminal_window", { ptyId, agentId, title });
  },
  a2aStatus: () => {
    assertTauri();
    return invoke<A2AStatus>("a2a_status");
  },
  a2aStart: () => {
    assertTauri();
    return invoke<A2AStatus>("a2a_start");
  },
  a2aStop: () => {
    assertTauri();
    return invoke<void>("a2a_stop");
  },
  a2aSnapshot: () => {
    assertTauri();
    return invoke<A2ASnapshot>("a2a_snapshot");
  },
  a2aUpdateCharter: (input: {
    projectName?: string;
    goal?: string;
    notes?: string;
    targetWorkspace?: string;
  }) => {
    assertTauri();
    return invoke("a2a_update_charter", input);
  },
  a2aCreateTask: (input: {
    title: string;
    description: string;
    priority?: string;
    tags?: string[];
  }) => {
    assertTauri();
    return invoke("a2a_create_task", input);
  },
  a2aPostMessage: (input: { body: string; toAgent?: string; kind?: string }) => {
    assertTauri();
    return invoke("a2a_post_message", input);
  },
  a2aUpdateFromGithub: () => {
    assertTauri();
    return invoke<string>("a2a_update_from_github");
  },
  mcpList: () => {
    assertTauri();
    return invoke<UnifiedMcpServer[]>("mcp_list");
  },
  mcpUpsertAll: (server: UnifiedMcpServer) => {
    assertTauri();
    return invoke<McpSyncSummary>("mcp_upsert_all", { server });
  },
  mcpRemoveAll: (serverId: string) => {
    assertTauri();
    return invoke<McpSyncSummary>("mcp_remove_all", { serverId });
  },
  mcpSyncA2a: () => {
    assertTauri();
    return invoke<McpSyncSummary>("mcp_sync_a2a");
  },
  skillsList: () => {
    assertTauri();
    return invoke<SkillSummary[]>("skills_list");
  },
  skillsRead: (skillId: string) => {
    assertTauri();
    return invoke<string>("skills_read", { skillId });
  },
  skillsSyncAll: () => {
    assertTauri();
    return invoke<SkillSyncReport>("skills_sync_all");
  },
  skillsCreateCustom: (input: { id: string; name: string; description: string; body: string }) => {
    assertTauri();
    return invoke<SkillSummary>("skills_create_custom", input);
  },
  chatSubmit: (prompt: string, routingMode?: string, attachments?: SavedAttachment[]) => {
    assertTauri();
    return invoke<ChatRouteResult>("chat_submit", { prompt, routingMode, attachments });
  },
  chatCancel: () => {
    assertTauri();
    return invoke<void>("chat_cancel");
  },
  workspaceLoad: () => {
    assertTauri();
    return invoke<WorkspaceData>("workspace_load");
  },
  workspaceSave: (data: WorkspaceData) => {
    assertTauri();
    return invoke<void>("workspace_save", { data });
  },
  attachImagePng: (dataUrl: string, label: string) => {
    assertTauri();
    return invoke<SavedAttachment>("attach_image_png", { dataUrl, label });
  },
  updateCheck: () => {
    assertTauri();
    return invoke<UpdateInfo>("update_check");
  },
  updateDownloadAndOpen: (info: UpdateInfo) => {
    assertTauri();
    return invoke<string>("update_download_and_open", { info });
  },
  getApiKeysStatus: () => {
    assertTauri();
    return invoke<ApiKeysStatus>("get_api_keys_status");
  },
  saveApiKeys: (input: { falApiKey?: string; elevenlabsApiKey?: string }) => {
    assertTauri();
    return invoke<ApiKeysStatus>("save_api_keys", {
      falApiKey: input.falApiKey ?? null,
      elevenlabsApiKey: input.elevenlabsApiKey ?? null,
    });
  },
  onPtyOutput: (cb: (ev: PtyOutputEvent) => void): Promise<UnlistenFn> =>
    listen<PtyOutputEvent>("pty:output", (e) => cb(e.payload)),
  onPtyExit: (cb: (ev: PtyExitEvent) => void): Promise<UnlistenFn> =>
    listen<PtyExitEvent>("pty:exit", (e) => cb(e.payload)),
  onSetupLog: (cb: (ev: InstallLogEvent) => void): Promise<UnlistenFn> =>
    listen<InstallLogEvent>("setup:log", (e) => cb(e.payload)),
  onA2aSnapshot: (cb: (snap: A2ASnapshot) => void): Promise<UnlistenFn> =>
    listen<A2ASnapshot>("a2a:snapshot", (e) => cb(e.payload)),
  onChatStream: (cb: (ev: ChatStreamEvent) => void): Promise<UnlistenFn> =>
    listen<ChatStreamEvent>("chat:stream", (e) => cb(e.payload)),
  onUpdateProgress: (cb: (ev: UpdateProgressEvent) => void): Promise<UnlistenFn> =>
    listen<UpdateProgressEvent>("update:progress", (e) => cb(e.payload)),
  onOauthUpdated: (cb: (env: RuntimeEnvironment) => void): Promise<UnlistenFn> =>
    listen<RuntimeEnvironment>("oauth:updated", (e) => cb(e.payload)),
};
