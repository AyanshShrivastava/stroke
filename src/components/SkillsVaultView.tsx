import { useMemo, useState } from "react";
import {
  Blocks,
  CheckCircle2,
  FileCode2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { strokeApi } from "../lib/tauri";
import type { SkillSummary, SkillSyncReport } from "../types/stroke";

interface SkillsVaultViewProps {
  skills: SkillSummary[];
  onRefreshSkills: () => Promise<void>;
  onUseSkillInStudio: (skillId: string) => void;
}

export default function SkillsVaultView({
  skills,
  onRefreshSkills,
  onUseSkillInStudio,
}: SkillsVaultViewProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [selectedSkill, setSelectedSkill] = useState<SkillSummary | null>(null);
  const [markdown, setMarkdown] = useState<string>("");
  const [loadingMd, setLoadingMd] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncReport, setSyncReport] = useState<SkillSyncReport | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newId, setNewId] = useState("");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newBody, setNewBody] = useState("# Instructions\n\nDescribe the workflow steps for all 4 CLIs.");
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(() => {
    const counts: Record<string, number> = { All: skills.length };
    for (const s of skills) {
      counts[s.category] = (counts[s.category] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => {
      if (a[0] === "All") return -1;
      if (b[0] === "All") return 1;
      return b[1] - a[1];
    });
  }, [skills]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return skills.filter((s) => {
      if (category !== "All" && s.category !== category) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [skills, query, category]);

  const openSkill = async (skill: SkillSummary) => {
    setSelectedSkill(skill);
    setLoadingMd(true);
    setMarkdown("");
    try {
      const content = await strokeApi.skillsRead(skill.id);
      setMarkdown(content);
    } catch (e) {
      setMarkdown(`Could not read SKILL.md: ${String(e)}`);
    } finally {
      setLoadingMd(false);
    }
  };

  const handleSyncAll = async () => {
    setError(null);
    setSyncing(true);
    try {
      const rep = await strokeApi.skillsSyncAll();
      setSyncReport(rep);
    } catch (e) {
      setError(String(e));
    } finally {
      setSyncing(false);
    }
  };

  const handleCreate = async () => {
    setError(null);
    if (!newId.trim() || !newName.trim()) {
      setError("Skill ID and Name are required.");
      return;
    }
    try {
      await strokeApi.skillsCreateCustom({
        id: newId.trim(),
        name: newName.trim(),
        description: newDesc.trim() || newName.trim(),
        body: newBody,
      });
      setShowCreate(false);
      setNewId("");
      setNewName("");
      setNewDesc("");
      await onRefreshSkills();
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--stroke-border)] px-5">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
            Skills Vault
          </h1>
          <span className="rounded-full bg-indigo-500/12 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-600 dark:text-indigo-300">
            {skills.length} active
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Skill</span>
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncAll()}
            className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span>Sync All to 4 CLIs</span>
          </button>
        </div>
      </header>

      {/* Search & Category Filter Bar */}
      <div className="shrink-0 space-y-2.5 border-b border-[var(--stroke-border)] px-5 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--stroke-ink-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Roblox, Blender, VFX, Combat, Rigging, Shaders, UI, Tauri…"
            aria-label="Search skills"
            className="w-full rounded-xl border border-[var(--stroke-border)] bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 placeholder:text-[var(--stroke-ink-muted)] focus:outline-none dark:bg-[#111115] dark:text-zinc-100"
          />
        </div>
        <div className="stroke-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {categories.map(([cat, count]) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                category === cat
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                  : "border border-[var(--stroke-border)] text-[var(--stroke-ink-muted)] hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              <span>{cat}</span>
              <span className="font-mono text-[10px] opacity-70">{count}</span>
            </button>
          ))}
        </div>

        {syncReport && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              Synced {syncReport.totalSkills} skills:{" "}
              {syncReport.targets.map((t) => `${t.clientName} (${t.ok ? t.syncedCount : "error"})`).join(" · ")}
            </span>
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
      </div>

      {/* Main Grid + Reader Split */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="stroke-scrollbar flex-1 overflow-y-auto p-5">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-xs text-[var(--stroke-ink-muted)]">
              No skills match "{query}".
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((s) => {
                const active = selectedSkill?.id === s.id;
                return (
                  <div
                    key={s.id}
                    onClick={() => void openSkill(s)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && void openSkill(s)}
                    className={`stroke-surface-card flex flex-col justify-between gap-2.5 rounded-xl p-3.5 text-left cursor-pointer ${
                      active ? "ring-2 ring-indigo-500/60" : "hover:scale-[1.005]"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-950 dark:text-white break-all">
                          <Blocks className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                          {s.id}
                        </span>
                        <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[9px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                          {s.category}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--stroke-ink-muted)]">
                        {s.description}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[10px] font-mono text-[var(--stroke-ink-muted)]">
                      <span className="flex items-center gap-2">
                        {s.hasScripts && (
                          <span className="inline-flex items-center gap-0.5">
                            <FileCode2 className="h-3 w-3" /> scripts
                          </span>
                        )}
                        <span>{Math.max(1, Math.round(s.sizeBytes / 1024))} KB</span>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUseSkillInStudio(s.id);
                        }}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-sans text-[10px] font-medium text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-300 cursor-pointer"
                      >
                        <Sparkles className="h-2.5 w-2.5" /> Use
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Side Markdown Previewer */}
        {selectedSkill && (
          <aside className="flex w-[420px] shrink-0 flex-col border-l border-[var(--stroke-border)] bg-white dark:bg-[#0e0e12]">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--stroke-border)] px-4">
              <div className="min-w-0">
                <div className="truncate font-mono text-xs font-semibold text-zinc-950 dark:text-white">
                  {selectedSkill.id}
                </div>
                <div className="text-[10px] text-[var(--stroke-ink-muted)]">
                  {selectedSkill.category} · {selectedSkill.source}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onUseSkillInStudio(selectedSkill.id)}
                  className="stroke-primary-gradient rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                >
                  Use in Studio
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSkill(null)}
                  className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="stroke-scrollbar flex-1 overflow-y-auto p-4">
              {loadingMd ? (
                <div className="flex items-center gap-2 text-xs text-[var(--stroke-ink-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading SKILL.md…
                </div>
              ) : (
                <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {markdown}
                </pre>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Create Custom Skill Modal */}
      {showCreate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create custom skill"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl stroke-surface-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Add Custom Skill (Syncs to all 4 CLIs)</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              placeholder="skill-id (e.g., my-roblox-boss-ai)"
              className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 font-mono text-xs"
            />
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Display name"
              className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 text-xs"
            />
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short description when agents should invoke this skill"
              className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 text-xs"
            />
            <textarea
              rows={7}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-[var(--stroke-border)] px-3 py-1.5 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCreate()}
                className="stroke-primary-gradient rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Create & Sync
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
