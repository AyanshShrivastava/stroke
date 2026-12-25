const state = {
  snapshot: null,
  setup: null,
  activeTab: "board",
  activeRail: "feed",
  feedFilter: "all",
  feedSearch: "",
  expandedMessages: new Set(),
  setupTransport: "http",
  setupAgent: "antigravity",
  promptRole: "generic",
  showDone: true,
  showArchived: false,
  goalOpen: false,
  noteOpen: false,
  drawerTaskId: null,
  drawerPanel: null,
  drawerVerdict: null,
  drawerDraft: {},
  peerPopoverId: null,
  peerPinned: null,
  dismissedNoteIds: new Set(),
  lockCleanupAt: 0,
};

const $ = (id) => document.getElementById(id);

const STATUS_DOT = {
  // agent statuses
  active: "green",
  reviewing: "amber",
  idle: "faint",
  rate_limited: "red",
  offline: "faint",
  // task statuses
  open: "sky",
  in_progress: "green",
  needs_review: "amber",
  done: "emerald",
  archived: "faint",
};

const STATUS_LABEL = {
  active: "active",
  reviewing: "review",
  idle: "idle",
  rate_limited: "rate limited",
  offline: "offline",
  open: "open",
  in_progress: "in progress",
  needs_review: "review",
  done: "done",
};

const PEER_ORDER = ["freebuff", "opencode", "freepi", "kilo", "antigravity", "copilot", "deepai-code"];
const PEER_SHORT = { antigravity: "Antigravity", freebuff: "Freebuff", copilot: "Copilot", opencode: "OpenCode", freepi: "Freepi", kilo: "Kilo", "deepai-code": "DeepAI Code" };

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function relativeTime(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 5) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem("a2a-hub-prefs") || "{}");
    if (typeof raw.showDone === "boolean") state.showDone = raw.showDone;
    if (typeof raw.showArchived === "boolean") state.showArchived = raw.showArchived;
    if (Array.isArray(raw.dismissedNoteIds)) state.dismissedNoteIds = new Set(raw.dismissedNoteIds);
  } catch {
    /* ignore */
  }
}

function savePrefs() {
  try {
    localStorage.setItem(
      "a2a-hub-prefs",
      JSON.stringify({
        showDone: state.showDone,
        showArchived: state.showArchived,
        dismissedNoteIds: [...state.dismissedNoteIds],
      })
    );
  } catch {
    /* ignore */
  }
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add("hidden"), 2400);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Copied ${label}`);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast(`Copied ${label}`);
  }
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.reason || `Request failed (${res.status})`);
  }
  return data;
}

function openModal(title, htmlContent) {
  $("modal-title").textContent = title;
  $("modal-body").innerHTML = htmlContent;
  $("modal-backdrop").classList.remove("hidden");
}

function closeModal() {
  $("modal-backdrop").classList.add("hidden");
  $("modal-body").innerHTML = "";
}

function statusDotClass(status) {
  return STATUS_DOT[status] || "faint";
}

function statusLabel(status) {
  return STATUS_LABEL[status] || String(status || "").replace("_", " ");
}

function statusPill(status, labelOverride) {
  return `<span class="status-pill"><span class="dot dot-${statusDotClass(status)}"></span>${escapeHtml(labelOverride || statusLabel(status))}</span>`;
}

/* ---------- Topbar peers + popover ---------- */
function orderedAgents(snap) {
  const list = snap?.agents || [];
  const map = new Map(list.map((a) => [a.agentId, a]));
  const out = [];
  for (const id of PEER_ORDER) {
    if (map.has(id)) out.push(map.get(id));
  }
  for (const a of list) {
    if (!PEER_ORDER.includes(a.agentId)) out.push(a);
  }
  return out;
}

function renderPeerPills(snap) {
  const locksByAgent = new Map();
  for (const l of snap.locks || []) {
    if (!locksByAgent.has(l.ownerAgentId)) locksByAgent.set(l.ownerAgentId, []);
    locksByAgent.get(l.ownerAgentId).push(l);
  }

  $("peer-pills").innerHTML = orderedAgents(snap)
    .map((agent) => {
      const lcks = locksByAgent.get(agent.agentId) || [];
      const open = state.peerPopoverId === agent.agentId && !$("peer-popover").classList.contains("hidden");
      return `
        <button class="peer-pill ${open ? "open" : ""}" data-peer="${escapeHtml(agent.agentId)}" type="button"
          aria-haspopup="dialog" title="${escapeHtml(agent.displayName)} · ${escapeHtml(statusLabel(agent.status))}">
          <span class="dot dot-${statusDotClass(agent.status)}"></span>
          <span>${escapeHtml(PEER_SHORT[agent.agentId] || agent.displayName)}</span>
          ${lcks.length ? `<span class="peer-lock-count">🔒${lcks.length}</span>` : ""}
        </button>
      `;
    })
    .join("");
}

function renderPeerPopover() {
  const pop = $("peer-popover");
  const snap = state.snapshot;
  if (!snap || !state.peerPopoverId) {
    pop.classList.add("hidden");
    return;
  }
  const agent = (snap.agents || []).find((a) => a.agentId === state.peerPopoverId);
  if (!agent) {
    pop.classList.add("hidden");
    return;
  }
  const locks = (snap.locks || []).filter((l) => l.ownerAgentId === agent.agentId);
  const caps = (agent.capabilities || [])
    .map((c) => `<span class="chip">${escapeHtml(c)}</span>`)
    .join("");

  pop.innerHTML = `
    <div class="pop-head">
      <div>
        <div class="pop-name"><span class="dot dot-${statusDotClass(agent.status)}"></span>${escapeHtml(agent.displayName)}</div>
        <div class="pop-id">@${escapeHtml(agent.agentId)} · ${escapeHtml(statusLabel(agent.status))}</div>
      </div>
      <button class="icon-btn" id="pop-close" type="button" aria-label="Close peer popover">✕</button>
    </div>
    <div class="pop-msg">${escapeHtml(agent.statusMessage || "Ready")}</div>
    <div>
      <div class="pop-section-label">Capabilities</div>
      <div class="pop-chips">${caps || `<span class="muted-sm">None listed</span>`}</div>
    </div>
    <div>
      <div class="pop-section-row">
        <div class="pop-section-label">Active locks</div>
        ${locks.length ? `<button class="link-btn" data-cleanup-locks type="button">Cleanup</button>` : ""}
      </div>
      <div class="pop-locks">
        ${
          locks.length
            ? locks
                .map(
                  (l) => `
              <div class="pop-lock-row">
                <code title="${escapeHtml(l.purpose || "Locked")}">${escapeHtml(l.resource)}</code>
                <button class="link-btn" data-release-lock="${escapeHtml(l.resource)}" type="button">Release</button>
              </div>`
                )
                .join("")
            : `<span class="muted-sm">No active locks</span>`
        }
      </div>
    </div>
    <div class="pop-foot">
      <span>Last seen ${escapeHtml(relativeTime(agent.lastSeenAt))}</span>
      <span>
        ${agent.currentTaskId ? `<button class="link-btn" data-open-task="${escapeHtml(agent.currentTaskId)}" type="button">Working: ${escapeHtml(agent.currentTaskId)}</button> · ` : ""}
        <button class="link-btn" data-inspect-agent="${escapeHtml(agent.agentId)}" type="button">Agent Card</button>
      </span>
    </div>
  `;
  pop.classList.remove("hidden");

  const pill = document.querySelector(`.peer-pill[data-peer="${CSS.escape(agent.agentId)}"]`);
  if (pill) {
    const rect = pill.getBoundingClientRect();
    const width = 320;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    pop.style.left = `${left}px`;
    pop.style.top = `${rect.bottom + 6}px`;
  }
}

function openPeerPopover(agentId, pinned) {
  cancelPeerClose();
  state.peerPopoverId = agentId;
  if (pinned) state.peerPinned = agentId;
  renderPeerPills(state.snapshot);
  renderPeerPopover();
}

function closePeerPopover() {
  cancelPeerClose();
  state.peerPopoverId = null;
  state.peerPinned = null;
  $("peer-popover").classList.add("hidden");
  if (state.snapshot) renderPeerPills(state.snapshot);
}

let peerCloseTimer = null;
function schedulePeerClose() {
  clearTimeout(peerCloseTimer);
  peerCloseTimer = setTimeout(() => {
    if (!state.peerPinned) closePeerPopover();
  }, 160);
}
function cancelPeerClose() {
  clearTimeout(peerCloseTimer);
}

/* ---------- Context bar ---------- */
function latestHumanNote(snap) {
  const hs = snap.humanNoteState;
  if (hs) {
    const note = hs.pinnedNote || null;
    if (!note || state.dismissedNoteIds.has(note.id)) return null;
    return note;
  }
  const dismissedFromServer = Array.isArray(snap.dismissedNoteIds) ? snap.dismissedNoteIds : [];
  const notes = (snap.recentMessages || []).filter(
    (m) =>
      m.kind === "human_note" &&
      !state.dismissedNoteIds.has(m.id) &&
      !dismissedFromServer.includes(m.id)
  );
  const pinnedId = snap.pinnedNoteId || snap.pinnedNote?.id || null;
  if (pinnedId) {
    const pinned = notes.find((m) => m.id === pinnedId);
    if (pinned) return pinned;
    if (snap.pinnedNote && snap.pinnedNote.id) return snap.pinnedNote;
  }
  return notes.length ? notes[notes.length - 1] : null;
}

function renderContextBar(snap) {
  const { charter, stats } = snap;
  $("goal-preview").textContent = `${charter.projectName} — ${charter.goal}`;
  $("charter-project-name").textContent = charter.projectName;
  $("charter-goal").textContent = charter.goal;
  $("charter-notes").textContent = charter.notes || "";
  $("charter-notes").classList.toggle("hidden", !charter.notes);

  const ws = $("charter-workspace");
  if (charter.targetWorkspace) {
    ws.textContent = charter.targetWorkspace;
    ws.classList.remove("hidden");
  } else {
    ws.classList.add("hidden");
  }

  $("goal-detail").classList.toggle("hidden", !state.goalOpen);
  $("goal-toggle").setAttribute("aria-expanded", String(state.goalOpen));

  $("stats-strip").innerHTML = `
    <span><strong>${stats.onlineAgents}</strong>online</span>
    <span><strong>${stats.openTasks}</strong>open</span>
    <span><strong>${stats.inProgressTasks}</strong>active</span>
    <span><strong>${stats.needsReviewTasks}</strong>review</span>
    <span><strong>${stats.doneTasks}</strong>done</span>
    <span><strong>${stats.activeLocks}</strong>locks</span>
  `;

  const note = latestHumanNote(snap);
  const banner = $("human-note-banner");
  if (note) {
    banner.classList.remove("hidden");
    $("note-preview").textContent = note.body;
    $("human-note-meta").textContent = `${note.toAgent ? `To @${note.toAgent}` : "To all peers"} · ${formatTime(note.createdAt)}`;
    $("human-note-body").textContent = note.body;
    $("note-detail").classList.toggle("hidden", !state.noteOpen);
    $("note-toggle").setAttribute("aria-expanded", String(state.noteOpen));
  } else {
    banner.classList.add("hidden");
    state.noteOpen = false;
  }
}

/* ---------- Kanban ---------- */
function locksForTask(task, locks) {
  return (locks || []).filter(
    (l) => l.taskId === task.id || (task.targetResources || []).includes(l.resource)
  );
}

function renderKanban(snap) {
  const columns = { open: [], in_progress: [], needs_review: [], done: [] };
  const archived = [];

  for (const t of snap.tasks || []) {
    if (t.archived) {
      archived.push(t);
      continue;
    }
    if (columns[t.status]) columns[t.status].push(t);
  }

  const taskMsgCount = new Map();
  for (const m of snap.recentMessages || []) {
    if (m.taskId) taskMsgCount.set(m.taskId, (taskMsgCount.get(m.taskId) || 0) + 1);
  }

  const cardHtml = (t, isArchived = false) => {
    const lcks = locksForTask(t, snap.locks);
    const resCount = (t.targetResources || []).length;
    const msgCount = taskMsgCount.get(t.id) || 0;
    const owner = t.claimedBy
      ? `<span class="owner-pill owner-${escapeHtml(t.claimedBy)}">@${escapeHtml(t.claimedBy)}</span>`
      : `<span class="owner-pill owner-none">Unclaimed</span>`;

    const pendingHandoff = t.latestHandoff && !t.latestHandoff.pickedUpBy && t.status === "open";
    const metaBits = [];
    if (lcks.length) metaBits.push(`<span class="lock-indicator" title="Locked: ${escapeHtml(lcks.map((l) => l.resource).join(", "))}">🔒 ${lcks.length}</span>`);
    if (resCount) metaBits.push(`<span title="${resCount} target resource${resCount === 1 ? "" : "s"}">${resCount} res</span>`);
    if (msgCount) metaBits.push(`<span title="${msgCount} message${msgCount === 1 ? "" : "s"}">${msgCount} msg</span>`);
    if (pendingHandoff) metaBits.push(`<span class="meta-dot dot-amber" title="Handoff waiting for pickup"></span>`);
    if (t.reviewOutcome === "approved") metaBits.push(`<span class="meta-dot dot-green" title="Approved by @${escapeHtml(t.reviewedBy)}"></span>`);
    if (t.reviewOutcome === "changes_requested") metaBits.push(`<span class="meta-dot dot-red" title="Changes requested by @${escapeHtml(t.reviewedBy)}"></span>`);

    return `
      <article class="task-card ${isArchived ? "archived" : ""}" data-open-task="${escapeHtml(t.id)}" role="button" tabindex="0"
        aria-label="${escapeHtml(t.id)} ${escapeHtml(t.title)}">
        <div class="task-card-top">
          <span class="task-id">${escapeHtml(t.id)}</span>
          <span class="prio-dot prio-${escapeHtml(t.priority)}" title="${escapeHtml(t.priority)} priority"></span>
        </div>
        <div class="task-title">${escapeHtml(t.title)}</div>
        <div class="task-card-foot">
          ${owner}
          <span class="task-card-meta">${metaBits.join("")}</span>
        </div>
      </article>
    `;
  };

  for (const [status, list] of Object.entries(columns)) {
    $(`count-${status}`).textContent = String(list.length);
    const colEl = $(`col-${status}`);
    let html = "";

    if (status === "done") {
      if (!state.showDone) {
        html = `<div class="empty-state">Done tasks hidden</div>`;
        if (state.showArchived && archived.length) {
          html += `<div class="col-subhead">Archived (${archived.length})</div>` + archived.map((t) => cardHtml(t, true)).join("");
        }
      } else {
        html = list.length
          ? list.map((t) => cardHtml(t)).join("")
          : archived.length && !state.showArchived
            ? `<div class="empty-state">No done tasks</div>`
            : "";
        if (state.showArchived && archived.length) {
          html += `<div class="col-subhead">Archived (${archived.length})</div>` + archived.map((t) => cardHtml(t, true)).join("");
        }
        if (!html) html = `<div class="empty-state">No tasks</div>`;
      }
    } else if (list.length === 0) {
      html = `<div class="empty-state">No tasks</div>`;
    } else {
      html = list.map((t) => cardHtml(t)).join("");
    }

    colEl.innerHTML = html;
  }

  const activeTotal = Object.values(columns).reduce((n, l) => n + l.length, 0);
  $("board-summary").textContent = `${activeTotal} active · ${archived.length} archived`;
  $("toggle-done").classList.toggle("active", state.showDone);
  $("toggle-done").setAttribute("aria-pressed", String(state.showDone));
  $("toggle-archived").classList.toggle("active", state.showArchived);
  $("toggle-archived").setAttribute("aria-pressed", String(state.showArchived));
}

/* ---------- Feed ---------- */
function messageMatchesFilter(m) {
  switch (state.feedFilter) {
    case "human":
      return m.kind === "human_note" || m.fromAgent === "human";
    case "review":
      return m.kind === "review" || m.kind === "critique";
    case "handoff":
      return m.kind === "handoff";
    case "direct":
      return Boolean(m.toAgent);
    default:
      return true;
  }
}

function messageMatchesSearch(m, q) {
  if (!q) return true;
  const hay = [
    m.body,
    m.fromAgent,
    m.toAgent,
    m.kind,
    m.taskId,
    m.metadata?.doneSummary,
    m.metadata?.remainingWork,
    m.metadata?.nextStep,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

function messageBodyText(m) {
  if (m.kind === "handoff" && m.metadata && m.metadata.doneSummary) {
    const meta = m.metadata;
    const touched = Array.isArray(meta.touchedResources) && meta.touchedResources.length
      ? `\nTouched: ${meta.touchedResources.join(", ")}`
      : "";
    return `${m.body}\nDone: ${meta.doneSummary}\nRemaining: ${meta.remainingWork || ""}${touched}\nNext: ${meta.nextStep || ""}`;
  }
  return m.body;
}

function renderFeed(snap) {
  const messages = snap.recentMessages || [];
  $("feed-count").textContent = String(messages.length);
  const q = state.feedSearch.trim().toLowerCase();
  const filtered = messages.filter((m) => messageMatchesFilter(m) && messageMatchesSearch(m, q));

  const el = $("feed-list");
  if (filtered.length === 0) {
    el.innerHTML = `<div class="empty-state">${messages.length ? "No events match this filter." : "No A2A events yet."}</div>`;
    return;
  }

  el.innerHTML = [...filtered]
    .reverse()
    .map((m) => {
      const fullText = messageBodyText(m);
      const isLong = fullText.length > 220 || fullText.split("\n").length > 3;
      const expanded = state.expandedMessages.has(m.id);
      const target = m.toAgent ? `<span class="feed-to">→ @${escapeHtml(m.toAgent)}</span>` : "";
      const taskChip = m.taskId
        ? `<button class="task-chip-btn" data-open-task="${escapeHtml(m.taskId)}" type="button">${escapeHtml(m.taskId)}</button>`
        : "";
      return `
        <article class="feed-item kind-${escapeHtml(m.kind)}" data-msg-id="${escapeHtml(m.id)}">
          <div class="feed-head">
            <div class="feed-actors">
              <span class="dot dot-${m.kind === "human_note" ? "amber" : m.kind === "handoff" ? "amber" : m.kind === "review" || m.kind === "critique" ? "sky" : "faint"}"></span>
              <span class="feed-from">@${escapeHtml(m.fromAgent)}</span>
              ${target}
              <span class="kind-pill">${escapeHtml(m.kind.replace("_", " "))}</span>
              ${taskChip}
            </div>
            <span class="feed-time" title="${escapeHtml(formatTime(m.createdAt))}">${escapeHtml(relativeTime(m.createdAt))}</span>
          </div>
          <div class="feed-body ${isLong && !expanded ? "clamped" : ""}">${escapeHtml(fullText)}</div>
          ${isLong ? `<button class="expand-btn" data-expand-msg="${escapeHtml(m.id)}" type="button">${expanded ? "Collapse" : "Expand"}</button>` : ""}
        </article>
      `;
    })
    .join("");
}

/* ---------- Decisions ---------- */
function renderDecisions(snap) {
  const list = snap.decisions || [];
  $("decisions-count").textContent = String(list.length);
  const el = $("decisions-list");
  if (list.length === 0) {
    el.innerHTML = `<div class="empty-state">No blackboard decisions yet.</div>`;
    return;
  }
  el.innerHTML = list
    .map((d) => {
      const endorsers = (d.endorsedBy || []).map((a) => `@${escapeHtml(a)}`).join(" ");
      return `
        <article class="decision-item">
          <div class="feed-head">
            <span class="task-id">${escapeHtml(d.id)}</span>
            <span class="status-pill"><span class="dot dot-${d.status === "agreed" ? "green" : "amber"}"></span>${escapeHtml(d.status)}</span>
          </div>
          <div class="decision-title">${escapeHtml(d.title)}</div>
          <div class="feed-body">${escapeHtml(d.decision)}</div>
          ${d.rationale ? `<div class="muted-sm">${escapeHtml(d.rationale)}</div>` : ""}
          <div class="decision-foot">
            <span>${escapeHtml(endorsers || "No endorsements yet")}</span>
            <span class="feed-time">${escapeHtml(relativeTime(d.updatedAt))}</span>
          </div>
        </article>
      `;
    })
    .join("");
}

/* ---------- Handoffs ---------- */
function renderHandoffs(snap) {
  const list = snap.handoffs || [];
  $("handoffs-count").textContent = String(list.length);
  const el = $("handoffs-list");
  if (list.length === 0) {
    el.innerHTML = `<div class="empty-state">No handoffs yet.</div>`;
    return;
  }
  el.innerHTML = list
    .map((h) => {
      const picked = h.pickedUpBy
        ? `<span class="status-pill"><span class="dot dot-green"></span>picked up</span>`
        : `<span class="status-pill"><span class="dot dot-amber"></span>waiting</span>`;
      return `
        <article class="handoff-item">
          <div class="feed-head">
            <div class="feed-actors">
              <span class="task-id">${escapeHtml(h.id)}</span>
              <span class="feed-from">@${escapeHtml(h.fromAgent)}</span>
              ${h.taskId ? `<button class="task-chip-btn" data-open-task="${escapeHtml(h.taskId)}" type="button">${escapeHtml(h.taskId)}</button>` : ""}
              <span class="kind-pill">${escapeHtml(h.reason.replace("_", " "))}</span>
            </div>
            ${picked}
          </div>
          <div class="handoff-grid">
            <div><strong>Done:</strong> ${escapeHtml(h.doneSummary)}</div>
            <div><strong>Next:</strong> ${escapeHtml(h.nextStep)}</div>
            ${h.pickedUpBy ? `<div><strong>Picked up by:</strong> @${escapeHtml(h.pickedUpBy)}</div>` : ""}
          </div>
        </article>
      `;
    })
    .join("");
}

/* ---------- Setup ---------- */
function renderSetup() {
  if (!state.setup) return;
  const { configs, prompts } = state.setup;
  const agentsMap = new Map((state.snapshot?.agents || []).map((a) => [a.agentId, a]));
  const keys = ["freebuff", "opencode", "freepi", "kilo", "antigravity", "copilot", "deepai-code"];
  if (!keys.includes(state.setupAgent)) state.setupAgent = "antigravity";

  const tabs = keys
    .map((key) => {
      const peer = agentsMap.get(key);
      const status = peer ? peer.status : "offline";
      return `
        <button class="setup-agent-tab ${state.setupAgent === key ? "active" : ""}" data-setup-agent="${key}" type="button">
          <span class="dot dot-${statusDotClass(status)}"></span>${escapeHtml(configs[key].name)}
        </button>
      `;
    })
    .join("");

  const key = state.setupAgent;
  const cfg = configs[key];
  const peer = agentsMap.get(key);
  const status = peer ? peer.status : "offline";
  const jsonPayload = JSON.stringify(
    state.setupTransport === "stdio" ? cfg.stdioJson : cfg.json,
    null,
    2
  );

  $("setup-agent-tabs").innerHTML = tabs;

  $("setup-config-panel").innerHTML = `
    <div class="setup-agent-head">
      <div class="setup-agent-name">
        <span class="dot dot-${statusDotClass(status)}"></span>${escapeHtml(cfg.name)}
        <span class="setup-agent-id">@${escapeHtml(cfg.agentId)}</span>
      </div>
      ${statusPill(status)}
    </div>
    <div class="setup-meta-row">
      <div class="drawer-section-label">Config path</div>
      <div class="setup-path">${escapeHtml(cfg.configPath)}</div>
      <div class="muted-sm">${escapeHtml(cfg.note)}</div>
    </div>
    <div class="drawer-section-label">${state.setupTransport === "stdio" ? "Stdio bridge JSON" : "Streamable HTTP MCP JSON"}</div>
    <pre class="code-block" id="cfg-json-${key}">${escapeHtml(jsonPayload)}</pre>
    <div class="setup-copy-row">
      <button class="btn btn-secondary btn-sm" data-copy-config="${key}" type="button">Copy ${escapeHtml(cfg.name)} JSON</button>
    </div>
  `;

  $("toggle-http").classList.toggle("active", state.setupTransport === "http");
  $("toggle-stdio").classList.toggle("active", state.setupTransport === "stdio");

  $("starter-prompt-pre").textContent = prompts[state.promptRole] || prompts.generic;
}

/* ---------- Slide-over Task Drawer ---------- */
function openDrawer(taskId) {
  state.drawerTaskId = taskId;
  state.drawerPanel = null;
  state.drawerVerdict = null;
  state.drawerDraft = {};
  renderDrawer(true);
  $("drawer-backdrop").classList.add("open");
  $("task-drawer").classList.add("open");
  $("task-drawer").setAttribute("aria-hidden", "false");
}

function closeDrawer() {
  state.drawerTaskId = null;
  state.drawerPanel = null;
  state.drawerVerdict = null;
  state.drawerDraft = {};
  $("drawer-backdrop").classList.remove("open");
  $("task-drawer").classList.remove("open");
  $("task-drawer").setAttribute("aria-hidden", "true");
}

function renderDrawer(force = false) {
  const snap = state.snapshot;
  if (!state.drawerTaskId || !snap) return;
  const task = (snap.tasks || []).find((t) => t.id === state.drawerTaskId);
  if (!task) {
    closeDrawer();
    return;
  }
  const bodyEl = $("drawer-body");
  if (!force && bodyEl.contains(document.activeElement)) return;
  const prevScroll = bodyEl.scrollTop;

  $("drawer-task-id").textContent = task.id;
  $("drawer-prio").className = `prio-dot prio-${task.priority}`;
  const statusKey = task.archived ? "archived" : task.status;
  $("drawer-status").className = "status-pill";
  $("drawer-status").innerHTML = `<span class="dot dot-${statusDotClass(statusKey)}"></span>${escapeHtml(statusKey === "archived" ? "archived" : statusLabel(task.status))}`;

  const taskMsgs = (snap.recentMessages || []).filter((m) => m.taskId === task.id);
  const msgHtml = taskMsgs.length
    ? taskMsgs
        .map(
          (m) => `
        <div class="feed-item kind-${escapeHtml(m.kind)}">
          <div class="feed-head">
            <div class="feed-actors">
              <span class="feed-from">@${escapeHtml(m.fromAgent)}</span>
              ${m.toAgent ? `<span class="feed-to">→ @${escapeHtml(m.toAgent)}</span>` : ""}
              <span class="kind-pill">${escapeHtml(m.kind.replace("_", " "))}</span>
            </div>
            <span class="feed-time">${escapeHtml(formatTime(m.createdAt))}</span>
          </div>
          <div class="feed-body">${escapeHtml(messageBodyText(m))}</div>
        </div>`
        )
        .join("")
    : `<div class="empty-state">No messages in this task thread yet.</div>`;

  const parts = [];
  parts.push(`<h2 class="drawer-title">${escapeHtml(task.title)}</h2>`);
  if (task.description) parts.push(`<p class="drawer-desc">${escapeHtml(task.description)}</p>`);

  parts.push(`
    <div class="drawer-meta-grid">
      <div class="drawer-meta-cell"><span>Claimed by</span><span>${task.claimedBy ? `@${escapeHtml(task.claimedBy)}` : "Unclaimed"}</span></div>
      <div class="drawer-meta-cell"><span>Created by</span><span>@${escapeHtml(task.createdBy)}</span></div>
      <div class="drawer-meta-cell"><span>Reviewer</span><span>${task.reviewedBy ? `@${escapeHtml(task.reviewedBy)}` : "—"}</span></div>
      <div class="drawer-meta-cell"><span>Version</span><span>v${escapeHtml(task.version)} · ${escapeHtml(relativeTime(task.updatedAt))}</span></div>
    </div>
  `);

  if ((task.targetResources || []).length) {
    parts.push(`
      <div>
        <div class="drawer-section-label">Target resources</div>
        <div class="drawer-chips">${task.targetResources
          .map((r) => `<span class="chip chip-mono">${escapeHtml(r)}</span>`)
          .join("")}</div>
      </div>
    `);
  }

  if (task.archived) {
    parts.push(`<div class="callout archived"><span class="callout-title">Archived</span>This task is archived and hidden from the board by default.</div>`);
  }

  if (task.reviewNotes) {
    parts.push(`
      <div class="callout ${task.reviewOutcome === "approved" ? "approved" : "changes"}">
        <span class="callout-title">Review · ${escapeHtml(task.reviewOutcome || "note")} by @${escapeHtml(task.reviewedBy || "peer")}</span>
        <span>${escapeHtml(task.reviewNotes)}</span>
      </div>
    `);
  }

  if (task.latestHandoff) {
    const h = task.latestHandoff;
    parts.push(`
      <div class="callout handoff">
        <span class="callout-title">Handoff · @${escapeHtml(h.fromAgent)} · ${escapeHtml(h.reason)}${h.pickedUpBy ? ` · picked up by @${escapeHtml(h.pickedUpBy)}` : ""}</span>
        <div class="handoff-grid">
          <div><strong>Done:</strong> ${escapeHtml(h.doneSummary)}</div>
          <div><strong>Remaining:</strong> ${escapeHtml(h.remainingWork)}</div>
          <div><strong>Next step:</strong> ${escapeHtml(h.nextStep)}</div>
        </div>
      </div>
    `);
  }

  // Inline action forms
  if (state.drawerPanel === "submit") {
    const d = state.drawerDraft;
    parts.push(`
      <div class="drawer-form">
        <div class="drawer-form-title">Submit for peer review</div>
        <div class="field">
          <label for="d-summary">Summary of work</label>
          <textarea id="d-summary" data-draft="summary" placeholder="What changed and what peers should verify…">${escapeHtml(d.summary || "")}</textarea>
        </div>
        <div class="drawer-form-actions">
          <button class="btn btn-ghost btn-sm" data-action="cancel-panel" type="button">Cancel</button>
          <button class="btn btn-primary btn-sm" data-action="submit-confirm" type="button">Submit for Review</button>
        </div>
      </div>
    `);
  }

  if (state.drawerPanel === "handoff") {
    const d = state.drawerDraft;
    const reason = d.handoffReason || "session_pause";
    parts.push(`
      <div class="drawer-form">
        <div class="drawer-form-title">Post a handoff</div>
        <div class="field">
          <label for="d-reason">Reason</label>
          <select id="d-reason" data-draft="handoffReason">
            ${["session_pause", "rate_limited", "context_limit", "blocked", "other"]
              .map((r) => `<option value="${r}" ${reason === r ? "selected" : ""}>${r.replace("_", " ")}</option>`)
              .join("")}
          </select>
        </div>
        <div class="field">
          <label for="d-done">Done summary</label>
          <textarea id="d-done" data-draft="handoffDone" placeholder="What is complete…">${escapeHtml(d.handoffDone || "")}</textarea>
        </div>
        <div class="field">
          <label for="d-remaining">Remaining work</label>
          <textarea id="d-remaining" data-draft="handoffRemaining" placeholder="What is left…">${escapeHtml(d.handoffRemaining || "")}</textarea>
        </div>
        <div class="field">
          <label for="d-next">Next step</label>
          <input id="d-next" data-draft="handoffNext" placeholder="Exact next action for the picking peer" value="${escapeHtml(d.handoffNext || "")}" />
        </div>
        <div class="drawer-form-actions">
          <button class="btn btn-ghost btn-sm" data-action="cancel-panel" type="button">Cancel</button>
          <button class="btn btn-primary btn-sm" data-action="handoff-confirm" type="button">Post Handoff</button>
        </div>
      </div>
    `);
  }

  if (state.drawerPanel === "review") {
    const d = state.drawerDraft;
    const verdict = state.drawerVerdict === "changes_requested" ? "changes_requested" : "approved";
    parts.push(`
      <div class="drawer-form">
        <div class="drawer-form-title">${verdict === "approved" ? "Approve task" : "Request changes"}</div>
        <div class="field">
          <label for="d-feedback">Review feedback</label>
          <textarea id="d-feedback" data-draft="feedback" placeholder="${verdict === "approved" ? "What did you verify?" : "What must change before approval?"}">${escapeHtml(d.feedback || "")}</textarea>
        </div>
        <div class="drawer-form-actions">
          <button class="btn btn-ghost btn-sm" data-action="cancel-panel" type="button">Cancel</button>
          <button class="btn ${verdict === "approved" ? "btn-primary" : "btn-danger"} btn-sm" data-action="review-confirm" data-verdict="${verdict}" type="button">
            ${verdict === "approved" ? "Confirm Approval" : "Confirm Request Changes"}
          </button>
        </div>
      </div>
    `);
  }

  parts.push(`
    <div>
      <div class="drawer-section-label">Task thread (${taskMsgs.length})</div>
      <div class="drawer-thread">${msgHtml}</div>
    </div>
  `);
  bodyEl.innerHTML = parts.join("");
  bodyEl.scrollTop = prevScroll;

  // Footer action bar
  const actions = [];
  if (!task.archived) {
    if (task.status === "open") {
      actions.push(`<button class="btn btn-primary btn-sm" data-action="claim" type="button">Claim as Human</button>`);
    }
    if (task.status === "in_progress") {
      actions.push(`<button class="btn btn-primary btn-sm" data-action="submit-panel" type="button">Submit for Review</button>`);
      actions.push(`<button class="btn btn-secondary btn-sm" data-action="handoff-panel" type="button">Handoff</button>`);
    }
    if (task.status === "needs_review") {
      actions.push(`<button class="btn btn-primary btn-sm" data-action="review-panel" data-verdict="approved" type="button">Approve</button>`);
      actions.push(`<button class="btn btn-danger btn-sm" data-action="review-panel" data-verdict="changes_requested" type="button">Request Changes</button>`);
    }
    if (task.status === "done") {
      actions.push(`<button class="btn btn-secondary btn-sm" data-action="reopen" type="button">Reopen</button>`);
    }
  }

  actions.push(`<span class="spacer"></span>`);
  if (task.archived) {
    actions.push(`<button class="btn btn-secondary btn-sm" data-action="unarchive" type="button">Unarchive</button>`);
  } else {
    actions.push(`<button class="btn btn-secondary btn-sm" data-action="archive" type="button">Archive</button>`);
  }
  actions.push(`<button class="btn btn-danger btn-sm" data-action="delete" type="button">Delete</button>`);
  $("drawer-actions").innerHTML = actions.join("");
}

function currentDrawerTask() {
  return (state.snapshot?.tasks || []).find((t) => t.id === state.drawerTaskId) || null;
}

async function refreshSnapshot(forceDrawer = false) {
  state.snapshot = await api("/api/snapshot");
  renderAll();
  if (forceDrawer) renderDrawer(true);
}

async function handleDrawerAction(btn) {
  const action = btn.dataset.action;
  const task = currentDrawerTask();
  if (!task) return;
  const id = encodeURIComponent(task.id);
  const d = state.drawerDraft;

  try {
    if (action === "cancel-panel") {
      state.drawerPanel = null;
      state.drawerVerdict = null;
      renderDrawer(true);
      return;
    }
    if (action === "claim") {
      await api(`/api/tasks/${id}/claim`, {
        method: "POST",
        body: JSON.stringify({ agentId: "human", acquireTargetLocks: true }),
      });
      showToast(`Claimed ${task.id}`);
    } else if (action === "submit-panel") {
      state.drawerPanel = "submit";
      renderDrawer(true);
      setTimeout(() => $("d-summary")?.focus(), 0);
      return;
    } else if (action === "submit-confirm") {
      const summary = String(d.summary || "").trim();
      if (!summary) {
        showToast("Add a summary before submitting");
        return;
      }
      await api(`/api/tasks/${id}/submit-review`, {
        method: "POST",
        body: JSON.stringify({ agentId: task.claimedBy || "human", summary, releaseLocks: true }),
      });
      state.drawerPanel = null;
      state.drawerDraft = {};
      showToast(`Submitted ${task.id} for review`);
    } else if (action === "handoff-panel") {
      state.drawerPanel = "handoff";
      renderDrawer(true);
      return;
    } else if (action === "handoff-confirm") {
      const doneSummary = String(d.handoffDone || "").trim();
      const remainingWork = String(d.handoffRemaining || "").trim();
      const nextStep = String(d.handoffNext || "").trim();
      if (!doneSummary || !remainingWork || !nextStep) {
        showToast("Fill in done, remaining, and next step");
        return;
      }
      await api("/api/handoffs", {
        method: "POST",
        body: JSON.stringify({
          fromAgent: task.claimedBy || "human",
          taskId: task.id,
          reason: d.handoffReason || "session_pause",
          doneSummary,
          remainingWork,
          touchedResources: task.targetResources || [],
          nextStep,
          releaseLocks: true,
        }),
      });
      state.drawerPanel = null;
      state.drawerDraft = {};
      showToast(`Posted handoff for ${task.id}`);
    } else if (action === "review-panel") {
      state.drawerPanel = "review";
      state.drawerVerdict = btn.dataset.verdict || "approved";
      renderDrawer(true);
      setTimeout(() => $("d-feedback")?.focus(), 0);
      return;
    } else if (action === "review-confirm") {
      const verdict = btn.dataset.verdict || "approved";
      const feedback = String(d.feedback || "").trim() || (verdict === "approved" ? "Approved via dashboard" : "");
      if (!feedback) {
        showToast("Add feedback before requesting changes");
        return;
      }
      await api(`/api/tasks/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ reviewerAgentId: "human", verdict, feedback }),
      });
      state.drawerPanel = null;
      state.drawerVerdict = null;
      state.drawerDraft = {};
      showToast(verdict === "approved" ? `Approved ${task.id}` : `Requested changes on ${task.id}`);
    } else if (action === "reopen") {
      await api(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "open" }),
      });
      showToast(`Reopened ${task.id}`);
    } else if (action === "archive") {
      await api(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ archived: true }),
      });
      showToast(`Archived ${task.id}`);
    } else if (action === "unarchive") {
      await api(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ archived: false }),
      });
      showToast(`Unarchived ${task.id}`);
    } else if (action === "delete") {
      await api(`/api/tasks/${id}`, { method: "DELETE" });
      closeDrawer();
      showToast(`Deleted ${task.id}`);
    } else {
      return;
    }
    await refreshSnapshot(true);
  } catch (err) {
    showToast(err.message);
  }
}

/* ---------- Modals ---------- */
function openEditCharterModal() {
  const c = state.snapshot?.charter;
  if (!c) return;
  openModal(
    "Edit Shared Project Goal",
    `
      <form id="form-charter">
        <div class="form-field">
          <label for="f-proj-name">Project Name</label>
          <input id="f-proj-name" required value="${escapeHtml(c.projectName)}" />
        </div>
        <div class="form-field">
          <label for="f-proj-goal">Shared Goal</label>
          <textarea id="f-proj-goal" rows="3" required>${escapeHtml(c.goal)}</textarea>
        </div>
        <div class="form-field">
          <label for="f-proj-ws">Target Workspace Path (optional)</label>
          <input id="f-proj-ws" placeholder="/Users/ayansh/..." value="${escapeHtml(c.targetWorkspace)}" />
        </div>
        <div class="form-field">
          <label for="f-proj-notes">Shared Notes / Constraints</label>
          <textarea id="f-proj-notes" rows="2">${escapeHtml(c.notes)}</textarea>
        </div>
        <div class="modal-actions">
          <button class="btn btn-secondary btn-sm" type="button" id="cancel-modal">Cancel</button>
          <button class="btn btn-primary btn-sm" type="submit">Save Goal</button>
        </div>
      </form>
    `
  );
  $("cancel-modal").addEventListener("click", closeModal);
  $("form-charter").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/charter", {
        method: "PATCH",
        body: JSON.stringify({
          projectName: $("f-proj-name").value,
          goal: $("f-proj-goal").value,
          targetWorkspace: $("f-proj-ws").value,
          notes: $("f-proj-notes").value,
          updatedBy: "human",
        }),
      });
      closeModal();
      showToast("Updated shared goal");
    } catch (err) {
      showToast(err.message);
    }
  });
}

function openNewTaskModal() {
  openModal(
    "New Task",
    `
      <form id="form-new-task">
        <div class="form-field">
          <label for="f-task-title">Title</label>
          <input id="f-task-title" required placeholder="e.g. Polish timeline scrubber for :8501 previewer" />
        </div>
        <div class="form-field">
          <label for="f-task-desc">Description</label>
          <textarea id="f-task-desc" rows="3" placeholder="Acceptance criteria, edge cases, or files involved…"></textarea>
        </div>
        <div class="form-field">
          <label for="f-task-prio">Priority</label>
          <select id="f-task-prio">
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
            <option value="low">Low</option>
          </select>
        </div>
        <div class="form-field">
          <label for="f-task-res">Target resources (comma-separated, optional)</label>
          <input id="f-task-res" placeholder="src/timeline.py, roblox:StarterPlayer/CombatAnim" />
        </div>
        <div class="modal-actions">
          <button class="btn btn-secondary btn-sm" type="button" id="cancel-modal">Cancel</button>
          <button class="btn btn-primary btn-sm" type="submit">Add to Open</button>
        </div>
      </form>
    `
  );
  $("cancel-modal").addEventListener("click", closeModal);
  $("form-new-task").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const resources = $("f-task-res")
        .value.split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await api("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: $("f-task-title").value,
          description: $("f-task-desc").value,
          priority: $("f-task-prio").value,
          targetResources: resources,
          createdBy: "human",
        }),
      });
      closeModal();
      showToast("Task added to board");
    } catch (err) {
      showToast(err.message);
    }
  });
}

function openNewDecisionModal() {
  openModal(
    "Record Decision",
    `
      <form id="form-new-decision">
        <div class="form-field">
          <label for="f-dec-title">Title</label>
          <input id="f-dec-title" required placeholder="e.g. Keep Animation Previewer on localhost:8501" />
        </div>
        <div class="form-field">
          <label for="f-dec-body">Agreed Decision</label>
          <textarea id="f-dec-body" rows="3" required></textarea>
        </div>
        <div class="form-field">
          <label for="f-dec-rat">Rationale</label>
          <textarea id="f-dec-rat" rows="2"></textarea>
        </div>
        <div class="modal-actions">
          <button class="btn btn-secondary btn-sm" type="button" id="cancel-modal">Cancel</button>
          <button class="btn btn-primary btn-sm" type="submit">Record Decision</button>
        </div>
      </form>
    `
  );
  $("cancel-modal").addEventListener("click", closeModal);
  $("form-new-decision").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/decisions", {
        method: "POST",
        body: JSON.stringify({
          title: $("f-dec-title").value,
          decision: $("f-dec-body").value,
          rationale: $("f-dec-rat").value,
          agentId: "human",
          status: "agreed",
        }),
      });
      closeModal();
      showToast("Recorded decision");
    } catch (err) {
      showToast(err.message);
    }
  });
}

/* ---------- Render all ---------- */
function renderAll() {
  if (!state.snapshot) return;
  renderPeerPills(state.snapshot);
  if (state.peerPopoverId) renderPeerPopover();
  renderContextBar(state.snapshot);
  renderKanban(state.snapshot);
  renderFeed(state.snapshot);
  renderDecisions(state.snapshot);
  renderHandoffs(state.snapshot);
  renderSetup();
  renderDrawer(false);
}

/* ---------- Events ---------- */
function bindEvents() {
  // Top-level view tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeTab = btn.dataset.tab;
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
      $("view-board").classList.toggle("active", state.activeTab === "board");
      $("view-setup").classList.toggle("active", state.activeTab === "setup");
    });
  });

  // Peer pills: hover + click popover
  const pills = $("peer-pills");
  pills.addEventListener("click", (e) => {
    const pill = e.target.closest("[data-peer]");
    if (!pill) return;
    e.stopPropagation();
    const id = pill.dataset.peer;
    if (state.peerPinned === id) {
      closePeerPopover();
    } else {
      openPeerPopover(id, true);
    }
  });
  pills.addEventListener("mouseover", (e) => {
    const pill = e.target.closest("[data-peer]");
    if (!pill) return;
    if (state.peerPinned) return;
    if (state.peerPopoverId !== pill.dataset.peer) openPeerPopover(pill.dataset.peer, false);
    else cancelPeerClose();
  });
  pills.addEventListener("mouseout", (e) => {
    const pill = e.target.closest("[data-peer]");
    if (!pill || state.peerPinned) return;
    const to = e.relatedTarget;
    if (to && $("peer-popover").contains(to)) return;
    schedulePeerClose();
  });
  const pop = $("peer-popover");
  pop.addEventListener("mouseenter", cancelPeerClose);
  pop.addEventListener("mouseleave", () => {
    if (!state.peerPinned) schedulePeerClose();
  });
  pop.addEventListener("click", (e) => {
    if (e.target.closest("#pop-close")) closePeerPopover();
  });

  document.addEventListener("click", (e) => {
    if (!state.peerPopoverId) return;
    if (e.target.closest("#peer-pills") || e.target.closest("#peer-popover")) return;
    closePeerPopover();
  });

  // Context bar toggles
  $("goal-toggle").addEventListener("click", () => {
    state.goalOpen = !state.goalOpen;
    renderContextBar(state.snapshot);
  });
  $("note-toggle").addEventListener("click", () => {
    state.noteOpen = !state.noteOpen;
    renderContextBar(state.snapshot);
  });
  $("btn-dismiss-note").addEventListener("click", async () => {
    const note = state.snapshot ? latestHumanNote(state.snapshot) : null;
    if (!note) return;
    state.dismissedNoteIds.add(note.id);
    savePrefs();
    try {
      await api("/api/human-note/dismiss", {
        method: "POST",
        body: JSON.stringify({ seq: note.seq, agentId: "human" }),
      });
    } catch {
      /* optional backend endpoint — local dismiss still works */
    }
    renderAll();
    showToast("Dismissed pinned note");
  });

  // Done / Archived visibility toggles
  $("toggle-done").addEventListener("click", () => {
    state.showDone = !state.showDone;
    savePrefs();
    renderKanban(state.snapshot);
  });
  $("toggle-archived").addEventListener("click", () => {
    state.showArchived = !state.showArchived;
    savePrefs();
    renderKanban(state.snapshot);
  });

  // Rail tabs
  document.querySelectorAll(".rail-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeRail = btn.dataset.rail;
      document.querySelectorAll(".rail-tab").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".rail-panel").forEach((p) => {
        p.classList.toggle("active", p.id === `rail-${state.activeRail}`);
      });
    });
  });

  // Feed filters + search
  $("feed-filters").addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-chip");
    if (!btn) return;
    state.feedFilter = btn.dataset.filter;
    $("feed-filters").querySelectorAll(".filter-chip").forEach((b) => b.classList.toggle("active", b === btn));
    if (state.snapshot) renderFeed(state.snapshot);
  });
  $("feed-search").addEventListener("input", (e) => {
    state.feedSearch = e.target.value;
    if (state.snapshot) renderFeed(state.snapshot);
  });

  // Setup transport, agent tabs, prompt roles
  $("toggle-http").addEventListener("click", () => {
    state.setupTransport = "http";
    renderSetup();
  });
  $("toggle-stdio").addEventListener("click", () => {
    state.setupTransport = "stdio";
    renderSetup();
  });
  $("setup-agent-tabs").addEventListener("click", (e) => {
    const tab = e.target.closest("[data-setup-agent]");
    if (!tab) return;
    state.setupAgent = tab.dataset.setupAgent;
    renderSetup();
  });
  $("prompt-role-pills").addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-chip");
    if (!btn) return;
    state.promptRole = btn.dataset.role;
    $("prompt-role-pills").querySelectorAll(".filter-chip").forEach((b) => b.classList.toggle("active", b === btn));
    renderSetup();
  });
  $("btn-copy-prompt").addEventListener("click", () => {
    copyText($("starter-prompt-pre").textContent || "", "Peer Team Protocol prompt");
  });

  // Global delegated clicks
  document.addEventListener("click", async (e) => {
    const expandBtn = e.target.closest("[data-expand-msg]");
    if (expandBtn) {
      const id = expandBtn.dataset.expandMsg;
      if (state.expandedMessages.has(id)) state.expandedMessages.delete(id);
      else state.expandedMessages.add(id);
      if (state.snapshot) renderFeed(state.snapshot);
      return;
    }

    const taskBtn = e.target.closest("[data-open-task]");
    if (taskBtn) {
      if (taskBtn.closest("#peer-popover")) closePeerPopover();
      openDrawer(taskBtn.dataset.openTask);
      return;
    }

    const inspectBtn = e.target.closest("[data-inspect-agent]");
    if (inspectBtn) {
      const id = inspectBtn.dataset.inspectAgent;
      const peer = state.snapshot?.agents.find((a) => a.agentId === id);
      if (peer) {
        closePeerPopover();
        openModal(`Agent Card · ${peer.displayName}`, `<pre class="code-block">${escapeHtml(JSON.stringify(peer.agentCard, null, 2))}</pre>`);
      }
      return;
    }

    const cleanupBtn = e.target.closest("[data-cleanup-locks]");
    if (cleanupBtn) {
      try {
        const res = await api("/api/locks/cleanup", {
          method: "POST",
          body: JSON.stringify({ actor: "human" }),
        });
        showToast(`Cleared ${res.cleared ?? 0} expired lock(s)`);
        await refreshSnapshot();
        if (state.peerPopoverId) renderPeerPopover();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const relBtn = e.target.closest("[data-release-lock]");
    if (relBtn) {
      try {
        await api("/api/locks/release", {
          method: "POST",
          body: JSON.stringify({ agentId: "human", resources: [relBtn.dataset.releaseLock], force: true }),
        });
        showToast(`Released ${relBtn.dataset.releaseLock}`);
        await refreshSnapshot();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const copyCfgBtn = e.target.closest("[data-copy-config]");
    if (copyCfgBtn) {
      const key = copyCfgBtn.dataset.copyConfig;
      const text = $(`cfg-json-${key}`)?.textContent || "";
      copyText(text, `${key} config JSON`);
    }
  });

  // Card keyboard activation
  $("kanban-board").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-open-task]");
    if (!card) return;
    e.preventDefault();
    openDrawer(card.dataset.openTask);
  });

  // Drawer
  $("drawer-close").addEventListener("click", closeDrawer);
  $("drawer-backdrop").addEventListener("click", closeDrawer);
  $("task-drawer").addEventListener("input", (e) => {
    const el = e.target.closest("[data-draft]");
    if (el) state.drawerDraft[el.dataset.draft] = el.value;
  });
  $("task-drawer").addEventListener("change", (e) => {
    const el = e.target.closest("[data-draft]");
    if (el) state.drawerDraft[el.dataset.draft] = el.value;
  });
  $("task-drawer").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (btn) handleDrawerAction(btn);
  });

  // Modal + header buttons
  $("btn-edit-charter").addEventListener("click", openEditCharterModal);
  $("btn-new-task").addEventListener("click", openNewTaskModal);
  $("btn-new-decision").addEventListener("click", openNewDecisionModal);
  $("modal-close").addEventListener("click", closeModal);
  $("modal-backdrop").addEventListener("click", (e) => {
    if (e.target === $("modal-backdrop")) closeModal();
  });

  // Escape closes topmost layer
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("modal-backdrop").classList.contains("hidden")) closeModal();
    else if ($("task-drawer").classList.contains("open")) closeDrawer();
    else if (state.peerPopoverId) closePeerPopover();
  });

  // Composer mode visibility
  $("composer-mode").addEventListener("change", () => {
    const mode = $("composer-mode").value;
    $("composer-target").classList.toggle("hidden", mode !== "note");
    const ph =
      mode === "goal"
        ? "Enter the new shared project goal…"
        : mode === "task"
          ? "Enter a new task title…"
          : "Message the agents… (Cmd/Ctrl + Enter to send)";
    $("composer-input").placeholder = ph;
  });

  // Auto-grow composer
  $("composer-input").addEventListener("input", (e) => {
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 110)}px`;
  });

  // Composer submit
  const submitComposer = async () => {
    const text = $("composer-input").value.trim();
    if (!text) return;
    const mode = $("composer-mode").value;
    const target = $("composer-target").value;
    $("composer-input").value = "";
    $("composer-input").style.height = "";

    if (mode === "goal") {
      await api("/api/charter", {
        method: "PATCH",
        body: JSON.stringify({ goal: text, updatedBy: "human" }),
      });
      showToast("Updated shared goal");
    } else if (mode === "task") {
      await api("/api/tasks", {
        method: "POST",
        body: JSON.stringify({ title: text, createdBy: "human", priority: "high" }),
      });
      showToast("Proposed new task");
    } else {
      await api("/api/messages", {
        method: "POST",
        body: JSON.stringify({
          fromAgent: "human",
          toAgent: target === "all" ? null : target,
          kind: "human_note",
          body: text,
        }),
      });
      showToast("Sent note to peers");
    }
  };

  $("human-composer").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await submitComposer();
    } catch (err) {
      showToast(err.message);
    }
  });

  $("composer-input").addEventListener("keydown", async (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      try {
        await submitComposer();
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  window.addEventListener("resize", () => {
    if (state.peerPopoverId) renderPeerPopover();
  });
}

/* ---------- SSE ---------- */
function connectSSE() {
  const badge = $("sse-badge");
  const label = $("sse-label");
  const es = new EventSource("/api/events");

  es.addEventListener("open", () => {
    badge.className = "sse-badge live";
    label.textContent = "Live";
  });

  es.addEventListener("snapshot", (ev) => {
    state.snapshot = JSON.parse(ev.data);
    renderAll();
  });

  es.addEventListener("hub_event", (ev) => {
    const payload = JSON.parse(ev.data);
    if (payload.snapshot) {
      state.snapshot = payload.snapshot;
      renderAll();
    }
  });

  es.addEventListener("error", () => {
    badge.className = "sse-badge connecting";
    label.textContent = "Reconnecting";
  });
}

async function init() {
  loadPrefs();
  bindEvents();
  const port = window.location.port || "80";
  $("port-badge").textContent = `:${port}`;
  $("port-badge").title = `A2A Hub on port ${port} · isolated from :8501 previewer`;

  const [snapshot, setup] = await Promise.all([api("/api/snapshot"), api("/api/setup")]);
  state.snapshot = snapshot;
  state.setup = setup;
  renderAll();
  connectSSE();
}

init().catch((err) => {
  console.error(err);
  showToast(`Init failed: ${err.message}`);
});
