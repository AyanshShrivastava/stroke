import { useState } from "react";
import {
  CheckCircle2,
  Globe,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Terminal,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { parseKeyValueLines, validateMcpServerId, validateMcpUrl } from "../lib/router";
import type { McpSyncSummary, UnifiedMcpServer } from "../types/stroke";

interface McpHubViewProps {
  servers: UnifiedMcpServer[];
  onRefresh: () => Promise<void>;
  onUpsert: (server: UnifiedMcpServer) => Promise<McpSyncSummary>;
  onRemove: (serverId: string) => Promise<McpSyncSummary>;
  onSyncA2a: () => Promise<McpSyncSummary>;
}

const CLIENT_LABELS = [
  { id: "freebuff", name: "Freebuff" },
  { id: "opencode", name: "OpenCode" },
  { id: "freepi", name: "Freepi" },
  { id: "kilo", name: "Kilo" },
];

export default function McpHubView({
  servers,
  onRefresh,
  onUpsert,
  onRemove,
  onSyncA2a,
}: McpHubViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [serverId, setServerId] = useState("");
  const [transport, setTransport] = useState<"http" | "stdio">("http");
  const [url, setUrl] = useState("");
  const [command, setCommand] = useState("");
  const [argsRaw, setArgsRaw] = useState("");
  const [kvRaw, setKvRaw] = useState("");
  const [saving, setSaving] = useState(false);
  const [lastSummary, setLastSummary] = useState<McpSyncSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    const idErr = validateMcpServerId(serverId);
    if (idErr) {
      setError(idErr);
      return;
    }
    if (transport === "http") {
      const urlErr = validateMcpUrl(url);
      if (urlErr) {
        setError(urlErr);
        return;
      }
    } else if (!command.trim()) {
      setError("Command is required for stdio MCP servers.");
      return;
    }

    setSaving(true);
    try {
      const kv = parseKeyValueLines(kvRaw);
      const summary = await onUpsert({
        id: serverId.trim(),
        transport,
        url: transport === "http" ? url.trim() : null,
        command: transport === "stdio" ? command.trim() : null,
        args: transport === "stdio" ? argsRaw.split(/\s+/).filter(Boolean) : [],
        env: transport === "stdio" ? kv : {},
        headers: transport === "http" ? kv : {},
        enabled: true,
        syncedClients: [],
        isManagedA2a: false,
      });
      setLastSummary(summary);
      setShowAdd(false);
      setServerId("");
      setUrl("");
      setCommand("");
      setArgsRaw("");
      setKvRaw("");
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--stroke-border)] px-5">
        <div>
          <h1 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
            Unified MCP Hub
          </h1>
          <p className="text-[11px] text-[var(--stroke-ink-muted)]">
            Add once — automatically written to Freebuff, OpenCode, Freepi & Kilo configs with backups.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            aria-label="Refresh MCP servers"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--stroke-border)] hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void onSyncA2a().then(setLastSummary)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <Lock className="h-3 w-3" />
            <span>Repair A2A MCP</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setShowAdd(true);
            }}
            className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add MCP Server</span>
          </button>
        </div>
      </header>

      <div className="stroke-scrollbar flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-4xl space-y-4">
          {lastSummary && (
            <div className="rounded-xl border border-[var(--stroke-border)] bg-zinc-50/80 p-3.5 dark:bg-white/[0.025]">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Sync report for <span className="font-mono">{lastSummary.serverId}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {lastSummary.results.map((r) => (
                  <div
                    key={r.clientId}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                      r.ok
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300"
                    }`}
                    title={r.configPath}
                  >
                    {r.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
                    <span className="truncate font-medium">{r.clientName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {servers.length === 0 ? (
            <div className="stroke-surface-card rounded-2xl p-10 text-center space-y-2">
              <div className="text-sm font-semibold">No MCP servers configured yet</div>
              <p className="text-xs text-[var(--stroke-ink-muted)]">
                Add your first server (e.g., Roblox Studio, Blender, GitHub, or any Streamable HTTP MCP endpoint) and
                Stroke writes it into all 4 CLIs immediately.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {servers.map((srv) => (
                <div
                  key={srv.id}
                  className="stroke-surface-card flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      {srv.transport === "http" ? (
                        <Globe className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
                      ) : (
                        <Terminal className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                      )}
                      <span className="font-mono text-sm font-semibold text-zinc-950 dark:text-white">
                        {srv.id}
                      </span>
                      {srv.isManagedA2a && (
                        <span className="rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-300">
                          Managed Team Hub
                        </span>
                      )}
                    </div>
                    <div className="truncate font-mono text-[11px] text-[var(--stroke-ink-muted)]">
                      {srv.transport === "http"
                        ? srv.url
                        : `${srv.command ?? ""} ${srv.args.join(" ")}`.trim()}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {CLIENT_LABELS.map((c) => {
                        const synced = srv.syncedClients.includes(c.id);
                        return (
                          <span
                            key={c.id}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                              synced
                                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                : "bg-zinc-200/70 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-500"
                            }`}
                          >
                            {synced ? "✓ " : "— "}
                            {c.name}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onUpsert(srv).then(setLastSummary)}
                      className="rounded-lg border border-[var(--stroke-border)] px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      Sync to All 4
                    </button>
                    {!srv.isManagedA2a && (
                      <button
                        type="button"
                        onClick={() => void onRemove(srv.id).then(setLastSummary)}
                        aria-label={`Remove ${srv.id}`}
                        className="rounded-lg p-1.5 text-[var(--stroke-ink-muted)] hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Unified MCP Modal */}
      {showAdd && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add unified MCP server"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl stroke-surface-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Add MCP Server to All 4 CLIs</h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <input
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
              placeholder="Server ID (e.g., blender, roblox-studio, github)"
              className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 font-mono text-xs"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTransport("http")}
                className={`rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                  transport === "http"
                    ? "border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                    : "border-[var(--stroke-border)]"
                }`}
              >
                Streamable HTTP (URL)
              </button>
              <button
                type="button"
                onClick={() => setTransport("stdio")}
                className={`rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                  transport === "stdio"
                    ? "border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                    : "border-[var(--stroke-border)]"
                }`}
              >
                Local Command (stdio)
              </button>
            </div>

            {transport === "http" ? (
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/mcp"
                className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 font-mono text-xs"
              />
            ) : (
              <div className="space-y-2">
                <input
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder="Command (e.g., npx, node, python3)"
                  className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 font-mono text-xs"
                />
                <input
                  value={argsRaw}
                  onChange={(e) => setArgsRaw(e.target.value)}
                  placeholder="Args separated by spaces (e.g., -y @modelcontextprotocol/server-github)"
                  className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 font-mono text-xs"
                />
              </div>
            )}

            <textarea
              rows={3}
              value={kvRaw}
              onChange={(e) => setKvRaw(e.target.value)}
              placeholder={
                transport === "http"
                  ? "Optional headers (one per line: Authorization=Bearer $TOKEN)"
                  : "Optional env vars (one per line: API_KEY=value)"
              }
              className="w-full rounded-lg border border-[var(--stroke-border)] bg-transparent px-3 py-2 font-mono text-xs"
            />

            <p className="text-[11px] text-[var(--stroke-ink-muted)]">
              Writes to <code>~/.agents/mcp.json</code> (Freebuff), <code>~/.config/opencode/opencode.json</code>,{" "}
              <code>~/.free-pi/agent/mcp.json</code> (Freepi), and <code>~/.config/kilo/kilo.jsonc</code>. Backups are
              saved as <code>*.stroke.bak</code>.
            </p>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-[var(--stroke-border)] px-3 py-1.5 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="stroke-primary-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Add & Sync to All 4</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
