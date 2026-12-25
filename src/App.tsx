import { useCallback, useEffect, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { extractSkillMentions } from "./lib/router";
import { isTauriRuntime, strokeApi } from "./lib/tauri";
import type {
  A2ASnapshot,
  A2AStatus,
  AgentId,
  AppView,
  ChatMessage,
  PtySessionInfo,
  RuntimeEnvironment,
  SkillSummary,
  StrokeSettings,
  UnifiedMcpServer,
} from "./types/stroke";
import AgentsView from "./components/AgentsView";
import CommandPalette from "./components/CommandPalette";
import McpHubView from "./components/McpHubView";
import SettingsView from "./components/SettingsView";
import SetupWizard from "./components/SetupWizard";
import Sidebar from "./components/Sidebar";
import StrokeLogo from "./components/StrokeLogo";
import SwarmBoardView from "./components/SwarmBoardView";
import TerminalDrawer from "./components/TerminalDrawer";
import TerminalView from "./components/TerminalView";
import UnifiedChatView from "./components/UnifiedChatView";
import SkillsVaultView from "./components/SkillsVaultView";

const DEFAULT_SETTINGS: StrokeSettings = {
  workspaceDir: "",
  a2aPort: 4310,
  autoStartA2a: true,
  autoSyncSkills: true,
  autoSyncA2aMcp: true,
  routingMode: "auto",
  theme: "dark",
  setupCompleted: false,
};

function StandaloneTerminalWindow({ ptyId, agentId }: { ptyId: string; agentId: string }) {
  return (
    <div className="flex h-screen w-screen flex-col bg-[#0c0c0f] text-zinc-100">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 px-3 text-xs">
        <div className="flex items-center gap-2">
          <StrokeLogo size="xs" />
          <span className="text-zinc-400">·</span>
          <span className="font-mono font-semibold capitalize">{agentId}</span>
        </div>
        <span className="font-mono text-[10px] text-zinc-500">{ptyId.slice(0, 12)}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <TerminalView ptyId={ptyId} darkMode={true} />
      </div>
    </div>
  );
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const windowMode = params.get("window");
  const popoutPtyId = params.get("pty");
  const popoutAgentId = params.get("agent") || "terminal";

  if (windowMode === "terminal" && popoutPtyId) {
    return <StandaloneTerminalWindow ptyId={popoutPtyId} agentId={popoutAgentId} />;
  }

  return <MainStrokeApp />;
}

function MainStrokeApp() {
  const inTauri = isTauriRuntime();
  const [settings, setSettings] = useState<StrokeSettings>(DEFAULT_SETTINGS);
  const [env, setEnv] = useState<RuntimeEnvironment | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [activeView, setActiveView] = useState<AppView>("chat");
  const [sessions, setSessions] = useState<PtySessionInfo[]>([]);
  const [activePtyId, setActivePtyId] = useState<string | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [a2aStatus, setA2aStatus] = useState<A2AStatus | null>(null);
  const [a2aSnapshot, setA2aSnapshot] = useState<A2ASnapshot | null>(null);
  const [mcpServers, setMcpServers] = useState<UnifiedMcpServer[]>([]);
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [composerPrefill, setComposerPrefill] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; kind: "info" | "error" } | null>(null);

  const showToast = useCallback((text: string, kind: "info" | "error" = "info") => {
    setToast({ text, kind });
    window.setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 3400);
  }, []);

  const darkMode = settings.theme === "dark";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const refreshEnv = useCallback(async () => {
    if (!inTauri) return;
    const next = await strokeApi.checkEnvironment();
    setEnv(next);
  }, [inTauri]);

  const refreshA2a = useCallback(async () => {
    if (!inTauri) return;
    const st = await strokeApi.a2aStatus();
    setA2aStatus(st);
    if (st.running) {
      try {
        setA2aSnapshot(await strokeApi.a2aSnapshot());
      } catch {
        // Ignore transient startup race
      }
    } else {
      setA2aSnapshot(null);
    }
  }, [inTauri]);

  const refreshMcp = useCallback(async () => {
    if (!inTauri) return;
    setMcpServers(await strokeApi.mcpList());
  }, [inTauri]);

  const refreshSkills = useCallback(async () => {
    if (!inTauri) return;
    setSkills(await strokeApi.skillsList());
  }, [inTauri]);

  const refreshPtys = useCallback(async () => {
    if (!inTauri) return;
    setSessions(await strokeApi.ptyList());
  }, [inTauri]);

  useEffect(() => {
    if (!inTauri) return;
    void (async () => {
      const s = await strokeApi.getSettings();
      setSettings(s);
      setShowSetup(!s.setupCompleted);
      await Promise.all([refreshEnv(), refreshSkills(), refreshMcp(), refreshA2a(), refreshPtys()]);
    })();
  }, [inTauri, refreshEnv, refreshSkills, refreshMcp, refreshA2a, refreshPtys]);

  // Live backend event subscriptions
  useEffect(() => {
    if (!inTauri) return;
    const unlisteners: (() => void)[] = [];
    void strokeApi.onA2aSnapshot((snap) => setA2aSnapshot(snap)).then((fn) => unlisteners.push(fn));
    void strokeApi.onPtyExit(() => void refreshPtys()).then((fn) => unlisteners.push(fn));
    void strokeApi
      .onChatStream((ev) => {
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === ev.messageId);
          const nextMsg: ChatMessage = {
            id: ev.messageId,
            role: "assistant",
            text: ev.text,
            agentId: ev.agentId,
            escalated: ev.escalated,
            authRequired: ev.authRequired,
            pending: !ev.done,
            timestamp: new Date().toISOString(),
          };
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = nextMsg;
            return copy;
          }
          return [...prev, nextMsg];
        });
        if (ev.escalated) void refreshA2a();
        if (ev.done) setSending(false);
      })
      .then((fn) => unlisteners.push(fn));
    return () => {
      unlisteners.forEach((fn) => fn());
    };
  }, [inTauri, refreshA2a, refreshPtys]);

  // Global keyboard shortcuts: Cmd/Ctrl+K (Palette), Cmd/Ctrl+` (Terminals)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === "`") {
        e.preventDefault();
        setTerminalOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleSaveSettings = async (next: StrokeSettings) => {
    setSettings(next);
    if (inTauri) await strokeApi.saveSettings(next);
  };

  const handlePickWorkspace = async () => {
    if (!inTauri) return;
    const selected = await openDialog({ directory: true, multiple: false, title: "Select Game Project Folder" });
    if (typeof selected === "string" && selected) {
      await handleSaveSettings({ ...settings, workspaceDir: selected });
    }
  };

  const handleLaunchAgent = async (agentId: AgentId, popOut: boolean, loginMode = false) => {
    if (!inTauri) return;
    try {
      const existing = !loginMode ? sessions.find((s) => s.agentId === agentId && s.running) : undefined;
      let info = existing;
      if (!info) {
        const extraArgs =
          loginMode && agentId === "freebuff"
            ? ["login"]
            : loginMode && agentId === "opencode"
              ? ["auth", "login"]
              : loginMode && agentId === "kilo"
                ? ["auth"]
                : [];
        const title = loginMode
          ? `${agentId.charAt(0).toUpperCase() + agentId.slice(1)} Sign-In`
          : agentId.charAt(0).toUpperCase() + agentId.slice(1);
        info = await strokeApi.ptySpawnAgent(agentId, settings.workspaceDir || undefined, extraArgs, title);
        await refreshPtys();
      }
      setActivePtyId(info.id);
      if (popOut) {
        await strokeApi.openTerminalWindow(info.id, info.agentId, info.title);
      } else {
        setTerminalOpen(true);
      }
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const handleSpawnShell = async () => {
    if (!inTauri) return;
    const info = await strokeApi.ptySpawnShell(settings.workspaceDir || undefined);
    await refreshPtys();
    setActivePtyId(info.id);
    setTerminalOpen(true);
  };

  const handleKillPty = async (id: string) => {
    if (!inTauri) return;
    await strokeApi.ptyKill(id);
    await refreshPtys();
  };

  const handleSend = async (prompt: string) => {
    if (!inTauri) return;
    setChatError(null);
    setSending(true);
    const skillsMentioned = extractSkillMentions(prompt);
    setMessages((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}`,
        role: "user",
        text: prompt,
        timestamp: new Date().toISOString(),
        skillsMentioned,
      },
    ]);
    try {
      const res = await strokeApi.chatSubmit(prompt, settings.routingMode);
      await refreshPtys();
      if (res.escalated) void refreshA2a();
    } catch (e) {
      setChatError(String(e));
      setSending(false);
    }
  };

  if (!inTauri) {
    return (
      <div className="stroke-canvas stroke-hero-aurora flex h-screen w-screen flex-col items-center justify-center p-8 text-center">
        <StrokeLogo size="lg" />
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight">
          Stroke is a native desktop app
        </h1>
        <p className="mt-2 max-w-md text-sm text-[var(--stroke-ink-muted)]">
          Stroke ships exclusively as macOS (<code>.dmg</code>), Windows (<code>.exe</code>), and Linux installers — no
          web app or standalone CLI.
        </p>
      </div>
    );
  }

  if (showSetup) {
    return (
      <SetupWizard
        env={env}
        onRefreshEnv={refreshEnv}
        onComplete={async () => {
          const s = await strokeApi.getSettings();
          setSettings(s);
          setShowSetup(false);
          await Promise.all([refreshSkills(), refreshMcp(), refreshA2a(), refreshEnv()]);
        }}
      />
    );
  }

  const runningPtyCount = sessions.filter((s) => s.running).length;
  const activeTaskCount = a2aSnapshot
    ? a2aSnapshot.stats.openTasks + a2aSnapshot.stats.inProgressTasks + a2aSnapshot.stats.needsReviewTasks
    : 0;

  return (
    <div className="stroke-canvas flex h-screen w-screen overflow-hidden">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        skillCount={skills.length}
        runningPtyCount={runningPtyCount}
        a2aStatus={a2aStatus}
        activeTaskCount={activeTaskCount}
        workspaceDir={settings.workspaceDir}
        darkMode={darkMode}
        onToggleDarkMode={() => void handleSaveSettings({ ...settings, theme: darkMode ? "light" : "dark" })}
        onPickWorkspace={() => void handlePickWorkspace()}
        onToggleTerminals={() => setTerminalOpen((v) => !v)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        terminalOpen={terminalOpen}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <main className="min-h-0 flex-1 overflow-hidden">
          {activeView === "chat" && (
            <UnifiedChatView
              messages={messages}
              skills={skills}
              a2aSnapshot={a2aSnapshot}
              routingMode={settings.routingMode}
              prefillText={composerPrefill}
              onClearPrefill={() => setComposerPrefill(null)}
              onChangeRoutingMode={(m) => void handleSaveSettings({ ...settings, routingMode: m })}
              onSend={handleSend}
              onOpenSwarm={() => setActiveView("swarm")}
              onOpenFreebuffTerminal={() => void handleLaunchAgent("freebuff", false)}
              onOpenSkills={() => setActiveView("skills")}
              sending={sending}
              error={chatError}
            />
          )}
          {activeView === "swarm" && (
            <SwarmBoardView
              status={a2aStatus}
              snapshot={a2aSnapshot}
              onStartA2a={async () => {
                await strokeApi.a2aStart();
                await refreshA2a();
              }}
              onStopA2a={async () => {
                await strokeApi.a2aStop();
                await refreshA2a();
              }}
              onRefresh={refreshA2a}
              onCreateTask={async (title, description, priority) => {
                await strokeApi.a2aCreateTask({ title, description, priority });
                await refreshA2a();
              }}
              onPostMessage={async (body, toAgent) => {
                await strokeApi.a2aPostMessage({ body, toAgent });
                await refreshA2a();
              }}
              onUpdateGoal={async (goal) => {
                await strokeApi.a2aUpdateCharter({ goal });
                await refreshA2a();
              }}
            />
          )}
          {activeView === "agents" && (
            <AgentsView
              env={env}
              sessions={sessions}
              onRefreshEnv={refreshEnv}
              onInstallCli={async (id) => {
                await strokeApi.installCliTool(id);
                await refreshEnv();
              }}
              onLaunchAgent={handleLaunchAgent}
              onPopOutSession={async (s) => {
                await strokeApi.openTerminalWindow(s.id, s.agentId, s.title);
              }}
            />
          )}
          {activeView === "skills" && (
            <SkillsVaultView
              skills={skills}
              onRefreshSkills={refreshSkills}
              onUseSkillInStudio={(skillId) => {
                setComposerPrefill(`@${skillId} `);
                setActiveView("chat");
                showToast(`Inserted @${skillId} into Studio composer`);
              }}
            />
          )}
          {activeView === "mcp" && (
            <McpHubView
              servers={mcpServers}
              onRefresh={refreshMcp}
              onUpsert={async (srv) => {
                const res = await strokeApi.mcpUpsertAll(srv);
                await refreshMcp();
                return res;
              }}
              onRemove={async (id) => {
                const res = await strokeApi.mcpRemoveAll(id);
                await refreshMcp();
                return res;
              }}
              onSyncA2a={async () => {
                const res = await strokeApi.mcpSyncA2a();
                await refreshMcp();
                return res;
              }}
            />
          )}
          {activeView === "settings" && (
            <SettingsView
              settings={settings}
              a2aStatus={a2aStatus}
              onSave={handleSaveSettings}
              onPickWorkspace={handlePickWorkspace}
              onReopenSetup={() => setShowSetup(true)}
              onRefreshA2a={refreshA2a}
            />
          )}
        </main>

        <TerminalDrawer
          open={terminalOpen}
          onClose={() => setTerminalOpen(false)}
          sessions={sessions}
          activePtyId={activePtyId}
          onSelectPty={setActivePtyId}
          onSpawnAgent={(id) => handleLaunchAgent(id, false)}
          onSpawnShell={handleSpawnShell}
          onKillPty={handleKillPty}
          onPopOut={async (s) => {
            await strokeApi.openTerminalWindow(s.id, s.agentId, s.title);
          }}
          darkMode={darkMode}
        />
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        skills={skills}
        onNavigate={setActiveView}
        onLaunchAgent={(id, pop) => void handleLaunchAgent(id, pop)}
        onUseSkill={(skillId) => {
          setComposerPrefill(`@${skillId} `);
          setActiveView("chat");
          showToast(`Inserted @${skillId} into Studio composer`);
        }}
        onToggleTerminals={() => setTerminalOpen((v) => !v)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-[60] max-w-sm rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${
            toast.kind === "error"
              ? "border-red-500/35 bg-red-950/90 text-red-100"
              : "border-[var(--stroke-border)] bg-zinc-900/90 text-zinc-100 dark:bg-[#17171d]/95"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
