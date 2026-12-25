import { useState } from "react";
import { Download, FolderOpen, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { strokeApi } from "../lib/tauri";
import type { A2AStatus, StrokeSettings } from "../types/stroke";

interface SettingsViewProps {
  settings: StrokeSettings;
  a2aStatus: A2AStatus | null;
  onSave: (next: StrokeSettings) => Promise<void>;
  onPickWorkspace: () => Promise<void>;
  onReopenSetup: () => void;
  onRefreshA2a: () => Promise<void>;
}

export default function SettingsView({
  settings,
  a2aStatus,
  onSave,
  onPickWorkspace,
  onReopenSetup,
  onRefreshA2a,
}: SettingsViewProps) {
  const [updatingA2a, setUpdatingA2a] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const updateA2a = async () => {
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

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--stroke-border)] px-5">
        <h1 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
          Settings
        </h1>
      </header>

      <div className="stroke-scrollbar flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl space-y-5">
          {notice && (
            <div className="rounded-xl border border-[var(--stroke-border)] bg-indigo-500/10 px-4 py-2.5 text-xs text-indigo-700 dark:text-indigo-300">
              {notice}
            </div>
          )}

          {/* Workspace */}
          <section className="stroke-surface-card space-y-3 rounded-2xl p-5">
            <h2 className="font-display text-sm font-semibold">Workspace & Routing</h2>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium">Active project folder</div>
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
                <div className="text-xs font-medium">Default request routing</div>
                <div className="text-[11px] text-[var(--stroke-ink-muted)]">
                  Auto sends to Freebuff first and quietly escalates complex work to A2A.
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
                  Warm ivory daylight or calm obsidian dark mode.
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
          </section>

          {/* A2A Hub */}
          <section className="stroke-surface-card space-y-3 rounded-2xl p-5">
            <h2 className="font-display text-sm font-semibold">A2A Collaboration Hub</h2>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium">Local port</div>
                <div className="text-[11px] text-[var(--stroke-ink-muted)]">
                  Defaults to 4310 (keeps 8501 free for Roblox Animation Previewer).
                </div>
              </div>
              <input
                type="number"
                value={settings.a2aPort}
                onChange={(e) =>
                  void onSave({ ...settings, a2aPort: Number(e.target.value) || 4310 })
                }
                className="w-24 rounded-lg border border-[var(--stroke-border)] bg-transparent px-2.5 py-1.5 font-mono text-xs"
              />
            </div>

            <label className="flex items-center justify-between gap-3 border-t border-[var(--stroke-border)] pt-3 text-xs">
              <span>Auto-start A2A Hub during setup</span>
              <input
                type="checkbox"
                checked={settings.autoStartA2a}
                onChange={(e) => void onSave({ ...settings, autoStartA2a: e.target.checked })}
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-xs">
              <span>Auto-register A2A MCP across all 4 CLIs</span>
              <input
                type="checkbox"
                checked={settings.autoSyncA2aMcp}
                onChange={(e) => void onSave({ ...settings, autoSyncA2aMcp: e.target.checked })}
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--stroke-border)] pt-3">
              <div className="font-mono text-[10px] text-[var(--stroke-ink-muted)]">
                {a2aStatus?.installDir ?? "Vendored A2A Hub"}
              </div>
              <button
                type="button"
                disabled={updatingA2a}
                onClick={() => void updateA2a()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                {updatingA2a ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                <span>Update A2A from GitHub</span>
              </button>
            </div>
          </section>

          {/* Maintenance & Downloads */}
          <section className="stroke-surface-card space-y-3 rounded-2xl p-5">
            <h2 className="font-display text-sm font-semibold">Setup & Desktop Releases</h2>
            <p className="text-xs text-[var(--stroke-ink-muted)]">
              Stroke ships strictly as native desktop installers — macOS (.dmg), Windows (.exe / .msi), and Linux
              (.AppImage / .deb / .rpm). No CLI or web app.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onReopenSetup}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Re-run Setup Wizard</span>
              </button>
              <button
                type="button"
                onClick={() => void openUrl("https://github.com/AyanshShrivastava/stroke/releases/latest")}
                className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Latest Releases (.dmg / .exe / Linux)</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
