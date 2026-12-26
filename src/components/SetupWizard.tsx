import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Rocket,
  Terminal,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { strokeApi } from "../lib/tauri";
import type { AgentId, InstallLogEvent, RuntimeEnvironment } from "../types/stroke";
import StrokeLogo from "./StrokeLogo";

interface SetupWizardProps {
  env: RuntimeEnvironment | null;
  upgradingNode: boolean;
  onUpgradeNode: () => Promise<void>;
  onRefreshEnv: () => Promise<void>;
  onOpenCliOauth: (agentId: AgentId) => Promise<void>;
  onComplete: () => Promise<void>;
}

export default function SetupWizard({
  env,
  upgradingNode,
  onUpgradeNode,
  onRefreshEnv,
  onOpenCliOauth,
  onComplete,
}: SetupWizardProps) {
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [logs, setLogs] = useState<InstallLogEvent[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void strokeApi
      .onSetupLog((ev) => {
        setLogs((prev) => [...prev.slice(-80), ev]);
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => {
      unlisten?.();
    };
  }, []);

  const installOne = async (cliId: AgentId) => {
    setError(null);
    setInstallingId(cliId);
    setShowLogs(true);
    try {
      await strokeApi.installCliTool(cliId);
      await onRefreshEnv();
      // Automatically open interactive OAuth / sign-in window so the CLI actually works
      await onOpenCliOauth(cliId);
    } catch (err) {
      setError(String(err));
    } finally {
      setInstallingId(null);
    }
  };

  const installAllMissing = async () => {
    if (!env) return;
    setError(null);
    setShowLogs(true);
    const newlyInstalled: AgentId[] = [];
    for (const cli of env.clis) {
      if (!cli.installed && cli.nodeCompatible) {
        setInstallingId(cli.id);
        try {
          await strokeApi.installCliTool(cli.id);
          newlyInstalled.push(cli.id);
        } catch (err) {
          setError(`Failed installing ${cli.name}: ${String(err)}`);
        }
      }
    }
    setInstallingId(null);
    await onRefreshEnv();
    for (const id of newlyInstalled) {
      await onOpenCliOauth(id);
    }
  };

  const finishSetup = async () => {
    setError(null);
    setBootstrapping(true);
    setShowLogs(true);
    try {
      await strokeApi.bootstrapStroke();
      await onComplete();
    } catch (err) {
      setError(String(err));
    } finally {
      setBootstrapping(false);
    }
  };

  const freebuffReady = Boolean(env?.clis.some((c) => c.id === "freebuff" && c.installed));
  const allInstalled = env ? env.clis.every((c) => c.installed) : false;
  const canAutoUpgradeNode = Boolean(env?.brewInstalled || env?.wingetInstalled);

  return (
    <div className="stroke-canvas stroke-hero-aurora stroke-grain flex h-screen w-screen items-center justify-center overflow-y-auto p-6">
      <div className="relative z-10 w-full max-w-2xl rounded-2xl stroke-surface-card p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <StrokeLogo size="md" />
            <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Set up Stroke
            </h1>
            <p className="max-w-lg text-sm text-[var(--stroke-ink-muted)]">
              Installing a CLI automatically syncs all 403 game-dev skills and opens its sign-in window. MCP servers
              start at 0 — add yours inside Settings → MCP Hub. First-run A2A Hub setup fetches npm dependencies once.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshEnv()}
            aria-label="Re-check installed tools"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--stroke-border)] text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-white/[0.06] dark:hover:text-white cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {/* Node Runtime Status */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--stroke-border)] bg-zinc-50/70 px-4 py-3 dark:bg-white/[0.025]">
          <div className="flex items-center gap-3">
            {env?.nodeMeetsFreepi ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            )}
            <div className="text-xs">
              <div className="font-medium text-zinc-900 dark:text-zinc-100">
                Node.js Runtime {env?.nodeVersion ? `(${env.nodeVersion})` : ""}
              </div>
              <div className="text-[var(--stroke-ink-muted)]">
                {env?.nodeMeetsFreepi
                  ? `npm ${env.npmVersion ?? "ready"} · ${env.nodeIsLatestLts ? "Node 24+ LTS ready" : "Meets Freepi 22.15+ minimum"}`
                  : env?.nodeInstalled
                    ? "Freepi requires Node.js 22.15+ (Node 24 LTS recommended)."
                    : "Required to install CLIs and run the A2A Hub."}
              </div>
            </div>
          </div>
          {!env?.nodeIsLatestLts &&
            (canAutoUpgradeNode ? (
              <button
                type="button"
                disabled={upgradingNode}
                onClick={() => void onUpgradeNode()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                {upgradingNode ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <ArrowUpCircle className="h-3 w-3" />
                )}
                <span>{upgradingNode ? "Upgrading…" : "Upgrade Node 24"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void openUrl("https://nodejs.org/en/download")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <span>Install Node 24</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            ))}
        </div>

        {/* 4 CLI Cards */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {(env?.clis ?? []).map((cli) => {
            const busy = installingId === cli.id;
            const isPrimary = cli.id === "freebuff";
            return (
              <div
                key={cli.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--stroke-border)] bg-white/80 p-3.5 dark:bg-zinc-900/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-zinc-950 dark:text-white">
                        {cli.name}
                      </span>
                      {isPrimary && (
                        <span className="rounded-full bg-indigo-500/12 px-1.5 py-0.5 text-[9.5px] font-semibold text-indigo-600 dark:text-indigo-300">
                          Required
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[var(--stroke-ink-muted)]">
                      {cli.role}
                    </p>
                    {!cli.nodeCompatible && cli.minNodeVersion && (
                      <p className="mt-1 text-[10.5px] font-medium text-amber-500">
                        Needs Node {cli.minNodeVersion}+
                      </p>
                    )}
                  </div>
                  {cli.installed ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" />
                      Ready
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        busy || !env?.nodeInstalled || !cli.nodeCompatible || installingId !== null
                      }
                      onClick={() => void installOne(cli.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--stroke-border)] px-2.5 py-1 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      {busy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      <span>{busy ? "Installing" : "Install"}</span>
                    </button>
                  )}
                </div>
                {cli.version && (
                  <div className="truncate font-mono text-[10px] text-[var(--stroke-ink-muted)]">
                    {cli.version}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Collapsible Live Log */}
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>{showLogs ? "Hide output" : `Show output (${logs.length})`}</span>
          </button>
          {showLogs && (
            <pre className="stroke-scrollbar mt-2 max-h-36 overflow-y-auto rounded-lg border border-[var(--stroke-border)] bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
              {logs.length === 0
                ? "Waiting for setup commands…"
                : logs.map((l) => `[${l.target}] ${l.line}`).join("\n")}
            </pre>
          )}
        </div>

        {/* Action Footer */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--stroke-border)] pt-5">
          <div className="text-xs text-[var(--stroke-ink-muted)]">
            {freebuffReady
              ? allInstalled
                ? "All 4 CLIs installed. Ready to launch Stroke."
                : "Freebuff ready. Other agents can be installed anytime in Settings."
              : "Install Freebuff to finish setup."}
          </div>
          <div className="flex items-center gap-2">
            {!allInstalled && env?.nodeInstalled && (
              <button
                type="button"
                disabled={installingId !== null || bootstrapping}
                onClick={() => void installAllMissing()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                {installingId ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Install All Missing</span>
              </button>
            )}
            <button
              type="button"
              disabled={!freebuffReady || bootstrapping || installingId !== null}
              onClick={() => void finishSetup()}
              className="stroke-primary-gradient inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              {bootstrapping ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Rocket className="h-3.5 w-3.5" />
              )}
              <span>{bootstrapping ? "Starting…" : "Launch Stroke"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
