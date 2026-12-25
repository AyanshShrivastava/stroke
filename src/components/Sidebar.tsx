import {
  Blocks,
  Bot,
  Command,
  FolderOpen,
  MessageSquare,
  Moon,
  Network,
  Plug,
  Settings,
  Sun,
  TerminalSquare,
} from "lucide-react";
import type { A2AStatus, AppView } from "../types/stroke";
import StrokeLogo from "./StrokeLogo";

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  skillCount: number;
  runningPtyCount: number;
  a2aStatus: A2AStatus | null;
  activeTaskCount: number;
  workspaceDir: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onPickWorkspace: () => void;
  onToggleTerminals: () => void;
  onOpenCommandPalette: () => void;
  terminalOpen: boolean;
}

export default function Sidebar({
  activeView,
  onSelectView,
  skillCount,
  runningPtyCount,
  a2aStatus,
  activeTaskCount,
  workspaceDir,
  darkMode,
  onToggleDarkMode,
  onPickWorkspace,
  onToggleTerminals,
  onOpenCommandPalette,
  terminalOpen,
}: SidebarProps) {
  const folderName = workspaceDir.split(/[/\\]/).filter(Boolean).pop() || "Workspace";

  const navItems: {
    id: AppView;
    label: string;
    icon: typeof MessageSquare;
    badge?: string | number;
    dot?: "green" | "muted";
  }[] = [
    { id: "chat", label: "Studio", icon: MessageSquare },
    {
      id: "swarm",
      label: "Swarm Board",
      icon: Network,
      badge: activeTaskCount > 0 ? activeTaskCount : undefined,
      dot: a2aStatus?.running ? "green" : "muted",
    },
    {
      id: "agents",
      label: "Agents",
      icon: Bot,
      badge: runningPtyCount > 0 ? runningPtyCount : undefined,
    },
    {
      id: "skills",
      label: "Skills Vault",
      icon: Blocks,
      badge: skillCount > 0 ? skillCount : undefined,
    },
    { id: "mcp", label: "MCP Hub", icon: Plug },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <aside
      aria-label="Primary navigation"
      className="flex h-full w-[236px] shrink-0 flex-col border-r border-[var(--stroke-border)] bg-white/75 dark:bg-[#0d0d11]/90 backdrop-blur-md"
    >
      {/* Top Brand Bar */}
      <div className="flex h-14 items-center justify-between px-4">
        <StrokeLogo size="sm" />
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette (Cmd+K)"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--stroke-border)] px-2 text-[11px] font-medium text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800/80 dark:hover:text-white cursor-pointer"
        >
          <Command className="h-3 w-3" aria-hidden="true" />
          <span>K</span>
        </button>
      </div>

      {/* Workspace Selector */}
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={onPickWorkspace}
          title={workspaceDir}
          className="flex w-full items-center gap-2 rounded-lg border border-[var(--stroke-border)] bg-zinc-50/80 px-2.5 py-2 text-left text-xs hover:bg-zinc-100 dark:bg-zinc-900/60 dark:hover:bg-zinc-800/70 cursor-pointer"
        >
          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--stroke-ink-muted)]" aria-hidden="true" />
          <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">{folderName}</span>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 px-2.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={active ? "page" : undefined}
              className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium cursor-pointer ${
                active
                  ? "bg-zinc-900 text-white dark:bg-white/10 dark:text-white shadow-sm"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="flex items-center gap-1.5">
                {item.dot === "green" && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                    aria-label="A2A online"
                  />
                )}
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono leading-none ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Controls */}
      <div className="space-y-1.5 border-t border-[var(--stroke-border)] p-3">
        <button
          type="button"
          onClick={onToggleTerminals}
          className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer ${
            terminalOpen
              ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
              : "border-[var(--stroke-border)] text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/[0.05]"
          }`}
        >
          <span className="flex items-center gap-2">
            <TerminalSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Terminals</span>
          </span>
          <span className="font-mono text-[10px] text-[var(--stroke-ink-muted)]">
            {runningPtyCount > 0 ? `${runningPtyCount} live` : "⌘`"}
          </span>
        </button>

        <div className="flex items-center justify-between px-1 pt-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--stroke-ink-muted)]">
            <span
              className={`h-2 w-2 rounded-full ${
                a2aStatus?.running ? "bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"
              }`}
              aria-hidden="true"
            />
            <span>{a2aStatus?.running ? "Team hub ready" : "Standby"}</span>
          </div>
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-white/[0.06] dark:hover:text-white cursor-pointer"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
