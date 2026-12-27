import { useCallback, useEffect, useRef, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { check as checkTauriUpdate, type Update } from "@tauri-apps/plugin-updater";
import { extractSkillMentions } from "./lib/router";
import { isTauriRuntime, strokeApi } from "./lib/tauri";
import type {
  A2ASnapshot,
  A2AStatus,
  AgentId,
  ApiKeysStatus,
  AppView,
  ChatMessage,
  PtySessionInfo,
  RuntimeEnvironment,
  SavedAttachment,
  SavedChatMessage,
  SavedConversation,
  SettingsTab,
  SkillSummary,
  StrokeSettings,
  UnifiedMcpServer,
  UpdateInfo,
  UpdatePhase,
  UpdateProgressEvent,
  WorkspaceData,
  WorkspaceProject,
} from "./types/stroke";
import CommandPalette from "./components/CommandPalette";
import SettingsView from "./components/SettingsView";
import SetupWizard from "./components/SetupWizard";
import Sidebar from "./components/Sidebar";
import StrokeLogo from "./components/StrokeLogo";
import TerminalDrawer from "./components/TerminalDrawer";
import TerminalView from "./components/TerminalView";
import UnifiedChatView from "./components/UnifiedChatView";

const DEFAULT_SETTINGS: StrokeSettings = {
  workspaceDir: "",
  a2aPort: 4310,
  autoStartA2a: true,
  autoSyncSkills: true,
  autoSyncA2aMcp: false,
  autoCheckUpdates: true,
  autoDownloadUpdates: true,
  routingMode: "auto",
  theme: "dark",
  setupCompleted: false,
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function titleFromPrompt(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, " ");
  if (!clean) return "New chat";
  return clean.length > 44 ? `${clean.slice(0, 44)}…` : clean;
}

function toSavedMessage(m: ChatMessage): SavedChatMessage {
  return {
    id: m.id,
    role: m.role,
    text: m.text,
    rawActivity: m.rawActivity ?? null,
    agentId: m.agentId ?? null,
    activeAgents: m.activeAgents ?? null,
    escalated: m.escalated ?? null,
    authRequired: m.authRequired ?? null,
    timestamp: m.timestamp,
    skillsMentioned: m.skillsMentioned ?? null,
    attachments: m.attachments ?? null,
  };
}

function fromSavedMessage(m: SavedChatMessage): ChatMessage {
  return {
    id: m.id,
    role: m.role,
    text: m.text,
    rawActivity: m.rawActivity ?? undefined,
    agentId: m.agentId ?? undefined,
    activeAgents: m.activeAgents ?? undefined,
    escalated: m.escalated ?? undefined,
    authRequired: m.authRequired ?? undefined,
    pending: false,
    timestamp: m.timestamp,
    skillsMentioned: m.skillsMentioned ?? undefined,
    attachments: m.attachments ?? undefined,
  };
}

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
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");

  // Workspace persistence: projects & saved conversations
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [conversations, setConversations] = useState<SavedConversation[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const workspaceLoadedRef = useRef(false);
  const bootedRef = useRef(false);
  const activeConversationIdRef = useRef<string | null>(null);
  const messageConvMapRef = useRef<Map<string, string>>(new Map());
  const activeTurnConvIdRef = useRef<string | null>(null);

  // Runtime state
  const [sessions, setSessions] = useState<PtySessionInfo[]>([]);
  const [activePtyId, setActivePtyId] = useState<string | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [a2aStatus, setA2aStatus] = useState<A2AStatus | null>(null);
  const [a2aSnapshot, setA2aSnapshot] = useState<A2ASnapshot | null>(null);
  const [mcpServers, setMcpServers] = useState<UnifiedMcpServer[]>([]);
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [composerPrefill, setComposerPrefill] = useState<string | null>(null);
  const [upgradingNode, setUpgradingNode] = useState(false);
  const [apiKeysStatus, setApiKeysStatus] = useState<ApiKeysStatus | null>(null);

  // In-place Updater state (OpenCode-style "Restart to Update")
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updatePhase, setUpdatePhase] = useState<UpdatePhase>("idle");
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgressEvent | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const pendingUpdateRef = useRef<Update | null>(null);

  const [toast, setToast] = useState<{ text: string; kind: "info" | "error" } | null>(null);

  const showToast = useCallback((text: string, kind: "info" | "error" = "info") => {
    setToast({ text, kind });
    window.setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 3800);
  }, []);

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  const darkMode = settings.theme === "dark";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const refreshEnv = useCallback(async () => {
    if (!inTauri) return;
    setEnv(await strokeApi.checkEnvironment());
  }, [inTauri]);

  const refreshA2a = useCallback(async () => {
    if (!inTauri) return;
    const st = await strokeApi.a2aStatus();
    setA2aStatus(st);
    if (st.running) {
      try {
        setA2aSnapshot(await strokeApi.a2aSnapshot());
      } catch {
        // Transient startup race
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

  const refreshApiKeys = useCallback(async () => {
    if (!inTauri) return;
    setApiKeysStatus(await strokeApi.getApiKeysStatus());
  }, [inTauri]);

  const handleSaveApiKeys = useCallback(
    async (input: { falApiKey?: string; elevenlabsApiKey?: string }) => {
      if (!inTauri) return;
      const next = await strokeApi.saveApiKeys(input);
      setApiKeysStatus(next);
    },
    [inTauri]
  );

  const refreshPtys = useCallback(async () => {
    if (!inTauri) return;
    setSessions(await strokeApi.ptyList());
  }, [inTauri]);

  const runDownloadUpdate = useCallback(
    async (pendingOverride?: Update | null) => {
      const target = pendingOverride ?? pendingUpdateRef.current;
      if (!inTauri || !target) return;
      setDownloadingUpdate(true);
      setUpdatePhase("downloading");
      setUpdateError(null);
      let downloaded = 0;
      let total = 0;
      setUpdateProgress({ downloadedBytes: 0, totalBytes: 0, percent: 0, done: false, path: null });
      try {
        await target.download((ev) => {
          if (ev.event === "Started") {
            total = ev.data.contentLength ?? 0;
          } else if (ev.event === "Progress") {
            downloaded += ev.data.chunkLength;
            const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
            setUpdateProgress({ downloadedBytes: downloaded, totalBytes: total, percent, done: false, path: null });
          } else if (ev.event === "Finished") {
            setUpdateProgress({
              downloadedBytes: downloaded,
              totalBytes: Math.max(total, downloaded),
              percent: 100,
              done: true,
              path: null,
            });
          }
        });
        setUpdatePhase("ready");
        showToast(`Stroke v${target.version} ready — click Restart to Update.`);
      } catch (e) {
        setUpdatePhase("error");
        setUpdateError(`Update download failed: ${String(e)}`);
        showToast(`Update download failed: ${String(e)}`, "error");
      } finally {
        setDownloadingUpdate(false);
      }
    },
    [inTauri, showToast]
  );

  const runRestartToUpdate = useCallback(async () => {
    const target = pendingUpdateRef.current;
    if (!inTauri || !target) return;
    try {
      await target.install();
      await relaunch();
    } catch (e) {
      setUpdatePhase("error");
      setUpdateError(`Install failed: ${String(e)}`);
      showToast(`Restart update failed: ${String(e)}`, "error");
    }
  }, [inTauri, showToast]);

  const runUpdateCheck = useCallback(
    async (silent = false, autoDownload = false) => {
      if (!inTauri) return null;
      setCheckingUpdate(true);
      setUpdatePhase("checking");
      setUpdateError(null);
      try {
        const update = await checkTauriUpdate();
        if (update) {
          pendingUpdateRef.current = update;
          const info: UpdateInfo = {
            currentVersion: update.currentVersion,
            latestVersion: update.version,
            updateAvailable: true,
            releaseUrl: `https://github.com/AyanshShrivastava/stroke/releases/tag/v${update.version}`,
            assetName: null,
            assetUrl: null,
            assetSizeBytes: null,
            notes: update.body ?? "",
          };
          setUpdateInfo(info);
          setUpdatePhase("available");
          if (autoDownload) {
            void runDownloadUpdate(update);
          } else if (!silent) {
            showToast(`Stroke v${update.version} is available — open Settings → Updates.`);
          }
          return info;
        }
        pendingUpdateRef.current = null;
        setUpdateInfo({
          currentVersion: "1.2.5",
          latestVersion: "1.2.5",
          updateAvailable: false,
          releaseUrl: "https://github.com/AyanshShrivastava/stroke/releases/latest",
          assetName: null,
          assetUrl: null,
          assetSizeBytes: null,
          notes: "",
        });
        setUpdatePhase("idle");
        if (!silent) showToast("You're on the latest version of Stroke.");
        return null;
      } catch (e) {
        setUpdatePhase("idle");
        if (!silent) {
          setUpdateError(`Update check failed: ${String(e)}`);
          showToast(`Update check failed: ${String(e)}`, "error");
        }
        return null;
      } finally {
        setCheckingUpdate(false);
      }
    },
    [inTauri, runDownloadUpdate, showToast]
  );

  // Boot sequence: load settings, workspace, start A2A if autoStartA2a is enabled, check updates.
  useEffect(() => {
    if (!inTauri || bootedRef.current) return;
    bootedRef.current = true;
    void (async () => {
      const s = await strokeApi.getSettings();
      setSettings(s);
      setShowSetup(!s.setupCompleted);

      try {
        const ws = await strokeApi.workspaceLoad();
        setProjects(ws.projects ?? []);
        setConversations(ws.conversations ?? []);
        setActiveProjectId(ws.activeProjectId ?? null);
        setActiveConversationId(ws.activeConversationId ?? null);
      } catch {
        // Fresh workspace
      } finally {
        workspaceLoadedRef.current = true;
      }

      await Promise.all([
        refreshEnv(),
        refreshSkills(),
        refreshMcp(),
        refreshPtys(),
        refreshApiKeys(),
      ]);

      // Auto-restart A2A Hub on launch when configured and setup is complete
      if (s.setupCompleted && s.autoStartA2a) {
        try {
          const st = await strokeApi.a2aStart();
          setA2aStatus(st);
          if (st.running) {
            setA2aSnapshot(await strokeApi.a2aSnapshot());
          }
        } catch (err) {
          showToast(`A2A Hub failed to auto-start: ${String(err)}`, "error");
          await refreshA2a();
        }
      } else {
        await refreshA2a();
      }

      // Check for signed in-place updates automatically (and stage silently if enabled)
      if (s.autoCheckUpdates) {
        await runUpdateCheck(true, s.autoDownloadUpdates);
      }
    })();
  }, [inTauri, refreshEnv, refreshSkills, refreshMcp, refreshA2a, refreshPtys, refreshApiKeys, runUpdateCheck, runDownloadUpdate, showToast]);

  // Debounced persistence of projects & conversations into workspace.json + <workspace>/.stroke/workspace.json
  useEffect(() => {
    if (!inTauri || !workspaceLoadedRef.current) return;
    const timer = window.setTimeout(() => {
      const payload: WorkspaceData = {
        projects,
        conversations,
        activeProjectId,
        activeConversationId,
      };
      void strokeApi.workspaceSave(payload).catch(() => {
        // Keep UI responsive; next mutation retries
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [inTauri, projects, conversations, activeProjectId, activeConversationId]);

  // Live backend event subscriptions
  useEffect(() => {
    if (!inTauri) return;
    const unlisteners: (() => void)[] = [];
    void strokeApi.onA2aSnapshot((snap) => setA2aSnapshot(snap)).then((fn) => unlisteners.push(fn));
    void strokeApi.onPtyExit(() => void refreshPtys()).then((fn) => unlisteners.push(fn));
    void strokeApi.onUpdateProgress((ev) => setUpdateProgress(ev)).then((fn) => unlisteners.push(fn));
    void strokeApi
      .onOauthUpdated((nextEnv) => {
        setEnv(nextEnv);
        showToast("OAuth verified — agent is now Ready.");
      })
      .then((fn) => unlisteners.push(fn));
    void strokeApi
      .onChatStream((ev) => {
        const targetId =
          messageConvMapRef.current.get(ev.messageId) ??
          activeTurnConvIdRef.current ??
          activeConversationIdRef.current;
        if (!targetId) {
          if (ev.done) setSending(false);
          return;
        }
        const now = new Date().toISOString();
        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== targetId) return conv;
            const msgs = [...conv.messages];
            const idx = msgs.findIndex((m) => m.id === ev.messageId);
            const prevMsg = idx >= 0 ? msgs[idx] : null;
            // Avoid flickering empty updates over already-streamed prose or trace mid-turn
            const nextText = ev.done ? ev.text : ev.text || prevMsg?.text || "";
            const nextActivity = ev.rawActivity || prevMsg?.rawActivity || null;
            const updated: SavedChatMessage = {
              id: ev.messageId,
              role: "assistant",
              text: nextText,
              rawActivity: nextActivity,
              agentId: ev.agentId,
              activeAgents: ev.activeAgents,
              escalated: ev.escalated,
              authRequired: ev.authRequired,
              timestamp: prevMsg?.timestamp ?? now,
              skillsMentioned: null,
              attachments: null,
            };
            if (idx >= 0) msgs[idx] = updated;
            else msgs.push(updated);
            return { ...conv, messages: msgs, updatedAt: now };
          })
        );
        if (ev.escalated) void refreshA2a();
        if (ev.done) {
          messageConvMapRef.current.delete(ev.messageId);
          if (activeTurnConvIdRef.current === targetId) {
            activeTurnConvIdRef.current = null;
          }
          setSending(false);
        }
      })
      .then((fn) => unlisteners.push(fn));
    return () => {
      unlisteners.forEach((fn) => fn());
    };
  }, [inTauri, refreshA2a, refreshPtys]);

  // Global keyboard shortcuts: Cmd/Ctrl+K (Palette), Cmd/Ctrl+` (Terminals), Cmd/Ctrl+, (Settings)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === "`") {
        e.preventDefault();
        setTerminalOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setActiveView("settings");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Persist FIRST, update React state only after backend confirms success.
  const handleSaveSettings = async (next: StrokeSettings) => {
    if (!inTauri) {
      setSettings(next);
      return;
    }
    try {
      const saved = await strokeApi.saveSettings(next);
      setSettings(saved);
    } catch (e) {
      showToast(`Could not save settings: ${String(e)}`, "error");
    }
  };

  const handleApplyA2aPort = async (port: number) => {
    if (!inTauri) return;
    const res = await strokeApi.applyA2aPort(port);
    setSettings(res.settings);
    setA2aStatus(res.a2a);
    await Promise.all([refreshMcp(), refreshA2a()]);
  };

  const handlePickWorkspace = async () => {
    if (!inTauri) return;
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title: "Select Workspace Folder",
    });
    if (typeof selected === "string" && selected) {
      await handleSaveSettings({ ...settings, workspaceDir: selected });
    }
  };

  const handleAddProject = async () => {
    if (!inTauri) return;
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title: "Add Project Folder",
    });
    if (typeof selected !== "string" || !selected) return;
    const name = selected.split(/[/\\]/).filter(Boolean).pop() || selected;
    const existing = projects.find((p) => p.path === selected);
    if (existing) {
      setActiveProjectId(existing.id);
      await handleSaveSettings({ ...settings, workspaceDir: existing.path });
      return;
    }
    const created: WorkspaceProject = {
      id: makeId("proj"),
      name,
      path: selected,
      createdAt: new Date().toISOString(),
    };
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    await handleSaveSettings({ ...settings, workspaceDir: selected });
    showToast(`Added project ${name}`);
  };

  const handleLaunchAgent = async (agentId: AgentId, popOut: boolean, loginMode = false) => {
    if (!inTauri) return;
    try {
      const existing = !loginMode
        ? sessions.find((s) => s.agentId === agentId && s.running)
        : undefined;
      let info = existing;
      if (!info) {
        const extraArgs =
          loginMode && agentId === "freebuff"
            ? ["login"]
            : loginMode && agentId === "opencode"
              ? ["auth", "login"]
              : loginMode && agentId === "kilo"
                ? ["account", "login"]
                : [];
        const title = loginMode
          ? `${agentId.charAt(0).toUpperCase() + agentId.slice(1)} Sign-In`
          : agentId.charAt(0).toUpperCase() + agentId.slice(1);
        info = await strokeApi.ptySpawnAgent(
          agentId,
          settings.workspaceDir || undefined,
          extraArgs,
          title
        );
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

  const handleStartFreshOauth = async (agentId: AgentId) => {
    if (!inTauri) return;
    try {
      const info = await strokeApi.startFreshOauth(agentId);
      await Promise.all([refreshPtys(), refreshEnv()]);
      setActivePtyId(info.id);
      await strokeApi.openTerminalWindow(info.id, info.agentId, info.title);
      showToast(`Opened brand-new OAuth for ${agentId} — it will switch to Ready automatically.`);
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const handleInstallCli = async (cliId: string) => {
    await strokeApi.installCliTool(cliId);
    await Promise.all([refreshEnv(), refreshSkills()]);
    showToast(`Installed ${cliId} & synced skills — opening brand-new OAuth window`);
    await handleStartFreshOauth(cliId as AgentId);
  };

  const handleUpgradeNode = async () => {
    if (!inTauri) return;
    setUpgradingNode(true);
    try {
      const nextEnv = await strokeApi.upgradeNode();
      setEnv(nextEnv);
      showToast(`Node.js upgraded to ${nextEnv.nodeVersion ?? "latest"}`);
    } catch (e) {
      showToast(`Node upgrade failed: ${String(e)}`, "error");
    } finally {
      setUpgradingNode(false);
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

  const handleNewChat = () => {
    setActiveConversationId(null);
    setChatError(null);
    setActiveView("chat");
  };

  const handleSend = async (prompt: string, attachments: SavedAttachment[]) => {
    if (!inTauri) return;
    setChatError(null);
    setSending(true);
    const now = new Date().toISOString();
    const skillsMentioned = extractSkillMentions(prompt);
    const userMsg: ChatMessage = {
      id: makeId("user"),
      role: "user",
      text: prompt,
      timestamp: now,
      skillsMentioned,
      attachments: attachments.length > 0 ? attachments : undefined,
    };

    let convId = activeConversationId;
    if (!convId) {
      convId = makeId("chat");
      const newConv: SavedConversation = {
        id: convId,
        projectId: activeProjectId,
        title: titleFromPrompt(prompt),
        messages: [toSavedMessage(userMsg)],
        createdAt: now,
        updatedAt: now,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(convId);
      activeConversationIdRef.current = convId;
    } else {
      const cid = convId;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === cid
            ? {
                ...c,
                messages: [...c.messages, toSavedMessage(userMsg)],
                updatedAt: now,
              }
            : c
        )
      );
    }

    activeTurnConvIdRef.current = convId;
    try {
      const res = await strokeApi.chatSubmit(prompt, settings.routingMode, attachments);
      messageConvMapRef.current.set(res.messageId, convId);
      await refreshPtys();
      if (res.escalated) void refreshA2a();
    } catch (e) {
      activeTurnConvIdRef.current = null;
      setChatError(String(e));
      setSending(false);
    }
  };

  const handleCancelChat = async () => {
    if (!inTauri) return;
    await strokeApi.chatCancel();
    setSending(false);
  };

  const activeConversation = conversations.find((c) => c.id === activeConversationId) ?? null;
  const activeMessages: ChatMessage[] = activeConversation
    ? activeConversation.messages.map((m, idx, arr) => {
        const msg = fromSavedMessage(m);
        if (sending && idx === arr.length - 1 && msg.role === "assistant") {
          msg.pending = true;
        }
        return msg;
      })
    : [];
  const activeProject =
    projects.find((p) => p.id === (activeConversation?.projectId ?? activeProjectId)) ?? null;

  if (!inTauri) {
    return (
      <div className="stroke-canvas stroke-hero-aurora flex h-screen w-screen flex-col items-center justify-center p-8 text-center">
        <StrokeLogo size="lg" />
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight">
          Stroke is a native desktop app
        </h1>
        <p className="mt-2 max-w-md text-sm text-[var(--stroke-ink-muted)]">
          Download the macOS (<code>.dmg</code>), Windows (<code>.exe</code>), or Linux installer — no web app or CLI.
        </p>
      </div>
    );
  }

  if (showSetup) {
    return (
      <SetupWizard
        env={env}
        apiKeysStatus={apiKeysStatus}
        upgradingNode={upgradingNode}
        onUpgradeNode={handleUpgradeNode}
        onRefreshEnv={refreshEnv}
        onSaveApiKeys={handleSaveApiKeys}
        onOpenCliOauth={handleStartFreshOauth}
        onComplete={async () => {
          const s = await strokeApi.getSettings();
          setSettings(s);
          setShowSetup(false);
          await Promise.all([
            refreshSkills(),
            refreshMcp(),
            refreshA2a(),
            refreshEnv(),
            refreshApiKeys(),
          ]);
        }}
      />
    );
  }

  return (
    <div className="stroke-canvas flex h-screen w-screen overflow-hidden">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={(pid) => {
          setActiveProjectId(pid);
          const proj = projects.find((p) => p.id === pid);
          if (proj) void handleSaveSettings({ ...settings, workspaceDir: proj.path });
        }}
        onAddProject={() => void handleAddProject()}
        onDeleteProject={(pid) => {
          setProjects((prev) => prev.filter((p) => p.id !== pid));
          if (activeProjectId === pid) setActiveProjectId(null);
        }}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => {
          setActiveConversationId(id);
          setChatError(null);
        }}
        onNewChat={handleNewChat}
        onDeleteConversation={(id) => {
          setConversations((prev) => prev.filter((c) => c.id !== id));
          if (activeConversationId === id) setActiveConversationId(null);
        }}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        a2aStatus={a2aStatus}
        updateAvailable={Boolean(updateInfo?.updateAvailable)}
        updatePhase={updatePhase}
        updateVersion={updateInfo?.latestVersion ?? null}
        onRestartToUpdate={() => void runRestartToUpdate()}
        darkMode={darkMode}
        onToggleDarkMode={() =>
          void handleSaveSettings({ ...settings, theme: darkMode ? "light" : "dark" })
        }
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <main className="min-h-0 flex-1 overflow-hidden">
          {activeView === "chat" ? (
            <UnifiedChatView
              chatTitle={activeConversation?.title ?? "New chat"}
              projectName={activeProject?.name ?? null}
              messages={activeMessages}
              skills={skills}
              a2aSnapshot={a2aSnapshot}
              routingMode={settings.routingMode}
              prefillText={composerPrefill}
              onClearPrefill={() => setComposerPrefill(null)}
              onChangeRoutingMode={(m) => void handleSaveSettings({ ...settings, routingMode: m })}
              onSend={handleSend}
              onCancel={handleCancelChat}
              onOpenSwarm={() => {
                setSettingsTab("swarm");
                setActiveView("settings");
              }}
              onOpenFreebuffTerminal={() => void handleStartFreshOauth("freebuff")}
              sending={sending}
              error={chatError}
            />
          ) : (
            <SettingsView
              activeTab={settingsTab}
              onSelectTab={setSettingsTab}
              onBackToChat={() => setActiveView("chat")}
              settings={settings}
              env={env}
              apiKeysStatus={apiKeysStatus}
              a2aStatus={a2aStatus}
              a2aSnapshot={a2aSnapshot}
              sessions={sessions}
              skills={skills}
              mcpServers={mcpServers}
              updateInfo={updateInfo}
              updatePhase={updatePhase}
              updateError={updateError}
              updateProgress={updateProgress}
              checkingUpdate={checkingUpdate}
              downloadingUpdate={downloadingUpdate}
              upgradingNode={upgradingNode}
              onSave={handleSaveSettings}
              onSaveApiKeys={handleSaveApiKeys}
              onApplyA2aPort={handleApplyA2aPort}
              onPickWorkspace={handlePickWorkspace}
              onReopenSetup={() => setShowSetup(true)}
              onRefreshEnv={refreshEnv}
              onUpgradeNode={handleUpgradeNode}
              onInstallCli={handleInstallCli}
              onStartFreshOauth={handleStartFreshOauth}
              onLaunchAgent={handleLaunchAgent}
              onSpawnShell={handleSpawnShell}
              onKillPty={handleKillPty}
              onPopOutSession={async (s) => {
                await strokeApi.openTerminalWindow(s.id, s.agentId, s.title);
              }}
              onToggleTerminalDrawer={() => setTerminalOpen((v) => !v)}
              onRefreshA2a={refreshA2a}
              onStartA2a={async () => {
                await strokeApi.a2aStart();
                await refreshA2a();
              }}
              onStopA2a={async () => {
                await strokeApi.a2aStop();
                await refreshA2a();
              }}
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
              onRefreshSkills={refreshSkills}
              onUseSkillInStudio={(skillId) => {
                setComposerPrefill(`@${skillId} `);
                setActiveView("chat");
                showToast(`Inserted @${skillId} into composer`);
              }}
              onRefreshMcp={refreshMcp}
              onUpsertMcp={async (srv) => {
                const res = await strokeApi.mcpUpsertAll(srv);
                await refreshMcp();
                return res;
              }}
              onRemoveMcp={async (id) => {
                const res = await strokeApi.mcpRemoveAll(id);
                await refreshMcp();
                return res;
              }}
              onSyncA2aMcp={async () => {
                const res = await strokeApi.mcpSyncA2a();
                await refreshMcp();
                return res;
              }}
              onCheckUpdate={async () => {
                await runUpdateCheck(false, false);
              }}
              onDownloadUpdate={async () => {
                await runDownloadUpdate();
              }}
              onRestartToUpdate={runRestartToUpdate}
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
        onNewChat={handleNewChat}
        onOpenSettings={(tab) => {
          setSettingsTab(tab);
          setActiveView("settings");
        }}
        onLaunchAgent={(id, pop) => void handleLaunchAgent(id, pop)}
        onUseSkill={(skillId) => {
          setComposerPrefill(`@${skillId} `);
          setActiveView("chat");
          showToast(`Inserted @${skillId} into composer`);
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
