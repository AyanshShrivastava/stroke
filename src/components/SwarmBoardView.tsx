import { useEffect, useMemo, useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  GitBranch,
  Lock,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Square,
  X,
} from "lucide-react";
import type { A2ASnapshot, A2AStatus, BoardTask, PeerAgent } from "../types/stroke";
import { formatRelativeTime } from "../lib/router";

interface SwarmBoardViewProps {
  status: A2AStatus | null;
  snapshot: A2ASnapshot | null;
  onStartA2a: () => Promise<void>;
  onStopA2a: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onCreateTask: (title: string, description: string, priority: string) => Promise<void>;
  onPostMessage: (body: string, toAgent?: string) => Promise<void>;
  onUpdateGoal: (goal: string) => Promise<void>;
}

const COLUMNS: { id: BoardTask["status"]; label: string; dot: string }[] = [
  { id: "open", label: "Open", dot: "bg-zinc-400" },
  { id: "in_progress", label: "In Progress", dot: "bg-indigo-500" },
  { id: "needs_review", label: "Peer Review", dot: "bg-amber-500" },
  { id: "done", label: "Done", dot: "bg-emerald-500" },
];

const AGENT_STATUS_DOT: Record<string, string> = {
  active: "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.75)]",
  reviewing: "bg-amber-500",
  idle: "border border-zinc-400 dark:border-zinc-500 bg-transparent",
  rate_limited: "bg-red-500",
  offline: "bg-zinc-300 dark:bg-zinc-700",
};

const NODE_DOT_HEX: Record<string, string> = {
  active: "#10b981",
  reviewing: "#f59e0b",
  idle: "#71717a",
  rate_limited: "#ef4444",
  offline: "#52525b",
};

function renderHighlightedMentions(text: string) {
  const parts = text.split(/(@[a-zA-Z0-9_-]+)/g);
  return parts.map((part, idx) =>
    part.startsWith("@") ? (
      <span
        key={idx}
        className="rounded bg-indigo-500/12 px-1 py-0.2 font-mono text-[11px] font-medium text-indigo-600 dark:text-indigo-300"
      >
        {part}
      </span>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

function SwarmGraph({
  agents,
  messages,
}: {
  agents: PeerAgent[];
  messages: A2ASnapshot["recentMessages"];
}) {
  const visible = agents.slice(0, 6);
  const cx = 320;
  const cy = 175;
  const rx = 210;
  const ry = 115;

  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number; agent: PeerAgent }>();
    visible.forEach((agent, i) => {
      const angle = (i / Math.max(1, visible.length)) * Math.PI * 2 - Math.PI / 2;
      map.set(agent.agentId, {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        agent,
      });
    });
    return map;
  }, [visible]);

  const { edges, broadcasts } = useMemo(() => {
    const counts = new Map<string, { from: string; to: string; count: number }>();
    const allCount = new Map<string, number>();
    for (const m of messages) {
      if (m.toAgent && m.toAgent !== "all" && positions.has(m.fromAgent) && positions.has(m.toAgent)) {
        const key = `${m.fromAgent}->${m.toAgent}`;
        const cur = counts.get(key) ?? { from: m.fromAgent, to: m.toAgent, count: 0 };
        cur.count += 1;
        counts.set(key, cur);
      } else if (m.kind === "broadcast" || m.toAgent === "all") {
        allCount.set(m.fromAgent, (allCount.get(m.fromAgent) ?? 0) + 1);
      }
    }
    return { edges: [...counts.values()], broadcasts: allCount };
  }, [messages, positions]);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="stroke-surface-card rounded-2xl p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            Peer Interaction Graph
          </span>
          <span className="font-mono text-[10px] text-[var(--stroke-ink-muted)]">
            {visible.length} peers · {edges.length} direct links
          </span>
        </div>
        <svg
          viewBox="0 0 640 350"
          className="h-[340px] w-full"
          role="img"
          aria-label="Directed @mention interaction graph between peer agents"
        >
          <defs>
            <marker
              id="stroke-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L0,6 L7,3 z" fill="currentColor" opacity="0.55" />
            </marker>
          </defs>

          {edges.map((e) => {
            const a = positions.get(e.from)!;
            const b = positions.get(e.to)!;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 1;
            const ux = dx / dist;
            const uy = dy / dist;
            const x1 = a.x + ux * 58;
            const y1 = a.y + uy * 22;
            const x2 = b.x - ux * 60;
            const y2 = b.y - uy * 22;
            const sw = Math.min(4.5, 1.2 + e.count * 0.7);
            return (
              <g key={`${e.from}-${e.to}`} className="text-zinc-500 dark:text-zinc-400">
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="currentColor"
                  strokeOpacity={0.5}
                  strokeWidth={sw}
                  markerEnd="url(#stroke-arrow)"
                />
                <text
                  x={(x1 + x2) / 2}
                  y={(y1 + y2) / 2 - 6}
                  textAnchor="middle"
                  className="fill-zinc-500 font-mono text-[10px]"
                >
                  {e.count}
                </text>
              </g>
            );
          })}

          {[...positions.values()].map(({ x, y, agent }) => {
            const bc = broadcasts.get(agent.agentId) ?? 0;
            return (
              <g key={agent.agentId} transform={`translate(${x - 62}, ${y - 20})`}>
                <rect
                  width="124"
                  height="40"
                  rx="20"
                  className="fill-white stroke-zinc-300 dark:fill-[#16161c] dark:stroke-white/15"
                  strokeWidth="1.2"
                />
                <circle
                  cx="18"
                  cy="20"
                  r="4.5"
                  fill={NODE_DOT_HEX[agent.status] ?? NODE_DOT_HEX.idle}
                />
                <text
                  x="30"
                  y="24"
                  className="fill-zinc-900 dark:fill-zinc-100 text-[12px] font-semibold"
                >
                  {agent.displayName.slice(0, 12)}
                </text>
                {bc > 0 && (
                  <g transform="translate(88, -10)">
                    <rect width="42" height="16" rx="8" className="fill-zinc-900 dark:fill-indigo-500/80" />
                    <text x="21" y="11" textAnchor="middle" className="fill-white font-mono text-[9px]">
                      @all {bc}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
        {edges.length === 0 && (
          <p className="mt-1 text-center text-[11px] text-[var(--stroke-ink-muted)]">
            Direct edges appear automatically as peers exchange `@mention` messages on A2A Hub.
          </p>
        )}
      </div>
    </div>
  );
}

export default function SwarmBoardView({
  status,
  snapshot,
  onStartA2a,
  onStopA2a,
  onRefresh,
  onCreateTask,
  onPostMessage,
  onUpdateGoal,
}: SwarmBoardViewProps) {
  const [subTab, setSubTab] = useState<"board" | "feed" | "graph" | "decisions">("board");
  const [noteInput, setNoteInput] = useState("");
  const [feedQuery, setFeedQuery] = useState("");
  const [senderFilter, setSenderFilter] = useState<string>("all");
  const [showNewTask, setShowNewTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskPriority, setTaskPriority] = useState("medium");
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowNewTask(false);
        setEditingGoal(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filteredMessages = useMemo(() => {
    if (!snapshot) return [];
    const q = feedQuery.trim().toLowerCase();
    return snapshot.recentMessages.filter((m) => {
      if (senderFilter !== "all" && m.fromAgent !== senderFilter) return false;
      if (!q) return true;
      return (
        m.body.toLowerCase().includes(q) ||
        m.fromAgent.toLowerCase().includes(q) ||
        (m.toAgent ?? "").toLowerCase().includes(q)
      );
    });
  }, [snapshot, feedQuery, senderFilter]);

  const senders = useMemo(() => {
    if (!snapshot) return [];
    return [...new Set(snapshot.recentMessages.map((m) => m.fromAgent))];
  }, [snapshot]);

  const sendNote = async () => {
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    setNoteInput("");
    await onPostMessage(trimmed);
  };

  const submitTask = async () => {
    if (!taskTitle.trim()) return;
    await onCreateTask(taskTitle.trim(), taskDesc.trim(), taskPriority);
    setTaskTitle("");
    setTaskDesc("");
    setShowNewTask(false);
  };

  const saveGoal = async () => {
    if (!goalDraft.trim()) return;
    await onUpdateGoal(goalDraft.trim());
    setEditingGoal(false);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--stroke-border)] px-5">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
            Swarm Board
          </h1>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              status?.running
                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status?.running ? "bg-emerald-500 animate-pulse" : "bg-zinc-400"
              }`}
            />
            {status?.running ? `Live · ${status.baseUrl}` : "A2A Offline"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            aria-label="Refresh swarm board"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--stroke-border)] text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-white/[0.06] dark:hover:text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          {status?.running ? (
            <>
              <button
                type="button"
                onClick={() => setShowNewTask(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.05] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Task</span>
              </button>
              <button
                type="button"
                onClick={() => void onStopA2a()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/[0.05] cursor-pointer"
              >
                <Square className="h-3 w-3" />
                <span>Stop</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void onStartA2a()}
              className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Start A2A Hub</span>
            </button>
          )}
        </div>
      </header>

      {!status?.running || !snapshot ? (
        <div className="flex flex-1 items-center justify-center p-8 text-center">
          <div className="max-w-md space-y-3">
            <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
              Swarm Hub is on standby
            </h2>
            <p className="text-sm text-[var(--stroke-ink-muted)]">
              Stroke starts your local A2A Hub automatically whenever Freebuff escalates a complex task, or start it
              manually to coordinate Freebuff, OpenCode, Freepi, and Kilo right now.
            </p>
            <button
              type="button"
              onClick={() => void onStartA2a()}
              className="stroke-primary-gradient mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Start A2A Hub (port 4310)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Shared Charter & Peer Roster Strip */}
          <div className="shrink-0 space-y-3 border-b border-[var(--stroke-border)] bg-zinc-50/50 px-5 py-3.5 dark:bg-white/[0.015]">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--stroke-ink-muted)]">
                  Shared Goal
                </div>
                {editingGoal ? (
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      value={goalDraft}
                      onChange={(e) => setGoalDraft(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && void saveGoal()}
                      className="flex-1 rounded-lg border border-[var(--stroke-border)] bg-white px-2.5 py-1 text-xs dark:bg-zinc-900"
                    />
                    <button
                      type="button"
                      onClick={() => void saveGoal()}
                      className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-white dark:text-zinc-950 cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingGoal(false)}
                      className="text-xs text-[var(--stroke-ink-muted)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setGoalDraft(snapshot.charter.goal || "");
                      setEditingGoal(true);
                    }}
                    className="mt-0.5 block truncate text-left text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-100 cursor-pointer"
                  >
                    {snapshot.charter.goal || "Click to set shared project goal…"}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-4 text-[11px] font-mono text-[var(--stroke-ink-muted)] shrink-0">
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3" /> {snapshot.stats.activeLocks} locks
                </span>
                <span className="inline-flex items-center gap-1">
                  <GitBranch className="h-3 w-3" /> {snapshot.stats.agreedDecisions} decisions
                </span>
                <span className="inline-flex items-center gap-1">
                  <ArrowRightLeft className="h-3 w-3" /> {snapshot.stats.openHandoffs} handoffs
                </span>
              </div>
            </div>

            {/* Peer Cards */}
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {snapshot.agents.slice(0, 4).map((peer) => (
                <div
                  key={peer.agentId}
                  className="flex items-center gap-2.5 rounded-lg border border-[var(--stroke-border)] bg-white px-3 py-2 dark:bg-[#111115]"
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      AGENT_STATUS_DOT[peer.status] ?? AGENT_STATUS_DOT.idle
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {peer.displayName}
                    </div>
                    <div
                      className={`truncate text-[10px] ${
                        peer.status === "active"
                          ? "stroke-shimmer-text"
                          : "text-[var(--stroke-ink-muted)]"
                      }`}
                    >
                      {peer.statusMessage || peer.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Underline Sub-tabs */}
            <div className="flex items-center gap-5 pt-1 text-xs font-medium" role="tablist">
              {(
                [
                  { id: "board", label: "Tasks", count: snapshot.tasks.length },
                  { id: "feed", label: "Peer Feed", count: snapshot.recentMessages.length },
                  { id: "graph", label: "Graph", count: snapshot.agents.length },
                  {
                    id: "decisions",
                    label: "Decisions, Locks & Handoffs",
                    count: snapshot.decisions.length + snapshot.locks.length + snapshot.handoffs.length,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={subTab === tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`flex items-center gap-1.5 border-b-2 pb-1.5 cursor-pointer ${
                    subTab === tab.id
                      ? "border-zinc-950 text-zinc-950 dark:border-white dark:text-white"
                      : "border-transparent text-[var(--stroke-ink-muted)] hover:text-zinc-900 dark:hover:text-zinc-200"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[10px] opacity-70">{tab.count}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Body Content */}
          <div className="stroke-scrollbar flex-1 overflow-auto p-5">
            {subTab === "board" && (
              <div className="grid min-w-[720px] grid-cols-4 gap-3.5">
                {COLUMNS.map((col) => {
                  const items = snapshot.tasks.filter((t) => t.status === col.id);
                  return (
                    <div key={col.id} className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                          {col.label}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--stroke-ink-muted)]">
                          {items.length}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {items.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-[var(--stroke-border)] p-3 text-center text-[11px] text-[var(--stroke-ink-muted)]">
                            Empty
                          </div>
                        ) : (
                          items.map((task) => (
                            <div
                              key={task.id}
                              className="stroke-surface-card space-y-1.5 rounded-xl p-3"
                            >
                              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                {task.title}
                              </div>
                              {task.description && (
                                <p className="line-clamp-2 text-[11px] text-[var(--stroke-ink-muted)]">
                                  {task.description}
                                </p>
                              )}
                              <div className="flex items-center justify-between pt-1 text-[10px] font-mono text-[var(--stroke-ink-muted)]">
                                <span>{task.claimedBy ?? task.createdBy}</span>
                                <span className="uppercase">{task.priority}</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {subTab === "feed" && (
              <div className="mx-auto flex max-w-3xl flex-col gap-3">
                {/* Search & sender filters */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--stroke-ink-muted)]" />
                    <input
                      value={feedQuery}
                      onChange={(e) => setFeedQuery(e.target.value)}
                      placeholder="Filter peer messages…"
                      aria-label="Filter peer messages"
                      className="w-full rounded-lg border border-[var(--stroke-border)] bg-white py-1.5 pl-8 pr-2.5 text-xs focus:outline-none dark:bg-[#111115]"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSenderFilter("all")}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-medium cursor-pointer ${
                        senderFilter === "all"
                          ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                          : "border border-[var(--stroke-border)] text-[var(--stroke-ink-muted)]"
                      }`}
                    >
                      All
                    </button>
                    {senders.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSenderFilter(s)}
                        className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-medium cursor-pointer ${
                          senderFilter === s
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                            : "border border-[var(--stroke-border)] text-[var(--stroke-ink-muted)]"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  {filteredMessages.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--stroke-border)] p-8 text-center text-xs text-[var(--stroke-ink-muted)]">
                      {snapshot.recentMessages.length === 0
                        ? "No peer messages yet. Broadcast a steering note below or launch a team request in Studio."
                        : "No messages match your current filter."}
                    </div>
                  ) : (
                    filteredMessages.map((m) => (
                      <div
                        key={m.id}
                        className="stroke-surface-card rounded-xl px-4 py-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="flex items-center gap-1.5 font-semibold text-zinc-950 dark:text-white">
                            <MessageSquare className="h-3 w-3 text-indigo-400" />
                            {m.fromAgent}
                            {m.toAgent && (
                              <span className="font-normal text-[var(--stroke-ink-muted)]">
                                → @{m.toAgent}
                              </span>
                            )}
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[9px] font-mono uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                              {m.kind}
                            </span>
                          </span>
                          <span className="font-mono text-[10px] text-[var(--stroke-ink-muted)]">
                            #{m.seq} · {formatRelativeTime(m.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">
                          {renderHighlightedMentions(m.body)}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {/* Human steering bar */}
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--stroke-border)] bg-white p-2 dark:bg-[#111115]">
                  <input
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && void sendNote()}
                    placeholder="Send a steering note to all agents… (use @freebuff, @opencode, @freepi, @kilo)"
                    className="flex-1 bg-transparent px-2 text-xs text-zinc-900 placeholder:text-[var(--stroke-ink-muted)] focus:outline-none dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => void sendNote()}
                    className="stroke-primary-gradient inline-flex h-7 items-center gap-1 rounded-lg px-3 text-xs font-semibold cursor-pointer"
                  >
                    <Send className="h-3 w-3" />
                    <span>Send</span>
                  </button>
                </div>
              </div>
            )}

            {subTab === "graph" && (
              <SwarmGraph agents={snapshot.agents} messages={snapshot.recentMessages} />
            )}

            {subTab === "decisions" && (
              <div className="mx-auto grid max-w-5xl grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="space-y-2">
                  <h2 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Blackboard Decisions
                  </h2>
                  {snapshot.decisions.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--stroke-border)] p-5 text-xs text-[var(--stroke-ink-muted)]">
                      No agreed decisions yet.
                    </div>
                  ) : (
                    snapshot.decisions.map((d) => (
                      <div key={d.id} className="stroke-surface-card rounded-xl p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-zinc-950 dark:text-white">{d.title}</span>
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> {d.status}
                          </span>
                        </div>
                        <p className="text-zinc-700 dark:text-zinc-300">{d.decision}</p>
                        <div className="font-mono text-[10px] text-[var(--stroke-ink-muted)]">
                          by {d.proposedBy} · endorsed: {d.endorsedBy.join(", ") || "—"}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2">
                  <h2 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Active Resource Locks
                  </h2>
                  {snapshot.locks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--stroke-border)] p-5 text-xs text-[var(--stroke-ink-muted)]">
                      No files or resources currently locked.
                    </div>
                  ) : (
                    snapshot.locks.map((l) => (
                      <div key={l.resource} className="stroke-surface-card rounded-xl p-3.5 text-xs space-y-1">
                        <div className="flex items-center gap-1.5 font-mono font-semibold text-zinc-950 dark:text-white">
                          <Lock className="h-3 w-3 text-amber-500" />
                          <span>{l.resource}</span>
                        </div>
                        <div className="text-[11px] text-[var(--stroke-ink-muted)]">
                          Held by <strong className="text-zinc-800 dark:text-zinc-200">{l.ownerAgentId}</strong>
                          {l.purpose ? ` — ${l.purpose}` : ""}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2">
                  <h2 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Structured Handoffs
                  </h2>
                  {snapshot.handoffs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--stroke-border)] p-5 text-xs text-[var(--stroke-ink-muted)]">
                      No pending handoffs.
                    </div>
                  ) : (
                    snapshot.handoffs.map((h) => (
                      <div key={h.id} className="stroke-surface-card rounded-xl p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-zinc-950 dark:text-white">
                            {h.fromAgent} → {h.toAgent ?? "any peer"}
                          </span>
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[9px] font-mono uppercase dark:bg-zinc-800">
                            {h.reason}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-700 dark:text-zinc-300">{h.nextStep}</p>
                        <div className="font-mono text-[10px] text-[var(--stroke-ink-muted)]">
                          {h.pickedUpBy ? `Picked up by ${h.pickedUpBy}` : formatRelativeTime(h.createdAt)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* New Task Modal */}
      {showNewTask && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create A2A task"
          onClick={() => setShowNewTask(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl stroke-surface-card p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">New Swarm Task</h2>
              <button
                type="button"
                onClick={() => setShowNewTask(false)}
                className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Task title (e.g., Implement dash ability VFX)"
              className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              placeholder="Acceptance criteria and target files…"
              className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 text-xs"
            />
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value)}
              className="w-full rounded-lg border border-[var(--stroke-border)] bg-white px-3 py-2 text-xs dark:bg-zinc-900"
            >
              <option value="low">Low priority</option>
              <option value="medium">Medium priority</option>
              <option value="high">High priority</option>
              <option value="urgent">Urgent</option>
            </select>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowNewTask(false)}
                className="rounded-lg border border-[var(--stroke-border)] px-3 py-1.5 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitTask()}
                className="stroke-primary-gradient rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Create Task
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
