import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  RefreshCw,
  Rocket,
  Terminal,
  Volume2,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { strokeApi } from "../lib/tauri";
import type { AgentId, ApiKeysStatus, InstallLogEvent, RuntimeEnvironment } from "../types/stroke";
import StrokeLogo from "./StrokeLogo";

interface SetupWizardProps {
  env: RuntimeEnvironment | null;
  apiKeysStatus: ApiKeysStatus | null;
  upgradingNode: boolean;
  onUpgradeNode: () => Promise<void>;
  onRefreshEnv: () => Promise<void>;
  onSaveApiKeys: (input: { falApiKey?: string; elevenlabsApiKey?: string }) => Promise<void>;
  onOpenCliOauth: (agentId: AgentId) => Promise<void>;
  onMarkOauthDone: (agentId: AgentId) => Promise<void>;
  onComplete: () => Promise<void>;
}

export default function SetupWizard({
  env,
  apiKeysStatus,
  upgradingNode,
  onUpgradeNode,
  onRefreshEnv,
  onSaveApiKeys,
  onOpenCliOauth,
  onMarkOauthDone,
  onComplete,
}: SetupWizardProps) {
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [oauthStarted, setOauthStarted] = useState<Record<string, boolean>>({});
  const [bootstrapping, setBootstrapping] = useState(false);
  const [logs, setLogs] = useState<InstallLogEvent[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Media API keys (optional) — injected into all 4 CLIs as FAL_KEY & ELEVENLABS_API_KEY
  const [falKey, setFalKey] = useState("");
  const [elevenlabsKey, setElevenlabsKey] = useState("");
  const [showFalKey, setShowFalKey] = useState(false);
  const [showElevenlabsKey, setShowElevenlabsKey] = useState(false);
  const [savingKeys, setSavingKeys] = useState(false);
  const [keysSavedNote, setKeysSavedNote] = useState<string | null>(null);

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
      // Automatically open brand-new OAuth sign-in window so the CLI actually works
      setOauthStarted((prev) => ({ ...prev, [cliId]: true }));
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

  const persistTypedKeysIfAny = async (explicit = false) => {
    const payload: { falApiKey?: string; elevenlabsApiKey?: string } = {};
    if (falKey.trim()) payload.falApiKey = falKey.trim();
    if (elevenlabsKey.trim()) payload.elevenlabsApiKey = elevenlabsKey.trim();
    if (payload.falApiKey === undefined && payload.elevenlabsApiKey === undefined) {
      if (explicit) setKeysSavedNote("Enter a fal.ai or ElevenLabs key first.");
      return;
    }
    setSavingKeys(true);
    setKeysSavedNote(null);
    try {
      await onSaveApiKeys(payload);
      setFalKey("");
      setElevenlabsKey("");
      setKeysSavedNote("Saved locally (0600) and wired into all 4 CLIs.");
    } catch (err) {
      setError(String(err));
    } finally {
      setSavingKeys(false);
    }
  };

  const finishSetup = async () => {
    setError(null);
    setBootstrapping(true);
    setShowLogs(true);
    try {
      await persistTypedKeysIfAny(false);
      await strokeApi.bootstrapStroke();
      await onComplete();
    } catch (err) {
      setError(String(err));
    } finally {
      setBootstrapping(false);
    }
  };

  const freebuff = env?.clis.find((c) => c.id === "freebuff");
  const freebuffInstalled = Boolean(freebuff?.installed);
  const freebuffReady = Boolean(freebuff?.installed && freebuff?.authenticated);
  const allInstalled = env ? env.clis.every((c) => c.installed) : false;
  const canAutoUpgradeNode = Boolean(env?.brewInstalled || env?.wingetInstalled);

  return (
    <div className="stroke-canvas stroke-hero-aurora stroke-grain flex h-screen w-screen items-center justify-center overflow-hidden p-6">
      <div className="stroke-scrollbar relative z-10 max-h-[calc(100vh-3rem)] w-full max-w-2xl overflow-y-auto rounded-2xl stroke-surface-card p-8">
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
                  ? `npm ${env.npmVersion ?? "ready"} · ${env.nodeIsLatestLts ? "Node 24+ LTS" : "Meets 22.15+ min"}${env.nodePath ? ` · ${env.nodePath}` : ""}`
                  : env?.nodeInstalled
                    ? `Freepi requires Node.js 22.15+ (found ${env.nodeVersion}).`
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
                  {cli.installed && cli.authenticated ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        Ready
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOauthStarted((prev) => ({ ...prev, [cli.id]: true }));
                          void onOpenCliOauth(cli.id);
                        }}
                        className="rounded-md border border-[var(--stroke-border)] px-1.5 py-0.5 text-[10px] text-[var(--stroke-ink-muted)] hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        Re-Auth
                      </button>
                    </div>
                  ) : cli.installed ? (
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                        <KeyRound className="h-2.5 w-2.5" />
                        Needs OAuth
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!cli.nodeCompatible}
                          onClick={() => {
                            setOauthStarted((prev) => ({ ...prev, [cli.id]: true }));
                            void onOpenCliOauth(cli.id);
                          }}
                          className="rounded-md border border-indigo-500/40 bg-indigo-500/10 px-2 py-0.5 text-[10.5px] font-medium text-indigo-600 hover:bg-indigo-500/20 disabled:opacity-50 dark:text-indigo-300 cursor-pointer"
                        >
                          {oauthStarted[cli.id] ? "Re-open OAuth" : "Sign In"}
                        </button>
                        {oauthStarted[cli.id] && (
                          <button
                            type="button"
                            onClick={() => void onMarkOauthDone(cli.id)}
                            className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10.5px] font-medium text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            Done
                          </button>
                        )}
                      </div>
                    </div>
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

        {/* Image & Audio API Keys (Optional — shared with all 4 CLIs) */}
        <section
          aria-label="Image and audio API keys"
          className="mt-6 space-y-3 rounded-xl border border-[var(--stroke-border)] bg-zinc-50/70 p-4 dark:bg-white/[0.025]"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-950 dark:text-white">
                <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
                <span>Image & Audio API Keys</span>
                <span className="rounded-full bg-zinc-200/70 px-1.5 py-0.5 text-[9.5px] font-medium text-zinc-600 dark:bg-white/[0.08] dark:text-zinc-300">
                  Optional
                </span>
              </div>
              <p className="text-[11px] text-[var(--stroke-ink-muted)]">
                Saved locally (<code>0600</code>) and injected as <code>FAL_KEY</code> and{" "}
                <code>ELEVENLABS_API_KEY</code> into Freebuff, OpenCode, Freepi, and Kilo so all four CLIs can
                generate images, sound effects, and voice audio.
              </p>
            </div>
            <button
              type="button"
              disabled={savingKeys || (!falKey.trim() && !elevenlabsKey.trim())}
              onClick={() => void persistTypedKeysIfAny(true)}
              className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-[var(--stroke-border)] px-2.5 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-45 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              {savingKeys && <Loader2 className="h-3 w-3 animate-spin" />}
              <span>Save Keys</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            {/* fal.ai */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="setup-fal-key"
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-zinc-900 dark:text-zinc-100"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--stroke-ink-muted)]" />
                  <span>fal.ai API Key</span>
                </label>
                <button
                  type="button"
                  onClick={() => void openUrl("https://fal.ai/dashboard/keys")}
                  className="inline-flex items-center gap-0.5 text-[10.5px] text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                >
                  <span>Get key</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </button>
              </div>
              <div className="relative">
                <input
                  id="setup-fal-key"
                  type={showFalKey ? "text" : "password"}
                  autoComplete="off"
                  value={falKey}
                  onChange={(e) => setFalKey(e.target.value)}
                  placeholder={
                    apiKeysStatus?.hasFalKey
                      ? `Saved (${apiKeysStatus.falKeyMasked})`
                      : "FAL_KEY (images & media)"
                  }
                  className="h-9 w-full rounded-lg border border-[var(--stroke-border)] bg-white pl-3 pr-9 font-mono text-[11.5px] placeholder:text-[var(--stroke-ink-muted)]/80 dark:bg-zinc-950/70"
                />
                <button
                  type="button"
                  onClick={() => setShowFalKey((v) => !v)}
                  aria-label={showFalKey ? "Hide fal.ai API key" : "Show fal.ai API key"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                >
                  {showFalKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="text-[10px] text-[var(--stroke-ink-muted)]">
                {apiKeysStatus?.hasFalKey ? "✓ Configured for all 4 CLIs" : "Images, sprites, textures & video"}
              </div>
            </div>

            {/* ElevenLabs */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="setup-elevenlabs-key"
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-zinc-900 dark:text-zinc-100"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[var(--stroke-ink-muted)]" />
                  <span>ElevenLabs API Key</span>
                </label>
                <button
                  type="button"
                  onClick={() => void openUrl("https://elevenlabs.io/app/settings/api-keys")}
                  className="inline-flex items-center gap-0.5 text-[10.5px] text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                >
                  <span>Get key</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </button>
              </div>
              <div className="relative">
                <input
                  id="setup-elevenlabs-key"
                  type={showElevenlabsKey ? "text" : "password"}
                  autoComplete="off"
                  value={elevenlabsKey}
                  onChange={(e) => setElevenlabsKey(e.target.value)}
                  placeholder={
                    apiKeysStatus?.hasElevenlabsKey
                      ? `Saved (${apiKeysStatus.elevenlabsKeyMasked})`
                      : "ELEVENLABS_API_KEY (SFX & voice)"
                  }
                  className="h-9 w-full rounded-lg border border-[var(--stroke-border)] bg-white pl-3 pr-9 font-mono text-[11.5px] placeholder:text-[var(--stroke-ink-muted)]/80 dark:bg-zinc-950/70"
                />
                <button
                  type="button"
                  onClick={() => setShowElevenlabsKey((v) => !v)}
                  aria-label={
                    showElevenlabsKey ? "Hide ElevenLabs API key" : "Show ElevenLabs API key"
                  }
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                >
                  {showElevenlabsKey ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <div className="text-[10px] text-[var(--stroke-ink-muted)]">
                {apiKeysStatus?.hasElevenlabsKey
                  ? "✓ Configured for all 4 CLIs"
                  : "Sound effects, music & character voices"}
              </div>
            </div>
          </div>

          {keysSavedNote && (
            <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              {keysSavedNote}
            </div>
          )}
        </section>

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
                ? "Freebuff signed in. Ready to launch Stroke."
                : "Freebuff ready. Other agents can be signed in anytime inside Settings."
              : freebuffInstalled
                ? "Click Sign In on Freebuff to finish fresh OAuth, then click Done."
                : "Install Freebuff and complete brand-new OAuth to launch Stroke."}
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
