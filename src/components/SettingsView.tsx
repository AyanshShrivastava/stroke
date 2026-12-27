import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpCircle,
  Blocks,
  Bot,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Image as ImageIcon,
  Info,
  KeyRound,
  Loader2,
  Network,
  Play,
  Plug,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  TerminalSquare,
  Trash2,
  Volume2,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { strokeApi } from "../lib/tauri";
import type {
  A2ASnapshot,
  A2AStatus,
  AgentId,
  ApiKeysStatus,
  McpSyncSummary,
  PtySessionInfo,
  RuntimeEnvironment,
  SettingsTab,
  SkillSummary,
  StrokeSettings,
  UnifiedMcpServer,
  UpdateInfo,
  UpdatePhase,
  UpdateProgressEvent,
} from "../types/stroke";
import AgentsView from "./AgentsView";
import McpHubView from "./McpHubView";
import SkillsVaultView from "./SkillsVaultView";
import StrokeLogo from "./StrokeLogo";
import SwarmBoardView from "./SwarmBoardView";

interface SettingsViewProps {
  activeTab: SettingsTab;
  onSelectTab: (tab: SettingsTab) => void;
  onBackToChat: () => void;
  settings: StrokeSettings;
  env: RuntimeEnvironment | null;
  apiKeysStatus: ApiKeysStatus | null;
  a2aStatus: A2AStatus | null;
  a2aSnapshot: A2ASnapshot | null;
  sessions: PtySessionInfo[];
  skills: SkillSummary[];
  mcpServers: UnifiedMcpServer[];
  updateInfo: UpdateInfo | null;
  updatePhase: UpdatePhase;
  updateError: string | null;
  updateProgress: UpdateProgressEvent | null;
  checkingUpdate: boolean;
  downloadingUpdate: boolean;
  upgradingNode: boolean;
  onSave: (next: StrokeSettings) => Promise<void>;
  onSaveApiKeys: (input: { falApiKey?: string; elevenlabsApiKey?: string }) => Promise<void>;
  onApplyA2aPort: (port: number) => Promise<void>;
  onPickWorkspace: () => Promise<void>;
  onReopenSetup: () => void;
  onRefreshEnv: () => Promise<void>;
  onUpgradeNode: () => Promise<void>;
  onInstallCli: (cliId: string) => Promise<void>;
  onStartFreshOauth: (agentId: AgentId) => Promise<void>;
  onMarkOauthDone: (agentId: AgentId) => Promise<void>;
  onLaunchAgent: (agentId: AgentId, popOut: boolean, loginMode?: boolean) => Promise<void>;
  onSpawnShell: () => Promise<void>;
  onKillPty: (id: string) => Promise<void>;
  onPopOutSession: (s: PtySessionInfo) => Promise<void>;
  onToggleTerminalDrawer: () => void;
  onRefreshA2a: () => Promise<void>;
  onStartA2a: () => Promise<void>;
  onStopA2a: () => Promise<void>;
  onCreateTask: (title: string, description: string, priority: string) => Promise<void>;
  onPostMessage: (body: string, toAgent?: string) => Promise<void>;
  onUpdateGoal: (goal: string) => Promise<void>;
  onRefreshSkills: () => Promise<void>;
  onUseSkillInStudio: (skillId: string) => void;
  onRefreshMcp: () => Promise<void>;
  onUpsertMcp: (server: UnifiedMcpServer) => Promise<McpSyncSummary>;
  onRemoveMcp: (serverId: string) => Promise<McpSyncSummary>;
  onSyncA2aMcp: () => Promise<McpSyncSummary>;
  onCheckUpdate: () => Promise<void>;
  onDownloadUpdate: () => Promise<void>;
  onRestartToUpdate: () => Promise<void>;
}

const TABS: { id: SettingsTab; label: string; icon: typeof SlidersHorizontal }[] = [
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "agents", label: "Agents & OAuth", icon: Bot },
  { id: "skills", label: "Skills Vault", icon: Blocks },
  { id: "mcp", label: "MCP Hub", icon: Plug },
  { id: "swarm", label: "Swarm / A2A", icon: Network },
  { id: "terminals", label: "Terminals", icon: TerminalSquare },
  { id: "updates", label: "Updates", icon: Download },
  { id: "about", label: "About", icon: Info },
];

export default function SettingsView(props: SettingsViewProps) {
  const {
    activeTab,
    onSelectTab,
    onBackToChat,
    settings,
    env,
    apiKeysStatus,
    a2aStatus,
    a2aSnapshot,
    sessions,
    skills,
    mcpServers,
    updateInfo,
    updatePhase,
    updateError,
    updateProgress,
    checkingUpdate,
    downloadingUpdate,
    upgradingNode,
    onSave,
    onSaveApiKeys,
    onApplyA2aPort,
    onPickWorkspace,
    onReopenSetup,
    onRefreshEnv,
    onUpgradeNode,
    onInstallCli,
    onStartFreshOauth,
    onMarkOauthDone,
    onLaunchAgent,
    onSpawnShell,
    onKillPty,
    onPopOutSession,
    onToggleTerminalDrawer,
    onRefreshA2a,
    onStartA2a,
    onStopA2a,
    onCreateTask,
    onPostMessage,
    onUpdateGoal,
    onRefreshSkills,
    onUseSkillInStudio,
    onRefreshMcp,
    onUpsertMcp,
    onRemoveMcp,
    onSyncA2aMcp,
    onCheckUpdate,
    onDownloadUpdate,
    onRestartToUpdate,
  } = props;

  const [portDraft, setPortDraft] = useState<string>(String(settings.a2aPort));
  const [applyingPort, setApplyingPort] = useState(false);
  const [updatingA2a, setUpdatingA2a] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [falDraft, setFalDraft] = useState("");
  const [elDraft, setElDraft] = useState("");
  const [showFal, setShowFal] = useState(false);
  const [showEl, setShowEl] = useState(false);
  const [savingKeys, setSavingKeys] = useState(false);

  const handleSaveMediaKeys = async () => {
    const payload: { falApiKey?: string; elevenlabsApiKey?: string } = {};
    if (falDraft.trim()) payload.falApiKey = falDraft.trim();
    if (elDraft.trim()) payload.elevenlabsApiKey = elDraft.trim();
    if (!payload.falApiKey && !payload.elevenlabsApiKey) return;
    setSavingKeys(true);
    setNotice(null);
    try {
      await onSaveApiKeys(payload);
      setFalDraft("");
      setElDraft("");
      setNotice("Media API keys saved (0600). New/restarted CLI windows inherit FAL_KEY and ELEVENLABS_API_KEY.");
    } catch (e) {
      setNotice(`Could not save API keys: ${String(e)}`);
    } finally {
      setSavingKeys(false);
    }
  };

  const handleApplyPort = async () => {
    const parsed = Number(portDraft);
    if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65535) {
      setNotice("Port must be an integer between 1024 and 65535.");
      return;
    }
    setNotice(null);
    setApplyingPort(true);
    try {
      await onApplyA2aPort(parsed);
      setNotice(`A2A Hub moved to port ${parsed} and active managed MCP URL updated.`);
    } catch (e) {
      setNotice(`Port change failed: ${String(e)}`);
    } finally {
      setApplyingPort(false);
    }
  };

  const handleUpdateA2a = async () => {
    setNotice(null);
    setUpdatingA2a(true);
    try {
      const msg = await strokeApi.a2aUpdateFromGithub();
      setNotice(msg);
      await onRefreshA2a();
    } catch (e) {
      setNotice(`Update failed: ${String(e)}`);
    } finally {
      setUpdatingA2a(false);
    }
  };

  const canAutoUpgradeNode = Boolean(env?.brewInstalled || env?.wingetInstalled);

  return (
    <div className="flex h-full overflow-hidden">
      {/* Slim Settings Rail */}
      <nav
        aria-label="Settings sections"
        className="flex w-[204px] shrink-0 flex-col border-r border-[var(--stroke-border)] bg-white/40 p-3 dark:bg-[#0e0e12]/70"
      >
        <button
          type="button"
          onClick={onBackToChat}
          className="mb-3 flex h-8 items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[var(--stroke-ink-muted)] hover:bg-zinc-200/70 hover:text-zinc-950 dark:hover:bg-white/[0.06] dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to chat</span>
        </button>

        <div className="space-y-0.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            const badge =
              t.id === "skills" && skills.length > 0
                ? String(skills.length)
                : t.id === "mcp"
                  ? String(mcpServers.length)
                  : t.id === "updates" && updateInfo?.updateAvailable
                    ? "New"
                    : undefined;

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTab(t.id)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[12.5px] font-medium cursor-pointer ${
                  active
                    ? "bg-zinc-900 text-white dark:bg-white/10 dark:text-white"
                    : "text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-100"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </span>
                {badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[9.5px] leading-none ${
                      badge === "New"
                        ? "bg-indigo-500 text-white"
                        : active
                          ? "bg-white/20 text-white"
                          : "bg-zinc-200/70 text-zinc-600 dark:bg-white/[0.08] dark:text-zinc-300"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Active Settings Pane */}
      <div className="min-w-0 flex-1 overflow-hidden">
        {activeTab === "general" && (
          <div className="flex h-full flex-col overflow-hidden">
            <header className="flex h-13 shrink-0 items-center border-b border-[var(--stroke-border)] px-6">
              <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
                General
              </h2>
            </header>

            <div className="stroke-scrollbar flex-1 overflow-y-auto p-6">
              <div className="mx-auto max-w-2xl space-y-5">
                {notice && (
                  <div className="rounded-xl border border-[var(--stroke-border)] bg-indigo-500/10 px-4 py-2.5 text-xs text-indigo-700 dark:text-indigo-200">
                    {notice}
                  </div>
                )}

                {/* Node.js Runtime */}
                <section className="stroke-surface-card space-y-3 rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-sm font-semibold">Node.js Runtime</h3>
                      <p className="mt-0.5 text-[11px] text-[var(--stroke-ink-muted)]">
                        {env?.nodeInstalled
                          ? `${env.nodeVersion ?? "Detected"} · npm ${env.npmVersion ?? "ready"} · ${env.nodeMeetsFreepi ? "Compatible with all 4 CLIs" : "Upgrade required for Freepi (22.15+)"}${env.nodePath ? ` (${env.nodePath})` : ""}`
                          : "Not detected — required for all CLIs and A2A Hub."}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {env?.nodeIsLatestLts ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[10.5px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" /> Latest LTS
                        </span>
                      ) : canAutoUpgradeNode ? (
                        <button
                          type="button"
                          disabled={upgradingNode}
                          onClick={() => void onUpgradeNode()}
                          className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          {upgradingNode ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ArrowUpCircle className="h-3.5 w-3.5" />
                          )}
                          <span>{upgradingNode ? "Upgrading…" : "Upgrade to Latest"}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void openUrl("https://nodejs.org/en/download")}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <span>Get Node 24</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </section>

                {/* Workspace & Routing */}
                <section className="stroke-surface-card space-y-3 rounded-2xl p-5">
                  <h3 className="font-display text-sm font-semibold">Workspace & Behavior</h3>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium">Default workspace folder</div>
                      <div className="truncate font-mono text-[11px] text-[var(--stroke-ink-muted)]">
                        {settings.workspaceDir}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onPickWorkspace()}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Choose…</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[var(--stroke-border)] pt-3">
                    <div>
                      <div className="text-xs font-medium">Default routing mode</div>
                      <div className="text-[11px] text-[var(--stroke-ink-muted)]">
                        Auto routes simple prompts to Freebuff and complex builds to A2A.
                      </div>
                    </div>
                    <select
                      value={settings.routingMode}
                      onChange={(e) =>
                        void onSave({
                          ...settings,
                          routingMode: e.target.value as StrokeSettings["routingMode"],
                        })
                      }
                      className="rounded-lg border border-[var(--stroke-border)] bg-white px-2.5 py-1.5 text-xs dark:bg-zinc-900"
                    >
                      <option value="auto">Auto (Freebuff → A2A)</option>
                      <option value="solo">Solo (Freebuff only)</option>
                      <option value="team">Team (Always A2A)</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[var(--stroke-border)] pt-3">
                    <div>
                      <div className="text-xs font-medium">Appearance</div>
                      <div className="text-[11px] text-[var(--stroke-ink-muted)]">
                        Obsidian dark or warm ivory daylight Mist canvas.
                      </div>
                    </div>
                    <select
                      value={settings.theme}
                      onChange={(e) =>
                        void onSave({
                          ...settings,
                          theme: e.target.value as "dark" | "light",
                        })
                      }
                      className="rounded-lg border border-[var(--stroke-border)] bg-white px-2.5 py-1.5 text-xs dark:bg-zinc-900"
                    >
                      <option value="dark">Dark</option>
                      <option value="light">Light</option>
                    </select>
                  </div>

                  <label className="flex items-center justify-between gap-3 border-t border-[var(--stroke-border)] pt-3 text-xs cursor-pointer">
                    <span>Auto-start A2A Hub when Stroke launches</span>
                    <input
                      type="checkbox"
                      checked={settings.autoStartA2a}
                      onChange={(e) =>
                        void onSave({ ...settings, autoStartA2a: e.target.checked })
                      }
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                    <span>Auto-sync 403 skills when installing a CLI or running setup</span>
                    <input
                      type="checkbox"
                      checked={settings.autoSyncSkills}
                      onChange={(e) =>
                        void onSave({ ...settings, autoSyncSkills: e.target.checked })
                      }
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                    <span>Auto-register A2A Hub MCP on setup (off by default)</span>
                    <input
                      type="checkbox"
                      checked={settings.autoSyncA2aMcp}
                      onChange={(e) =>
                        void onSave({ ...settings, autoSyncA2aMcp: e.target.checked })
                      }
                    />
                  </label>
                </section>

                {/* Maintenance */}
                <section className="stroke-surface-card space-y-3 rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="flex items-center gap-2 font-display text-sm font-semibold">
                        <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
                        <span>Image & Audio API Keys</span>
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[var(--stroke-ink-muted)]">
                        Stored locally (<code>0600</code>) and injected as <code>FAL_KEY</code> &amp;{" "}
                        <code>ELEVENLABS_API_KEY</code> into all 4 CLIs.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingKeys || (!falDraft.trim() && !elDraft.trim())}
                      onClick={() => void handleSaveMediaKeys()}
                      className="stroke-primary-gradient inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-45 cursor-pointer"
                    >
                      {savingKeys && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>Save Keys</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <ImageIcon className="h-3.5 w-3.5 text-[var(--stroke-ink-muted)]" />
                          fal.ai API Key
                        </span>
                        <div className="flex items-center gap-2">
                          {apiKeysStatus?.hasFalKey && (
                            <button
                              type="button"
                              onClick={() => void onSaveApiKeys({ falApiKey: "" })}
                              className="text-[10.5px] text-red-500 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void openUrl("https://fal.ai/dashboard/keys")}
                            className="inline-flex items-center gap-0.5 text-[10.5px] text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                          >
                            Get key <ExternalLink className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                      <div className="relative">
                        <input
                          type={showFal ? "text" : "password"}
                          autoComplete="off"
                          value={falDraft}
                          onChange={(e) => setFalDraft(e.target.value)}
                          placeholder={
                            apiKeysStatus?.hasFalKey
                              ? `Saved (${apiKeysStatus.falKeyMasked})`
                              : "Enter FAL_KEY"
                          }
                          className="h-8.5 w-full rounded-lg border border-[var(--stroke-border)] bg-transparent pl-3 pr-9 font-mono text-[11.5px]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowFal((v) => !v)}
                          aria-label={showFal ? "Hide fal.ai API key" : "Show fal.ai API key"}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                        >
                          {showFal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Volume2 className="h-3.5 w-3.5 text-[var(--stroke-ink-muted)]" />
                          ElevenLabs API Key
                        </span>
                        <div className="flex items-center gap-2">
                          {apiKeysStatus?.hasElevenlabsKey && (
                            <button
                              type="button"
                              onClick={() => void onSaveApiKeys({ elevenlabsApiKey: "" })}
                              className="text-[10.5px] text-red-500 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void openUrl("https://elevenlabs.io/app/settings/api-keys")}
                            className="inline-flex items-center gap-0.5 text-[10.5px] text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                          >
                            Get key <ExternalLink className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                      <div className="relative">
                        <input
                          type={showEl ? "text" : "password"}
                          autoComplete="off"
                          value={elDraft}
                          onChange={(e) => setElDraft(e.target.value)}
                          placeholder={
                            apiKeysStatus?.hasElevenlabsKey
                              ? `Saved (${apiKeysStatus.elevenlabsKeyMasked})`
                              : "Enter ELEVENLABS_API_KEY"
                          }
                          className="h-8.5 w-full rounded-lg border border-[var(--stroke-border)] bg-transparent pl-3 pr-9 font-mono text-[11.5px]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEl((v) => !v)}
                          aria-label={showEl ? "Hide ElevenLabs API key" : "Show ElevenLabs API key"}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                        >
                          {showEl ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="text-[10.5px] text-[var(--stroke-ink-muted)]">
                    Restart any currently open CLI window so it picks up updated keys.
                  </p>
                </section>

                {/* Maintenance */}
                <section className="stroke-surface-card space-y-3 rounded-2xl p-5">
                  <h3 className="font-display text-sm font-semibold">Setup</h3>
                  <p className="text-xs text-[var(--stroke-ink-muted)]">
                    Desktop-only release (.dmg, .exe/.msi, Linux .AppImage/.deb/.rpm). Chats and projects persist to{" "}
                    <code>.stroke/workspace.json</code> inside your workspace.
                  </p>
                  <button
                    type="button"
                    onClick={onReopenSetup}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Re-run Setup Wizard</span>
                  </button>
                </section>
              </div>
            </div>
          </div>
        )}

        {activeTab === "agents" && (
          <AgentsView
            env={env}
            sessions={sessions}
            upgradingNode={upgradingNode}
            onUpgradeNode={onUpgradeNode}
            onRefreshEnv={onRefreshEnv}
            onInstallCli={onInstallCli}
            onStartFreshOauth={onStartFreshOauth}
            onMarkOauthDone={onMarkOauthDone}
            onLaunchAgent={onLaunchAgent}
            onPopOutSession={onPopOutSession}
          />
        )}

        {activeTab === "skills" && (
          <SkillsVaultView
            skills={skills}
            onRefreshSkills={onRefreshSkills}
            onUseSkillInStudio={onUseSkillInStudio}
          />
        )}

        {activeTab === "mcp" && (
          <McpHubView
            servers={mcpServers}
            onRefresh={onRefreshMcp}
            onUpsert={onUpsertMcp}
            onRemove={onRemoveMcp}
            onSyncA2a={onSyncA2aMcp}
          />
        )}

        {activeTab === "swarm" && (
          <div className="flex h-full flex-col overflow-hidden">
            <div className="min-h-0 flex-1 overflow-hidden">
              <SwarmBoardView
                status={a2aStatus}
                snapshot={a2aSnapshot}
                onStartA2a={onStartA2a}
                onStopA2a={onStopA2a}
                onRefresh={onRefreshA2a}
                onCreateTask={onCreateTask}
                onPostMessage={onPostMessage}
                onUpdateGoal={onUpdateGoal}
              />
            </div>
            {/* Compact A2A Port & Lifecycle Bar */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--stroke-border)] bg-white/50 px-5 py-2.5 text-xs dark:bg-[#0d0d11]/90">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[var(--stroke-ink-muted)]">Port</span>
                <input
                  type="number"
                  value={portDraft}
                  onChange={(e) => setPortDraft(e.target.value)}
                  className="h-7 w-20 rounded-md border border-[var(--stroke-border)] bg-transparent px-2 font-mono text-xs"
                />
                <button
                  type="button"
                  disabled={applyingPort}
                  onClick={() => void handleApplyPort()}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--stroke-border)] px-2.5 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  {applyingPort && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>Apply & Restart</span>
                </button>
                {a2aStatus?.logPath && (
                  <span
                    className="hidden max-w-[260px] truncate font-mono text-[10px] text-[var(--stroke-ink-muted)] lg:inline"
                    title={a2aStatus.logPath}
                  >
                    log: {a2aStatus.logPath}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={updatingA2a}
                onClick={() => void handleUpdateA2a()}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--stroke-border)] px-2.5 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                {updatingA2a ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                <span>Update A2A from GitHub</span>
              </button>
            </div>
            {notice && (
              <div className="border-t border-[var(--stroke-border)] bg-indigo-500/10 px-5 py-1.5 text-[11px] text-indigo-700 dark:text-indigo-200">
                {notice}
              </div>
            )}
          </div>
        )}

        {activeTab === "terminals" && (
          <div className="flex h-full flex-col overflow-hidden">
            <header className="flex h-13 shrink-0 items-center justify-between border-b border-[var(--stroke-border)] px-6">
              <div>
                <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
                  Terminals
                </h2>
                <p className="text-[11px] text-[var(--stroke-ink-muted)]">
                  Manage live agent PTYs or pop any CLI out into a separate native window.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleTerminalDrawer}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <TerminalSquare className="h-3.5 w-3.5" />
                  <span>Toggle Drawer (⌘`)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onSpawnShell()}
                  className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer"
                >
                  <Play className="h-3 w-3" />
                  <span>New Shell</span>
                </button>
              </div>
            </header>

            <div className="stroke-scrollbar flex-1 overflow-y-auto p-6">
              <div className="mx-auto max-w-3xl space-y-5">
                <div className="flex flex-wrap gap-2">
                  {(["freebuff", "opencode", "freepi", "kilo"] as const).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => void onLaunchAgent(id, true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--stroke-border)] bg-white/70 px-3.5 text-xs font-medium capitalize hover:bg-zinc-100 dark:bg-white/[0.03] dark:hover:bg-white/[0.07] cursor-pointer"
                    >
                      <TerminalSquare className="h-3.5 w-3.5 text-[var(--stroke-ink-muted)]" />
                      <span>Open {id} window</span>
                    </button>
                  ))}
                </div>

                {sessions.length === 0 ? (
                  <div className="stroke-surface-card rounded-2xl p-10 text-center text-xs text-[var(--stroke-ink-muted)]">
                    No active terminal sessions yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {sessions.map((s) => (
                      <div
                        key={s.id}
                        className="stroke-surface-card flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-semibold">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                s.running ? "bg-emerald-500" : "bg-zinc-500"
                              }`}
                            />
                            <span>{s.title}</span>
                          </div>
                          <div className="truncate font-mono text-[10.5px] text-[var(--stroke-ink-muted)]">
                            {s.cwd}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void onPopOutSession(s)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--stroke-border)] px-2.5 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Window</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onKillPty(s.id)}
                            aria-label={`Close ${s.title}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--stroke-ink-muted)] hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "updates" && (
          <div className="flex h-full flex-col overflow-hidden">
            <header className="flex h-13 shrink-0 items-center justify-between border-b border-[var(--stroke-border)] px-6">
              <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
                Updates
              </h2>
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={() => void onCheckUpdate()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                {checkingUpdate ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Check for Updates</span>
              </button>
            </header>

            <div className="stroke-scrollbar flex-1 overflow-y-auto p-6">
              <div className="mx-auto max-w-2xl space-y-5">
                <section className="stroke-surface-card space-y-4 rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">
                        {updatePhase === "ready"
                          ? `Stroke v${updateInfo?.latestVersion ?? ""} is ready`
                          : updatePhase === "downloading"
                            ? `Downloading Stroke v${updateInfo?.latestVersion ?? ""}…`
                            : updateInfo?.updateAvailable
                              ? `Stroke v${updateInfo.latestVersion} is available`
                              : `Stroke v${updateInfo?.currentVersion ?? "1.2.1"}`}
                      </div>
                      <p className="mt-1 text-xs text-[var(--stroke-ink-muted)]">
                        {updatePhase === "ready"
                          ? "Downloaded and signature-verified. Restart to apply in place — no separate installer needed."
                          : updatePhase === "downloading"
                            ? "Staging update quietly in the background…"
                            : updateInfo?.updateAvailable
                              ? "Downloads and verifies in place, then restarts Stroke."
                              : updateError
                                ? updateError
                                : "You are on the latest release from GitHub."}
                      </p>
                    </div>
                    {updatePhase === "ready" ? (
                      <button
                        type="button"
                        onClick={() => void onRestartToUpdate()}
                        className="stroke-primary-gradient inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Restart to Update</span>
                      </button>
                    ) : updateInfo?.updateAvailable ? (
                      <button
                        type="button"
                        disabled={downloadingUpdate || updatePhase === "downloading"}
                        onClick={() => void onDownloadUpdate()}
                        className="stroke-primary-gradient inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                      >
                        {downloadingUpdate || updatePhase === "downloading" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {downloadingUpdate || updatePhase === "downloading"
                            ? "Downloading…"
                            : "Download Update"}
                        </span>
                      </button>
                    ) : null}
                  </div>

                  {updateProgress && (
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-indigo-500 transition-all"
                          style={{ width: `${updateProgress.percent}%` }}
                        />
                      </div>
                      <div className="flex justify-between font-mono text-[10px] text-[var(--stroke-ink-muted)]">
                        <span>
                          {updateProgress.done ? "Verified — ready to restart" : `${updateProgress.percent}%`}
                        </span>
                        <span>
                          {(updateProgress.downloadedBytes / 1024 / 1024).toFixed(1)} MB
                        </span>
                      </div>
                    </div>
                  )}

                  {updateInfo?.notes && (
                    <pre className="stroke-scrollbar max-h-40 overflow-auto rounded-xl border border-[var(--stroke-border)] bg-zinc-50/70 p-3 font-sans text-xs whitespace-pre-wrap text-[var(--stroke-ink-muted)] dark:bg-white/[0.02]">
                      {updateInfo.notes}
                    </pre>
                  )}

                  <div className="space-y-2 border-t border-[var(--stroke-border)] pt-3">
                    <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                      <span>Automatically check GitHub Releases on launch</span>
                      <input
                        type="checkbox"
                        checked={settings.autoCheckUpdates}
                        onChange={(e) =>
                          void onSave({ ...settings, autoCheckUpdates: e.target.checked })
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                      <span>Automatically download new installers when found</span>
                      <input
                        type="checkbox"
                        checked={settings.autoDownloadUpdates}
                        onChange={(e) =>
                          void onSave({ ...settings, autoDownloadUpdates: e.target.checked })
                        }
                      />
                    </label>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void openUrl(
                          updateInfo?.releaseUrl ??
                            "https://github.com/AyanshShrivastava/stroke/releases/latest"
                        )
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <span>View Releases (.dmg / .exe / Linux)</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}

        {activeTab === "about" && (
          <div className="flex h-full flex-col overflow-hidden">
            <header className="flex h-13 shrink-0 items-center border-b border-[var(--stroke-border)] px-6">
              <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
                About
              </h2>
            </header>

            <div className="stroke-scrollbar flex-1 overflow-y-auto p-6">
              <div className="mx-auto max-w-2xl space-y-5">
                <section className="stroke-surface-card space-y-5 rounded-2xl p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-2">
                      <StrokeLogo size="md" />
                      <p className="text-xs leading-relaxed text-[var(--stroke-ink-muted)] max-w-md">
                        Minimalist desktop multi-agent game-dev studio wrapping Freebuff, OpenCode,
                        Freepi, and Kilo with A2A peer collaboration, unified MCP sync, and 403
                        pre-loaded skills.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-[var(--stroke-border)] px-2.5 py-0.5 font-mono text-[10.5px] text-[var(--stroke-ink-muted)]">
                      v{updateInfo?.currentVersion ?? "1.2.1"}
                    </span>
                  </div>

                  <div className="border-t border-[var(--stroke-border)] pt-5 space-y-3">
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--stroke-ink-muted)]">
                        Developer
                      </div>
                      <div className="mt-1 font-display text-lg font-semibold text-zinc-950 dark:text-white">
                        Made by Ayansh Shrivastava
                      </div>
                      <p className="mt-1 text-xs text-[var(--stroke-ink-muted)]">
                        Check out his other projects on GitHub.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void openUrl("https://github.com/AyanshShrivastava")}
                        className="stroke-primary-gradient inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold cursor-pointer"
                      >
                        <span>Check out his other projects</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void openUrl("https://github.com/AyanshShrivastava/stroke")
                        }
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        <span>Stroke Source</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void openUrl("https://ayanshshrivastava.github.io/stroke/")
                        }
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        <span>Website</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--stroke-border)] pt-4 text-[11px] text-[var(--stroke-ink-muted)]">
                    <span>MIT License · Desktop-only (.dmg, .exe, Linux)</span>
                    <span>github.com/AyanshShrivastava</span>
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
