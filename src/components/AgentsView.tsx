import { useState } from "react";
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  TerminalSquare,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { AgentId, PtySessionInfo, RuntimeEnvironment } from "../types/stroke";

interface AgentsViewProps {
  env: RuntimeEnvironment | null;
  sessions: PtySessionInfo[];
  upgradingNode: boolean;
  onUpgradeNode: () => Promise<void>;
  onRefreshEnv: () => Promise<void>;
  onInstallCli: (cliId: string) => Promise<void>;
  onStartFreshOauth: (agentId: AgentId) => Promise<void>;
  onMarkOauthDone: (agentId: AgentId) => Promise<void>;
  onLaunchAgent: (agentId: AgentId, popOut: boolean, loginMode?: boolean) => Promise<void>;
  onPopOutSession: (session: PtySessionInfo) => Promise<void>;
}

const ACCENT_RING: Record<string, string> = {
  freebuff: "from-indigo-500/20 to-cyan-500/20",
  opencode: "from-emerald-500/20 to-teal-500/20",
  freepi: "from-fuchsia-500/20 to-pink-500/20",
  kilo: "from-amber-500/20 to-orange-500/20",
};

export default function AgentsView({
  env,
  sessions,
  upgradingNode,
  onUpgradeNode,
  onRefreshEnv,
  onInstallCli,
  onStartFreshOauth,
  onMarkOauthDone,
  onLaunchAgent,
  onPopOutSession,
}: AgentsViewProps) {
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleInstall = async (id: string) => {
    setError(null);
    setInstallingId(id);
    try {
      await onInstallCli(id);
    } catch (e) {
      setError(String(e));
    } finally {
      setInstallingId(null);
    }
  };

  const canAutoUpgrade = Boolean(env?.brewInstalled || env?.wingetInstalled);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-[var(--stroke-border)] px-6">
        <div>
          <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
            Agents & OAuth
          </h2>
          <p className="text-[11px] text-[var(--stroke-ink-muted)]">
            Installing a CLI syncs all 403 skills (never MCP servers) and opens its sign-in window automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRefreshEnv()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </header>

      <div className="stroke-scrollbar flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-4xl space-y-4">
          {env && !env.nodeMeetsFreepi && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs">
              <div className="flex items-start gap-2.5 text-amber-800 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">
                    Node.js {env.nodeVersion ?? "missing"} — Freepi requires Node.js 22.15+ (Node 24 LTS recommended)
                  </div>
                  <div className="mt-0.5 opacity-85">
                    Upgrade Node.js before installing or launching Freepi.
                  </div>
                </div>
              </div>
              {canAutoUpgrade ? (
                <button
                  type="button"
                  disabled={upgradingNode}
                  onClick={() => void onUpgradeNode()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-60 cursor-pointer"
                >
                  {upgradingNode ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUpCircle className="h-3.5 w-3.5" />}
                  <span>{upgradingNode ? "Upgrading…" : "Upgrade Node.js"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void openUrl("https://nodejs.org/en/download")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/40 px-3 text-xs font-medium hover:bg-amber-500/15 cursor-pointer"
                >
                  <span>Download Node 24</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(env?.clis ?? []).map((cli) => {
              const live = sessions.find((s) => s.agentId === cli.id && s.running);
              const busy = installingId === cli.id;
              const agentId = cli.id as AgentId;
              const blockedByNode = !cli.nodeCompatible;

              return (
                <div
                  key={cli.id}
                  className="stroke-surface-card flex flex-col justify-between gap-4 rounded-2xl p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${
                            ACCENT_RING[cli.id] ?? "from-zinc-500/20 to-zinc-700/20"
                          } border border-[var(--stroke-border)] font-display text-sm font-bold text-zinc-950 dark:text-white`}
                        >
                          {cli.name.slice(0, 1)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                              {cli.name}
                            </h3>
                            {live && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Live
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-medium text-[var(--stroke-ink-muted)]">
                            {cli.role}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void openUrl(cli.docsUrl)}
                        aria-label={`Open ${cli.name} docs`}
                        className="rounded-md p-1.5 text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/[0.06] dark:hover:text-white cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-[var(--stroke-ink-muted)]">
                      {cli.description}
                    </p>

                    <div className="mt-4 space-y-1.5 rounded-xl border border-[var(--stroke-border)] bg-zinc-50/70 p-3 font-mono text-[10px] text-[var(--stroke-ink-muted)] dark:bg-white/[0.02]">
                      <div className="flex justify-between gap-2">
                        <span>Status</span>
                        <span className="text-zinc-900 dark:text-zinc-200">
                          {cli.installed && cli.authenticated ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" /> Ready ({cli.version ?? "Signed in"})
                            </span>
                          ) : cli.installed ? (
                            <span className="inline-flex items-center gap-1 text-amber-500">
                              <KeyRound className="h-3 w-3" /> Needs OAuth ({cli.version ?? "Installed"})
                            </span>
                          ) : cli.hasNpxFallback ? (
                            "npx fallback ready"
                          ) : (
                            "Not installed"
                          )}
                        </span>
                      </div>
                      {cli.minNodeVersion && (
                        <div className="flex justify-between gap-2">
                          <span>Min Node</span>
                          <span className={cli.nodeCompatible ? "text-emerald-500" : "text-amber-500"}>
                            {cli.minNodeVersion} {cli.nodeCompatible ? "✓" : "(upgrade required)"}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between gap-2">
                        <span>MCP Config</span>
                        <span className="max-w-[230px] truncate" title={cli.configPath}>
                          {cli.configPath}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>Skills Dir</span>
                        <span className="max-w-[230px] truncate" title={cli.skillsPath}>
                          {cli.skillsPath}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {!cli.installed ? (
                      <button
                        type="button"
                        disabled={busy || !env?.nodeInstalled || blockedByNode}
                        onClick={() => void handleInstall(cli.id)}
                        className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                        <span>{busy ? "Installing & syncing skills…" : "Install & Sign In"}</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={blockedByNode}
                          onClick={() => void onLaunchAgent(agentId, false)}
                          className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          <Play className="h-3 w-3" />
                          <span>{live ? "Focus" : "Launch"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={blockedByNode}
                          onClick={() =>
                            live
                              ? void onPopOutSession(live)
                              : void onLaunchAgent(agentId, true)
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <TerminalSquare className="h-3.5 w-3.5" />
                          <span>Window</span>
                        </button>
                        <button
                          type="button"
                          disabled={blockedByNode}
                          onClick={() => void onStartFreshOauth(agentId)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-2.5 text-xs font-medium text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:hover:bg-white/[0.06] dark:hover:text-white cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>{cli.authenticated ? "Re-Auth" : "Fresh OAuth"}</span>
                        </button>
                        {!cli.authenticated && (
                          <button
                            type="button"
                            onClick={() => void onMarkOauthDone(agentId)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Mark Signed In</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
