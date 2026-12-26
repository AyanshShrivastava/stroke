/**
 * Pure routing, skill-mention, and MCP validation helpers for Stroke.
 */
import type { RoutingMode } from "../types/stroke";

const COMPLEX_MARKERS = [
  "build a",
  "create a",
  "implement",
  "refactor",
  "architecture",
  "multi-file",
  "roblox",
  "blender",
  "unity",
  "godot",
  "unreal",
  "game",
  "vfx",
  "animation",
  "rig",
  "combat",
  "inventory",
  "datastore",
  "pipeline",
  "debug",
  "review",
  "optimize",
];

export function classifyPromptComplexity(prompt: string): "simple" | "complex" {
  const trimmed = prompt.trim();
  if (!trimmed) return "simple";
  if (trimmed.length > 240) return "complex";
  const lower = trimmed.toLowerCase();
  const hits = COMPLEX_MARKERS.filter((m) => lower.includes(m)).length;
  return hits >= 2 ? "complex" : "simple";
}

export function extractSkillMentions(prompt: string): string[] {
  const matches = prompt.match(/@([a-zA-Z0-9][a-zA-Z0-9._-]{1,64})/g);
  if (!matches) return [];
  return [...new Set(matches.map((m) => m.slice(1)))];
}

export function effectiveRoutingLabel(mode: RoutingMode, escalated?: boolean): string {
  if (escalated) return "A2A Team · 4 Agents";
  if (mode === "team") return "Team Mode · Freebuff → A2A";
  if (mode === "solo") return "Solo · Freebuff";
  return "Auto · Freebuff first";
}

export function formatAgentBadge(
  activeAgents?: string[] | null,
  escalated?: boolean | null
): string {
  if (escalated) {
    const count = activeAgents && activeAgents.length > 0 ? activeAgents.length : 4;
    return `${count} ${count === 1 ? "AI" : "AIs"} · A2A`;
  }
  if (activeAgents && activeAgents.length > 1) {
    return `${activeAgents.length} AIs`;
  }
  const single = activeAgents?.[0] || "freebuff";
  return single.charAt(0).toUpperCase() + single.slice(1);
}

export function validateMcpServerId(id: string): string | null {
  const trimmed = id.trim();
  if (!trimmed) return "Server ID is required.";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(trimmed)) {
    return "Use letters, numbers, '.', '_', or '-' (start with letter/number).";
  }
  return null;
}

export function validateMcpUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return "URL is required.";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "URL must start with http:// or https://.";
    }
    if (parsed.pathname.toLowerCase().includes("/sse")) {
      return "Freepi requires Streamable HTTP MCP endpoints and rejects legacy /sse URLs.";
    }
    return null;
  } catch {
    return "Enter a valid URL (e.g., https://example.com/mcp).";
  }
}

export function parseKeyValueLines(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

export function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const delta = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (delta < 10) return "just now";
  if (delta < 60) return `${delta}s ago`;
  if (delta < 3600) return `${Math.floor(delta / 60)}m ago`;
  if (delta < 86400) return `${Math.floor(delta / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}
