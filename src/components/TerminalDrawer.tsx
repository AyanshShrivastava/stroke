import { ExternalLink, Plus, TerminalSquare, Trash2, X } from "lucide-react";
import type { AgentId, PtySessionInfo } from "../types/stroke";
import TerminalView from "./TerminalView";

interface TerminalDrawerProps {
  open: boolean;
  onClose: () => void;
  sessions: PtySessionInfo[];
  activePtyId: string | null;
  onSelectPty: (id: string) => void;
  onSpawnAgent: (agentId: AgentId) => Promise<void>;
  onSpawnShell: () => Promise<void>;
  onKillPty: (id: string) => Promise<void>;
  onPopOut: (session: PtySessionInfo) => Promise<void>;
  darkMode: boolean;
}

export default function TerminalDrawer({
  open,
  onClose,
  sessions,
  activePtyId,
  onSelectPty,
  onSpawnAgent,
  onSpawnShell,
  onKillPty,
  onPopOut,
  darkMode,
}: TerminalDrawerProps) {
  if (!open) return null;

  const active = sessions.find((s) => s.id === activePtyId) ?? sessions[0] ?? null;

  return (
    <section
      aria-label="Live terminals and CLI windows"
      className="flex h-[320px] shrink-0 flex-col border-t border-[var(--stroke-border)] bg-[#fbfaf7] dark:bg-[#0c0c0f]"
    >
      {/* Tab Strip */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[var(--stroke-border)] px-3">
        <div className="stroke-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {sessions.length === 0 ? (
            <span className="flex items-center gap-1.5 px-2 text-[11px] text-[var(--stroke-ink-muted)]">
              <TerminalSquare className="h-3.5 w-3.5" />
              No live terminals
            </span>
          ) : (
            sessions.map((s) => {
              const selected = active?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectPty(s.id)}
                  className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium cursor-pointer ${
                    selected
                      ? "bg-zinc-900 text-white dark:bg-white/12 dark:text-white"
                      : "text-[var(--stroke-ink-muted)] hover:bg-zinc-200/70 dark:hover:bg-white/[0.05]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      s.running ? "bg-emerald-500" : "bg-zinc-500"
                    }`}
                  />
                  <span>{s.title}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void onSpawnShell()}
            title="New shell terminal"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--stroke-border)] px-2 text-[11px] font-medium hover:bg-zinc-200/70 dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>Shell</span>
          </button>
          {active && (
            <>
              <button
                type="button"
                onClick={() => void onPopOut(active)}
                title="Open in separate native window"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--stroke-border)] px-2 text-[11px] font-medium hover:bg-zinc-200/70 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Pop Out</span>
              </button>
              <button
                type="button"
                onClick={() => void onKillPty(active.id)}
                title="Close terminal session"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--stroke-ink-muted)] hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Collapse terminal drawer"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--stroke-ink-muted)] hover:bg-zinc-200/70 dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Terminal Body */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {active ? (
          <TerminalView ptyId={active.id} darkMode={darkMode} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-xs text-[var(--stroke-ink-muted)]">
              Launch any CLI in its own live PTY or pop it out into a separate native window.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {(["freebuff", "opencode", "freepi", "kilo"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => void onSpawnAgent(id)}
                  className="rounded-lg border border-[var(--stroke-border)] px-3 py-1.5 text-xs font-medium capitalize hover:bg-zinc-200/70 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  Launch {id}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
