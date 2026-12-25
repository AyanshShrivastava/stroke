import { useEffect, useMemo, useState } from "react";
import {
  Blocks,
  Bot,
  MessageSquare,
  Network,
  Plug,
  Search,
  Settings,
  TerminalSquare,
  X,
} from "lucide-react";
import type { AgentId, AppView, SkillSummary } from "../types/stroke";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  skills: SkillSummary[];
  onNavigate: (view: AppView) => void;
  onLaunchAgent: (agentId: AgentId, popOut: boolean) => void;
  onUseSkill: (skillId: string) => void;
  onToggleTerminals: () => void;
}

export default function CommandPalette({
  open,
  onClose,
  skills,
  onNavigate,
  onLaunchAgent,
  onUseSkill,
  onToggleTerminals,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const actions: { id: string; label: string; group: string; icon: typeof MessageSquare; run: () => void }[] = [
      { id: "nav-chat", label: "Go to Studio", group: "Navigation", icon: MessageSquare, run: () => onNavigate("chat") },
      { id: "nav-swarm", label: "Go to Swarm Board", group: "Navigation", icon: Network, run: () => onNavigate("swarm") },
      { id: "nav-agents", label: "Go to Agents", group: "Navigation", icon: Bot, run: () => onNavigate("agents") },
      { id: "nav-skills", label: "Go to Skills Vault", group: "Navigation", icon: Blocks, run: () => onNavigate("skills") },
      { id: "nav-mcp", label: "Go to Unified MCP Hub", group: "Navigation", icon: Plug, run: () => onNavigate("mcp") },
      { id: "nav-settings", label: "Go to Settings", group: "Navigation", icon: Settings, run: () => onNavigate("settings") },
      { id: "term-toggle", label: "Toggle Terminal Drawer", group: "Terminals", icon: TerminalSquare, run: onToggleTerminals },
      ...(["freebuff", "opencode", "freepi", "kilo"] as const).map((id) => ({
        id: `pop-${id}`,
        label: `Pop Out ${id.charAt(0).toUpperCase() + id.slice(1)} Window`,
        group: "CLI Windows",
        icon: TerminalSquare,
        run: () => onLaunchAgent(id, true),
      })),
    ];

    const q = query.trim().toLowerCase();
    const matchedActions = q
      ? actions.filter((a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q))
      : actions;

    const matchedSkills = q
      ? skills
          .filter((s) => s.id.toLowerCase().includes(q) || s.category.toLowerCase().includes(q))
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
  }, [query, skills, onNavigate, onLaunchAgent, onUseSkill, onToggleTerminals]);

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
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 pt-[14vh] px-4 backdrop-blur-sm"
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
            placeholder="Jump to view, pop out CLI window, or search 403 skills…"
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="stroke-scrollbar max-h-[340px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--stroke-ink-muted)]">No matching commands.</div>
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
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--stroke-ink-muted)]" />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="shrink-0 text-[10px] text-[var(--stroke-ink-muted)]">{item.group}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
