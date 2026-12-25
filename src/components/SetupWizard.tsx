import { useEffect, useState } from "react";
import {
  AlertTriangle,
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
import type { InstallLogEvent, RuntimeEnvironment } from "../types/stroke";
import StrokeLogo from "./StrokeLogo";

interface SetupWizardProps {
  env: RuntimeEnvironment | null;
  onRefreshEnv: () => Promise<void>;
  onComplete: () => Promise<void>;
}

export default function SetupWizard({ env, onRefreshEnv, onComplete }: SetupWizardProps) {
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

  const installOne = async (cliId: string) => {
    setError(null);
    setInstallingId(cliId);
    setShowLogs(true);
    try {
      await strokeApi.installCliTool(cliId);
      await onRefreshEnv();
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
    for (const cli of env.clis) {
      if (!cli.installed) {
        setInstallingId(cli.id);
        try {
          await strokeApi.installCliTool(cli.id);
        } catch (err) {
          setError(`Failed installing ${cli.name}: ${String(err)}`);
        }
      }
    }
    setInstallingId(null);
    await onRefreshEnv();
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

  const allInstalled = env ? env.clis.every((c) => c.installed) : false;
  const missingCount = env ? env.clis.filter((c) => !c.installed).length : 4;

  return (
    <div className="stroke-canvas stroke-hero-aurora stroke-grain flex h-screen w-screen items-center justify-center overflow-y-auto p-6">
      <div className="relative z-10 w-full max-w-2xl rounded-2xl stroke-surface-card p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <StrokeLogo size="md" />
            <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Set up your multi-agent game-dev studio
            </h1>
            <p className="text-sm text-[var(--stroke-ink-muted)] max-w-lg">
              Stroke configures Freebuff, OpenCode, Freepi, and Kilo locally, pre-loads all 403 game-dev skills,
              wires one shared MCP registry, and starts your offline A2A peer hub automatically.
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
        <div className="mt-6 flex items-center justify-between rounded-xl border border-[var(--stroke-border)] bg-zinc-50/70 px-4 py-3 dark:bg-white/[0.025]">
          <div className="flex items-center gap-3">
            {env?.nodeInstalled ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            )}
            <div className="text-xs">
              <div className="font-medium text-zinc-900 dark:text-zinc-100">
                Node.js Runtime {env?.nodeVersion ? `(${env.nodeVersion})` : ""}
              </div>
              <div className="text-[var(--stroke-ink-muted)]">
                {env?.nodeInstalled
                  ? `npm ${env.npmVersion ?? "ready"} · ${env.os}/${env.arch}`
                  : "Required to install the 4 CLIs and run the bundled A2A Hub."}
              </div>
            </div>
          </div>
          {!env?.nodeInstalled && (
            <button
              type="button"
              onClick={() => void openUrl("https://nodejs.org")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <span>Install Node</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* 4 CLI Cards */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {(env?.clis ?? []).map((cli) => {
            const busy = installingId === cli.id;
            return (
              <div
                key={cli.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--stroke-border)] bg-white/80 p-3.5 dark:bg-zinc-900/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-950 dark:text-white">{cli.name}</span>
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                        {cli.npmPackage}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[var(--stroke-ink-muted)]">{cli.role}</p>
                  </div>
                  {cli.installed ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                      <CheckCircle2 className="h-3 w-3" />
                      Ready
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !env?.nodeInstalled || installingId !== null}
                      onClick={() => void installOne(cli.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--stroke-border)] px-2.5 py-1 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer shrink-0"
                    >
                      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
                      <span>{busy ? "Installing" : "Install"}</span>
                    </button>
                  )}
                </div>
                {cli.version && (
                  <div className="font-mono text-[10px] text-[var(--stroke-ink-muted)] truncate">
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
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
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
            <span>{showLogs ? "Hide setup output" : `Show setup output (${logs.length})`}</span>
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
            {allInstalled
              ? "All 4 CLIs detected. Ready to sync skills, MCPs & A2A Hub."
              : `${missingCount} CLI${missingCount === 1 ? "" : "s"} not installed yet (you can also install later).`}
          </div>
          <div className="flex items-center gap-2">
            {!allInstalled && env?.nodeInstalled && (
              <button
                type="button"
                disabled={installingId !== null || bootstrapping}
                onClick={() => void installAllMissing()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                {installingId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                <span>Install All Missing</span>
              </button>
            )}
            <button
              type="button"
              disabled={bootstrapping || installingId !== null}
              onClick={() => void finishSetup()}
              className="stroke-primary-gradient inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {bootstrapping ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
              <span>{bootstrapping ? "Preparing Studio…" : "Sync Skills, MCP & Launch"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
