import {
  Folder,
  FolderPlus,
  MessageSquarePlus,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Trash2,
} from "lucide-react";
import type {
  A2AStatus,
  AppView,
  SavedConversation,
  UpdatePhase,
  WorkspaceProject,
} from "../types/stroke";
import StrokeLogo from "./StrokeLogo";

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  projects: WorkspaceProject[];
  activeProjectId: string | null;
  onSelectProject: (projectId: string | null) => void;
  onAddProject: () => void;
  onDeleteProject: (projectId: string) => void;
  conversations: SavedConversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onOpenCommandPalette: () => void;
  a2aStatus: A2AStatus | null;
  updateAvailable: boolean;
  updatePhase: UpdatePhase;
  updateVersion: string | null;
  onRestartToUpdate: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export default function Sidebar({
  activeView,
  onSelectView,
  projects,
  activeProjectId,
  onSelectProject,
  onAddProject,
  onDeleteProject,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onOpenCommandPalette,
  a2aStatus,
  updateAvailable,
  updatePhase,
  updateVersion,
  onRestartToUpdate,
  darkMode,
  onToggleDarkMode,
}: SidebarProps) {
  const visibleConversations = activeProjectId
    ? conversations.filter((c) => c.projectId === activeProjectId)
    : conversations;

  const sortedConversations = [...visibleConversations].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );

  return (
    <aside
      aria-label="Workspace sidebar"
      className="flex h-full w-[240px] shrink-0 flex-col border-r border-[var(--stroke-border)] bg-white/65 dark:bg-[#0b0b0e]/92 backdrop-blur-md select-none"
    >
      {/* Top Row: Mark + Search */}
      <div className="flex h-13 shrink-0 items-center justify-between px-3.5">
        <button
          type="button"
          onClick={() => onSelectView("chat")}
          className="cursor-pointer rounded-md focus-visible:outline-none"
          aria-label="Stroke home"
        >
          <StrokeLogo size="sm" />
        </button>
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Search and commands (Cmd+K)"
          title="Search & Commands (⌘K)"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--stroke-ink-muted)] hover:bg-zinc-200/70 hover:text-zinc-950 dark:hover:bg-white/[0.06] dark:hover:text-white cursor-pointer"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Primary Action: New Chat */}
      <div className="px-2.5 pb-3">
        <button
          type="button"
          onClick={() => {
            onSelectView("chat");
            onNewChat();
          }}
          className="flex h-9 w-full items-center gap-2 rounded-lg border border-[var(--stroke-border)] bg-white/75 px-3 text-[13px] font-medium text-zinc-800 hover:bg-zinc-100 dark:bg-white/[0.035] dark:text-zinc-100 dark:hover:bg-white/[0.07] cursor-pointer"
        >
          <MessageSquarePlus className="h-3.5 w-3.5 shrink-0 text-[var(--stroke-ink-muted)]" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Scrollable Projects & Recents */}
      <div className="stroke-scrollbar flex-1 space-y-5 overflow-y-auto px-2.5 pb-4">
        {/* Projects */}
        <section aria-label="Projects" className="space-y-1">
          <div className="flex items-center justify-between px-2 pb-0.5">
            <span className="text-[11px] font-medium text-[var(--stroke-ink-muted)]">
              Projects
            </span>
            <button
              type="button"
              onClick={onAddProject}
              aria-label="Add project folder"
              title="Add project folder"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--stroke-ink-muted)] hover:bg-zinc-200/70 hover:text-zinc-950 dark:hover:bg-white/[0.08] dark:hover:text-white cursor-pointer"
            >
              <FolderPlus className="h-3 w-3" />
            </button>
          </div>

          {projects.length === 0 ? (
            <button
              type="button"
              onClick={onAddProject}
              className="w-full rounded-md px-2 py-1.5 text-left text-[12px] text-[var(--stroke-ink-muted)]/80 hover:bg-zinc-100/80 dark:hover:bg-white/[0.04] cursor-pointer"
            >
              No projects yet
            </button>
          ) : (
            <div className="space-y-0.5">
              {activeProjectId && (
                <button
                  type="button"
                  onClick={() => onSelectProject(null)}
                  className="w-full rounded-md px-2 py-1 text-left text-[11px] text-[var(--stroke-ink-muted)] hover:bg-zinc-100 dark:hover:bg-white/[0.05] cursor-pointer"
                >
                  All chats
                </button>
              )}
              {projects.map((p) => {
                const active = activeProjectId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-[12.5px] ${
                      active
                        ? "bg-zinc-200/75 font-medium text-zinc-950 dark:bg-white/[0.08] dark:text-white"
                        : "text-zinc-700 hover:bg-zinc-100/80 dark:text-zinc-300 dark:hover:bg-white/[0.045]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProject(active ? null : p.id);
                        onSelectView("chat");
                      }}
                      title={p.path}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                    >
                      <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--stroke-ink-muted)]" />
                      <span className="truncate">{p.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(p.id)}
                      aria-label={`Remove project ${p.name}`}
                      className="ml-1 rounded p-0.5 text-[var(--stroke-ink-muted)] opacity-0 group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recents */}
        <section aria-label="Recent chats" className="space-y-1">
          <div className="px-2 pb-0.5 text-[11px] font-medium text-[var(--stroke-ink-muted)]">
            Recents
          </div>
          {sortedConversations.length === 0 ? (
            <div className="px-2 py-1.5 text-[12px] text-[var(--stroke-ink-muted)]/75">
              Start a conversation
            </div>
          ) : (
            <div className="space-y-0.5">
              {sortedConversations.map((c) => {
                const active = activeView === "chat" && activeConversationId === c.id;
                return (
                  <div
                    key={c.id}
                    className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-[12.5px] ${
                      active
                        ? "bg-zinc-200/80 font-medium text-zinc-950 dark:bg-white/[0.09] dark:text-white"
                        : "text-zinc-700 hover:bg-zinc-100/80 dark:text-zinc-300 dark:hover:bg-white/[0.045]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(c.id);
                        onSelectView("chat");
                      }}
                      className="min-w-0 flex-1 truncate text-left cursor-pointer"
                    >
                      {c.title || "Untitled chat"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(c.id)}
                      aria-label={`Delete chat ${c.title}`}
                      className="ml-1 rounded p-0.5 text-[var(--stroke-ink-muted)] opacity-0 group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Pinned: Optional Restart-to-Update pill + Settings + subtle status & theme */}
      <div className="border-t border-[var(--stroke-border)] p-2.5 space-y-1.5">
        {updatePhase === "ready" && (
          <button
            type="button"
            onClick={onRestartToUpdate}
            className="stroke-primary-gradient flex h-8 w-full items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Restart to Update{updateVersion ? ` (${updateVersion})` : ""}
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onSelectView(activeView === "settings" ? "chat" : "settings")}
          aria-current={activeView === "settings" ? "page" : undefined}
          className={`flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-[13px] font-medium cursor-pointer ${
            activeView === "settings"
              ? "bg-zinc-900 text-white dark:bg-white/12 dark:text-white"
              : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/[0.055]"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Settings className="h-4 w-4 shrink-0" />
            <span>Settings</span>
          </span>
          <span className="flex items-center gap-1.5">
            {updateAvailable && (
              <span
                className="h-2 w-2 rounded-full bg-indigo-400"
                title="Update available"
                aria-label="Update available"
              />
            )}
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                a2aStatus?.running ? "bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"
              }`}
              title={a2aStatus?.running ? "A2A hub online" : "A2A standby"}
              aria-hidden="true"
            />
          </span>
        </button>

        <div className="flex items-center justify-between px-2.5 pt-0.5 text-[10.5px] text-[var(--stroke-ink-muted)]">
          <span>{a2aStatus?.running ? "A2A ready" : "Standby"}</span>
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-zinc-200/70 hover:text-zinc-950 dark:hover:bg-white/[0.08] dark:hover:text-white cursor-pointer"
          >
            {darkMode ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
