import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Blocks,
  Box,
  Check,
  Copy,
  ExternalLink,
  Gamepad2,
  Loader2,
  Network,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Users,
  Wand2,
} from "lucide-react";
import type {
  A2ASnapshot,
  ChatMessage,
  RoutingMode,
  SkillSummary,
} from "../types/stroke";
import { effectiveRoutingLabel } from "../lib/router";

interface UnifiedChatViewProps {
  messages: ChatMessage[];
  skills: SkillSummary[];
  a2aSnapshot: A2ASnapshot | null;
  routingMode: RoutingMode;
  prefillText: string | null;
  onClearPrefill: () => void;
  onChangeRoutingMode: (mode: RoutingMode) => void;
  onSend: (prompt: string) => Promise<void>;
  onOpenSwarm: () => void;
  onOpenFreebuffTerminal: () => void;
  onOpenSkills: () => void;
  sending: boolean;
  error: string | null;
}

const STARTER_CARDS = [
  {
    icon: Gamepad2,
    title: "Roblox Combat System",
    prompt:
      "Build a Roblox R15 sword combat system with hitbox validation, server-authoritative remotes, hit-stop VFX, and animation hooks.",
  },
  {
    icon: Box,
    title: "Blender Game Asset",
    prompt:
      "Create a stylized low-poly sci-fi sword asset pipeline in Blender with clean UVs, LODs, UCX collision proxy, and Roblox export settings.",
  },
  {
    icon: Wand2,
    title: "Game UI & HUD Kit",
    prompt:
      "Design a sleek game inventory and shop HUD with mobile touch targets, clear rarity hierarchy, and responsive animations.",
  },
  {
    icon: ShieldCheck,
    title: "Security & Perf Audit",
    prompt:
      "Audit my game's RemoteEvents, DataStore session locking, and frame-rate hotspots for exploit and lag issues.",
  },
];

export default function UnifiedChatView({
  messages,
  skills,
  a2aSnapshot,
  routingMode,
  prefillText,
  onClearPrefill,
  onChangeRoutingMode,
  onSend,
  onOpenSwarm,
  onOpenFreebuffTerminal,
  onOpenSkills,
  sending,
  error,
}: UnifiedChatViewProps) {
  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dismissedMention, setDismissedMention] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefillText) {
      setInput((prev) => (prev.trim() ? `${prev.trim()} ${prefillText}` : prefillText));
      onClearPrefill();
      textareaRef.current?.focus();
    }
  }, [prefillText, onClearPrefill]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const mentionQuery = useMemo(() => {
    if (dismissedMention) return null;
    const m = input.match(/(?:^|\s)@([a-zA-Z0-9._-]*)$/);
    return m ? m[1].toLowerCase() : null;
  }, [input, dismissedMention]);

  const matchingSkills = useMemo(() => {
    if (mentionQuery === null) return [];
    return skills
      .filter(
        (s) =>
          s.id.toLowerCase().includes(mentionQuery) ||
          s.category.toLowerCase().includes(mentionQuery)
      )
      .slice(0, 6);
  }, [mentionQuery, skills]);

  const insertSkillMention = (skillId: string) => {
    setInput((prev) => prev.replace(/@[a-zA-Z0-9._-]*$/, `@${skillId} `));
    setDismissedMention(false);
    textareaRef.current?.focus();
  };

  const handleSubmit = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || sending) return;
    setInput("");
    setDismissedMention(false);
    await onSend(text);
  };

  const copyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1400);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const activeTeamTasks = a2aSnapshot
    ? a2aSnapshot.stats.inProgressTasks + a2aSnapshot.stats.openTasks + a2aSnapshot.stats.needsReviewTasks
    : 0;

  return (
    <div className="stroke-hero-aurora stroke-grain relative flex h-full flex-col overflow-hidden">
      {/* Subtle Top Bar */}
      <header className="relative z-10 flex h-14 shrink-0 items-center justify-between border-b border-[var(--stroke-border)] px-5">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
            Studio
          </span>
          <span className="rounded-full border border-[var(--stroke-border)] bg-white/70 px-2.5 py-0.5 text-[11px] font-medium text-[var(--stroke-ink-muted)] dark:bg-white/[0.04]">
            {effectiveRoutingLabel(routingMode)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {activeTeamTasks > 0 && (
            <button
              type="button"
              onClick={onOpenSwarm}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Team working · {activeTeamTasks} tasks</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenFreebuffTerminal}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/[0.05] cursor-pointer"
          >
            <TerminalSquare className="h-3.5 w-3.5" />
            <span>Live Session</span>
          </button>
        </div>
      </header>

      {/* Messages or Hero Empty State */}
      <div className="stroke-scrollbar relative z-10 flex-1 overflow-y-auto px-6 py-8">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center pt-10 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--stroke-border)] bg-white/80 px-3 py-1 text-[11px] font-medium text-[var(--stroke-ink-muted)] dark:bg-white/[0.04]">
              <Sparkles className="h-3 w-3 text-indigo-400" />
              <span>4 agents ready · {skills.length} game-dev skills loaded</span>
            </div>

            <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-[44px] sm:leading-[1.08]">
              Build your next game{" "}
              <span className="stroke-gradient-text">with four agents.</span>
            </h1>

            <p className="mt-3 max-w-lg text-sm leading-relaxed text-[var(--stroke-ink-muted)]">
              Ask anything simply — Freebuff answers right away. Give it a real build, and Stroke quietly spins up your
              A2A team across OpenCode, Freepi, and Kilo.
            </p>

            <div className="mt-8 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 text-left">
              {STARTER_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => void handleSubmit(card.prompt)}
                    className="stroke-surface-card group flex items-start gap-3 rounded-xl p-3.5 text-left hover:scale-[1.01] cursor-pointer"
                  >
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-800 dark:bg-white/[0.06] dark:text-zinc-200">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-zinc-950 dark:text-white">
                        {card.title}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[11px] leading-relaxed text-[var(--stroke-ink-muted)]">
                        {card.prompt}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`group flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`relative max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-zinc-900 text-white dark:bg-white/10 dark:text-zinc-100"
                      : "stroke-surface-card text-zinc-900 dark:text-zinc-100"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-zinc-950 dark:text-white">
                          {msg.escalated ? "Stroke Team" : "Freebuff"}
                        </span>
                        {msg.escalated && (
                          <button
                            type="button"
                            onClick={onOpenSwarm}
                            className="inline-flex items-center gap-1 rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10px] font-medium text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-300 cursor-pointer"
                          >
                            <Network className="h-3 w-3" />
                            <span>Swarm active · Open Board</span>
                          </button>
                        )}
                        {msg.pending && (
                          <span className="stroke-shimmer-text text-[11px]">working…</span>
                        )}
                      </div>
                      {!msg.pending && (
                        <button
                          type="button"
                          onClick={() => void copyMessage(msg.id, msg.text)}
                          aria-label="Copy message"
                          className="rounded p-1 text-[var(--stroke-ink-muted)] opacity-0 group-hover:opacity-100 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap break-words">{msg.text}</div>

                  {msg.authRequired && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={onOpenFreebuffTerminal}
                        className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Freebuff Sign-In</span>
                      </button>
                    </div>
                  )}

                  {msg.skillsMentioned && msg.skillsMentioned.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.skillsMentioned.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-[10px]"
                        >
                          @{s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Floating Mist Composer */}
      <div className="relative z-20 shrink-0 px-6 pb-5 pt-2">
        <div className="mx-auto max-w-3xl">
          {error && (
            <div
              role="alert"
              className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* @skill Autocomplete Popover */}
          {matchingSkills.length > 0 && (
            <div
              role="listbox"
              aria-label="Matching skills"
              className="mb-2 overflow-hidden rounded-xl border border-[var(--stroke-border)] bg-white p-1 shadow-xl dark:bg-[#141418]"
            >
              {matchingSkills.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => insertSkillMention(s.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Blocks className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    <span className="font-mono font-medium truncate text-zinc-900 dark:text-zinc-100">
                      @{s.id}
                    </span>
                  </span>
                  <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                    {s.category}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="stroke-composer-shell p-3">
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setDismissedMention(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setDismissedMention(true);
                  return;
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder="Ask a question or describe a game feature to build… (type @ for skills)"
              aria-label="Prompt composer"
              className="w-full resize-none bg-transparent px-1.5 py-1 text-sm text-zinc-950 placeholder:text-[var(--stroke-ink-muted)] focus:outline-none dark:text-zinc-100"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--stroke-border)] pt-2.5">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: "auto", label: "Auto", icon: Sparkles },
                    { id: "solo", label: "Solo", icon: TerminalSquare },
                    { id: "team", label: "Team (A2A)", icon: Users },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = routingMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeRoutingMode(m.id)}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium cursor-pointer ${
                        active
                          ? "bg-zinc-900 text-white dark:bg-white/15 dark:text-white"
                          : "text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/[0.05] dark:hover:text-zinc-200"
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={onOpenSkills}
                  className="ml-1 inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/[0.05] dark:hover:text-zinc-200 cursor-pointer"
                >
                  <Blocks className="h-3 w-3" />
                  <span>{skills.length} skills</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!input.trim() || sending}
                onClick={() => void handleSubmit()}
                aria-label="Send request"
                className="stroke-primary-gradient inline-flex h-8 w-8 items-center justify-center rounded-xl disabled:opacity-40 cursor-pointer"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
