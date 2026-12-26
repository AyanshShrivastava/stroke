import { useEffect, useMemo, useState } from "react";
import {
  Blocks,
  Bot,
  Download,
  Info,
  MessageSquarePlus,
  Network,
  Plug,
  Search,
  Settings,
  TerminalSquare,
  X,
} from "lucide-react";
import type { AgentId, SettingsTab, SkillSummary } from "../types/stroke";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  skills: SkillSummary[];
  onNewChat: () => void;
  onOpenSettings: (tab: SettingsTab) => void;
  onLaunchAgent: (agentId: AgentId, popOut: boolean) => void;
  onUseSkill: (skillId: string) => void;
  onToggleTerminals: () => void;
}

export default function CommandPalette({
  open,
  onClose,
  skills,
  onNewChat,
  onOpenSettings,
  onLaunchAgent,
  onUseSkill,
  onToggleTerminals,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const actions: {
      id: string;
      label: string;
      group: string;
      icon: typeof Settings;
      run: () => void;
    }[] = [
      { id: "new-chat", label: "New Chat", group: "Studio", icon: MessageSquarePlus, run: onNewChat },
      { id: "set-general", label: "Settings · General & Node.js", group: "Settings", icon: Settings, run: () => onOpenSettings("general") },
      { id: "set-agents", label: "Settings · Agents & OAuth", group: "Settings", icon: Bot, run: () => onOpenSettings("agents") },
      { id: "set-skills", label: "Settings · Skills Vault", group: "Settings", icon: Blocks, run: () => onOpenSettings("skills") },
      { id: "set-mcp", label: "Settings · MCP Hub", group: "Settings", icon: Plug, run: () => onOpenSettings("mcp") },
      { id: "set-swarm", label: "Settings · Swarm / A2A Board", group: "Settings", icon: Network, run: () => onOpenSettings("swarm") },
      { id: "set-terminals", label: "Settings · Terminals", group: "Settings", icon: TerminalSquare, run: () => onOpenSettings("terminals") },
      { id: "set-updates", label: "Settings · Updates", group: "Settings", icon: Download, run: () => onOpenSettings("updates") },
      { id: "set-about", label: "Settings · About Developer", group: "Settings", icon: Info, run: () => onOpenSettings("about") },
      { id: "term-toggle", label: "Toggle Terminal Drawer", group: "Terminals", icon: TerminalSquare, run: onToggleTerminals },
      ...(["freebuff", "opencode", "freepi", "kilo"] as const).map((id) => ({
        id: `pop-${id}`,
        label: `Open ${id.charAt(0).toUpperCase() + id.slice(1)} Window`,
        group: "CLI Windows",
        icon: TerminalSquare,
        run: () => onLaunchAgent(id, true),
      })),
    ];

    const q = query.trim().toLowerCase();
    const matchedActions = q
      ? actions.filter(
          (a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
        )
      : actions;

    const matchedSkills = q
      ? skills
          .filter(
            (s) =>
              s.id.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
          )
          .slice(0, 8)
          .map((s) => ({
            id: `skill-${s.id}`,
            label: `Use @${s.id} (${s.category})`,
            group: "Skills",
            icon: Blocks,
            run: () => onUseSkill(s.id),
          }))
      : [];

    return [...matchedActions, ...matchedSkills];
  }, [query, skills, onNewChat, onOpenSettings, onLaunchAgent, onUseSkill, onToggleTerminals]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[14vh] backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl stroke-surface-card"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--stroke-border)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--stroke-ink-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search settings, agents, CLI windows, or 403 skills…"
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="stroke-scrollbar max-h-[340px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--stroke-ink-muted)]">
              No matching commands.
            </div>
          ) : (
            items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.run();
                    onClose();
                    setQuery("");
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--stroke-ink-muted)]" />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="shrink-0 text-[10px] text-[var(--stroke-ink-muted)]">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
