import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  ArrowUp,
  Blocks,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Folder,
  Image as ImageIcon,
  MonitorUp,
  Plus,
  Square,
  X,
} from "lucide-react";
import { formatAgentBadge } from "../lib/router";
import { isTauriRuntime, strokeApi } from "../lib/tauri";
import type {
  A2ASnapshot,
  ChatMessage,
  RoutingMode,
  SavedAttachment,
  SkillSummary,
} from "../types/stroke";

interface UnifiedChatViewProps {
  chatTitle: string;
  projectName: string | null;
  messages: ChatMessage[];
  skills: SkillSummary[];
  a2aSnapshot: A2ASnapshot | null;
  routingMode: RoutingMode;
  prefillText: string | null;
  onClearPrefill: () => void;
  onChangeRoutingMode: (mode: RoutingMode) => void;
  onSend: (prompt: string, attachments: SavedAttachment[]) => Promise<void>;
  onCancel: () => Promise<void>;
  onOpenSwarm: () => void;
  onOpenFreebuffTerminal: () => void;
  sending: boolean;
  error: string | null;
}

const QUICK_PROMPTS = [
  "Build a Roblox R15 combat system",
  "Create a Blender low-poly sword pipeline",
  "Design a clean game inventory HUD",
  "Audit remotes & DataStore security",
];

function fileNameFromPath(p: string): string {
  return p.split(/[/\\]/).filter(Boolean).pop() || p;
}

type MarkdownBlock =
  | { type: "paragraph"; lines: string[] }
  | { type: "code"; lang: string; code: string }
  | { type: "list"; ordered: boolean; start: number; items: { text: string; indent: number }[] };

function parseMarkdownBlocks(raw: string): MarkdownBlock[] {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line separates blocks
    if (line.trim().length === 0) {
      i += 1;
      continue;
    }

    // Fenced code block (``` or ~~~), allowing unclosed blocks while streaming
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})([^\n]*)$/);
    if (fenceMatch) {
      const fenceChar = fenceMatch[1][0];
      const fenceLen = fenceMatch[1].length;
      const lang = fenceMatch[2].trim().split(/\s+/)[0] ?? "";
      const codeLines: string[] = [];
      i += 1;

      while (i < lines.length) {
        const candidate = lines[i];
        const closeMatch = candidate.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
        if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
          i += 1;
          break;
        }
        codeLines.push(candidate);
        i += 1;
      }

      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // Bullet or numbered list block
    const bulletMatch = line.match(/^( *)[-*]\s+(\S.*)$/);
    const orderedMatch = line.match(/^( *)(\d+)\.\s+(\S.*)$/);
    if (bulletMatch || orderedMatch) {
      const ordered = Boolean(orderedMatch);
      const start = orderedMatch ? Math.max(1, Number.parseInt(orderedMatch[2], 10) || 1) : 1;
      const items: { text: string; indent: number }[] = [];

      while (i < lines.length) {
        const current = lines[i];
        if (ordered) {
          const m = current.match(/^( *)(\d+)\.\s+(\S.*)$/);
          if (!m) break;
          items.push({ text: m[3], indent: Math.min(3, Math.floor(m[1].length / 2)) });
        } else {
          const m = current.match(/^( *)[-*]\s+(\S.*)$/);
          if (!m) break;
          items.push({ text: m[2], indent: Math.min(3, Math.floor(m[1].length / 2)) });
        }
        i += 1;
      }

      blocks.push({ type: "list", ordered, start, items });
      continue;
    }

    // Paragraph (preserves single line breaks until blank line, fence, or list)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i];
      if (current.trim().length === 0) break;
      if (/^ {0,3}(`{3,}|~{3,})([^\n]*)$/.test(current)) break;
      if (/^( *)[-*]\s+(\S.*)$/.test(current)) break;
      if (/^( *)(\d+)\.\s+(\S.*)$/.test(current)) break;
      paraLines.push(current);
      i += 1;
    }

    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", lines: paraLines });
    }
  }

  return blocks;
}

function renderInlineMarkdown(text: string, allowBold = true, keyPrefix = ""): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let idx = 0;

  while (cursor < text.length) {
    const tick = text.indexOf("`", cursor);
    const bold = allowBold ? text.indexOf("**", cursor) : -1;

    let nextType: "code" | "bold" | null = null;
    let nextPos = text.length;

    if (tick !== -1 && tick < nextPos) {
      nextType = "code";
      nextPos = tick;
    }
    if (bold !== -1 && bold < nextPos) {
      nextType = "bold";
      nextPos = bold;
    }

    if (!nextType) {
      nodes.push(text.slice(cursor));
      break;
    }

    if (nextPos > cursor) {
      nodes.push(text.slice(cursor, nextPos));
    }

    if (nextType === "code") {
      const closeTick = text.indexOf("`", nextPos + 1);
      if (closeTick === -1 || closeTick === nextPos + 1) {
        nodes.push("`");
        cursor = nextPos + 1;
      } else {
        nodes.push(
          <code
            key={`${keyPrefix}c${idx++}`}
            className="rounded-[5px] border border-[var(--stroke-border)] bg-zinc-200/55 px-1.5 py-[1px] font-mono text-[0.87em] text-zinc-800 dark:bg-white/[0.07] dark:text-zinc-200"
          >
            {text.slice(nextPos + 1, closeTick)}
          </code>
        );
        cursor = closeTick + 1;
      }
    } else {
      const closeBold = text.indexOf("**", nextPos + 2);
      const inner = closeBold !== -1 ? text.slice(nextPos + 2, closeBold) : "";
      if (
        closeBold === -1 ||
        inner.trim().length === 0 ||
        inner.startsWith(" ") ||
        inner.endsWith(" ")
      ) {
        nodes.push("**");
        cursor = nextPos + 2;
      } else {
        nodes.push(
          <strong
            key={`${keyPrefix}b${idx++}`}
            className="font-semibold text-zinc-950 dark:text-white"
          >
            {renderInlineMarkdown(inner, false, `${keyPrefix}b${idx}`)}
          </strong>
        );
        cursor = closeBold + 2;
      }
    }
  }

  return nodes;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-white/[0.08] bg-[#141418] text-zinc-100 shadow-sm dark:border-[var(--stroke-border)] dark:bg-[#0d0d11]">
      <div className="flex h-8 items-center justify-between gap-2 border-b border-white/[0.06] px-3.5">
        <span className="truncate font-mono text-[10.5px] font-medium lowercase tracking-wide text-zinc-400">
          {lang}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={copied ? "Code copied" : "Copy code"}
          className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="stroke-scrollbar overflow-x-auto px-3.5 py-3 font-mono text-[12.5px] leading-[1.6] text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MarkdownContent({ text }: { text: string }) {
  const blocks = useMemo(() => parseMarkdownBlocks(text), [text]);

  return (
    <div className="min-w-0 space-y-2.5 text-[14px] leading-[1.68]">
      {blocks.map((block, bIdx) => {
        if (block.type === "code") {
          return <CodeBlock key={`b-${bIdx}`} lang={block.lang} code={block.code} />;
        }

        if (block.type === "list") {
          const ListTag = block.ordered ? "ol" : "ul";
          return (
            <ListTag
              key={`b-${bIdx}`}
              start={block.ordered ? block.start : undefined}
              className={`space-y-1 pl-5 marker:text-[var(--stroke-ink-muted)] ${
                block.ordered ? "list-decimal" : "list-disc"
              }`}
            >
              {block.items.map((item, itemIdx) => (
                <li
                  key={`l-${bIdx}-${itemIdx}`}
                  className="break-words pl-0.5"
                  style={
                    item.indent > 0 ? { marginLeft: `${item.indent * 1.1}rem` } : undefined
                  }
                >
                  {renderInlineMarkdown(item.text, true, `l-${bIdx}-${itemIdx}-`)}
                </li>
              ))}
            </ListTag>
          );
        }

        return (
          <p key={`b-${bIdx}`} className="whitespace-pre-wrap break-words">
            {block.lines.map((line, lIdx) => (
              <Fragment key={`p-${bIdx}-${lIdx}`}>
                {lIdx > 0 && <br />}
                {renderInlineMarkdown(line, true, `p-${bIdx}-${lIdx}-`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export default function UnifiedChatView({
  chatTitle,
  projectName,
  messages,
  skills,
  a2aSnapshot,
  routingMode,
  prefillText,
  onClearPrefill,
  onChangeRoutingMode,
  onSend,
  onCancel,
  onOpenSwarm,
  onOpenFreebuffTerminal,
  sending,
  error,
}: UnifiedChatViewProps) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<SavedAttachment[]>([]);
  const [plusOpen, setPlusOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedActivity, setExpandedActivity] = useState<Record<string, boolean>>({});
  const [dismissedMention, setDismissedMention] = useState(false);
  const [screenActive, setScreenActive] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);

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

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlusOpen(false);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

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

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setScreenActive(false);
  };

  const captureScreenFrame = async (label = "Screen snapshot") => {
    const video = screenVideoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
    const canvas = document.createElement("canvas");
    // Cap width at 1600px so PNG stays compact and fast to attach
    const scale = Math.min(1, 1600 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/png");
    try {
      const saved = isTauriRuntime()
        ? await strokeApi.attachImagePng(dataUrl, label)
        : {
            id: `screen-${Date.now()}`,
            kind: "screen" as const,
            name: label,
            path: "screen-snapshot.png",
            previewDataUrl: dataUrl,
          };
      setAttachments((prev) => [...prev, saved]);
      setAttachError(null);
    } catch (err) {
      setAttachError(String(err));
    }
  };

  const handleStartScreenShare = async () => {
    setPlusOpen(false);
    setAttachError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setAttachError("Screen sharing is not supported in this webview environment.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      screenStreamRef.current = stream;
      setScreenActive(true);
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.addEventListener("ended", () => stopScreenShare());
      }
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        await screenVideoRef.current.play();
        // Give the decoder a brief frame tick then grab an immediate snapshot
        window.setTimeout(() => void captureScreenFrame("Screen share frame"), 220);
      }
    } catch (err) {
      const msg = String(err);
      if (!msg.toLowerCase().includes("abort") && !msg.toLowerCase().includes("cancel")) {
        setAttachError(`Screen share cancelled or blocked: ${msg}`);
      }
    }
  };

  const handleAddFiles = async () => {
    setPlusOpen(false);
    setAttachError(null);
    if (!isTauriRuntime()) return;
    try {
      const picked = await openDialog({ multiple: true, directory: false, title: "Add Files" });
      const paths = Array.isArray(picked) ? picked : typeof picked === "string" ? [picked] : [];
      if (paths.length === 0) return;
      setAttachments((prev) => [
        ...prev,
        ...paths.map((p) => ({
          id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: "file" as const,
          name: fileNameFromPath(p),
          path: p,
        })),
      ]);
    } catch (err) {
      setAttachError(String(err));
    }
  };

  const handleAddFolder = async () => {
    setPlusOpen(false);
    setAttachError(null);
    if (!isTauriRuntime()) return;
    try {
      const picked = await openDialog({ multiple: false, directory: true, title: "Add Folder" });
      if (typeof picked !== "string" || !picked) return;
      setAttachments((prev) => [
        ...prev,
        {
          id: `folder-${Date.now()}`,
          kind: "folder",
          name: fileNameFromPath(picked),
          path: picked,
        },
      ]);
    } catch (err) {
      setAttachError(String(err));
    }
  };

  const handleImagesPicked = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setAttachError(null);
    for (const file of Array.from(files)) {
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Could not read image"));
          reader.readAsDataURL(file);
        });
        const saved = isTauriRuntime()
          ? await strokeApi.attachImagePng(dataUrl, file.name)
          : {
              id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              kind: "image" as const,
              name: file.name,
              path: file.name,
              previewDataUrl: dataUrl,
            };
        setAttachments((prev) => [...prev, saved]);
      } catch (err) {
        setAttachError(String(err));
      }
    }
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  const handleSubmit = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if ((!text && attachments.length === 0) || sending) return;
    const toSend = [...attachments];
    setInput("");
    setAttachments([]);
    setDismissedMention(false);
    setPlusOpen(false);
    await onSend(text || "Analyze the attached files/screen.", toSend);
  };

  const copyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1400);
    } catch {
      // Clipboard unavailable
    }
  };

  const activeTeamTasks = a2aSnapshot
    ? a2aSnapshot.stats.inProgressTasks +
      a2aSnapshot.stats.openTasks +
      a2aSnapshot.stats.needsReviewTasks
    : 0;

  const isEmpty = messages.length === 0;

  const composerElement = (
    <div className={`w-full ${isEmpty ? "max-w-[680px]" : "max-w-3xl"} mx-auto`}>
      {(error || attachError) && (
        <div
          role="alert"
          className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-700 dark:text-red-300"
        >
          <span className="truncate">{error || attachError}</span>
          {attachError && (
            <button
              type="button"
              onClick={() => setAttachError(null)}
              aria-label="Dismiss error"
              className="shrink-0 opacity-80 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Active Screen-Share Control Bar */}
      {screenActive && (
        <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs">
          <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-200">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            <span className="font-medium">Screen share active</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void captureScreenFrame("Screen frame")}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-indigo-500/30 bg-white/70 px-2 text-[11px] font-medium text-indigo-900 hover:bg-white dark:bg-white/10 dark:text-white cursor-pointer"
            >
              <Camera className="h-3 w-3" />
              <span>Capture Frame</span>
            </button>
            <button
              type="button"
              onClick={stopScreenShare}
              className="inline-flex h-6 items-center rounded-md px-2 text-[11px] font-medium text-red-600 hover:bg-red-500/10 dark:text-red-300 cursor-pointer"
            >
              Stop
            </button>
          </div>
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
              role="option"
              aria-selected={false}
              onClick={() => insertSkillMention(s.id)}
              className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Blocks className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                <span className="truncate font-mono font-medium text-zinc-900 dark:text-zinc-100">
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

      {/* Pill / Rounded Composer Shell */}
      <div className="stroke-composer-shell relative px-3 py-2.5">
        {/* Attachment Preview Chips */}
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5 px-1">
            {attachments.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--stroke-border)] bg-zinc-100/80 px-2 py-1 text-[11px] dark:bg-white/[0.055]"
              >
                {att.previewDataUrl ? (
                  <img
                    src={att.previewDataUrl}
                    alt={att.name}
                    className="h-4 w-4 rounded object-cover"
                  />
                ) : att.kind === "folder" ? (
                  <Folder className="h-3 w-3 text-[var(--stroke-ink-muted)]" />
                ) : (
                  <FileText className="h-3 w-3 text-[var(--stroke-ink-muted)]" />
                )}
                <span className="max-w-[140px] truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                  aria-label={`Remove ${att.name}`}
                  className="text-[var(--stroke-ink-muted)] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2">
          {/* + Attachment & Screen-Share Button */}
          <div ref={plusMenuRef} className="relative shrink-0 pb-0.5">
            <button
              type="button"
              onClick={() => setPlusOpen((v) => !v)}
              aria-label="Add files, images, or share screen"
              aria-haspopup="menu"
              aria-expanded={plusOpen}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-white/[0.08] dark:hover:text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>

            {plusOpen && (
              <div
                role="menu"
                className="absolute bottom-10 left-0 z-30 w-52 overflow-hidden rounded-xl border border-[var(--stroke-border)] bg-white p-1.5 shadow-2xl dark:bg-[#16161b]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleAddFiles()}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.07] cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 text-[var(--stroke-ink-muted)]" />
                  <span>Add files</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleAddFolder()}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.07] cursor-pointer"
                >
                  <Folder className="h-3.5 w-3.5 text-[var(--stroke-ink-muted)]" />
                  <span>Add folder</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPlusOpen(false);
                    imageInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.07] cursor-pointer"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--stroke-ink-muted)]" />
                  <span>Add images</span>
                </button>
                <div className="my-1 border-t border-[var(--stroke-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleStartScreenShare()}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.07] cursor-pointer"
                >
                  <MonitorUp className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Share screen / tab</span>
                </button>
              </div>
            )}
          </div>

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setDismissedMention(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setDismissedMention(true);
                setPlusOpen(false);
                return;
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder={isEmpty ? "Ask Stroke anything…" : "Reply… (@ for skills)"}
            aria-label="Prompt composer"
            className="max-h-40 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed text-zinc-950 placeholder:text-[var(--stroke-ink-muted)] focus:outline-none dark:text-zinc-100"
          />

          {/* Compact Routing Mode Select */}
          <select
            aria-label="Agent routing mode"
            value={routingMode}
            onChange={(e) => onChangeRoutingMode(e.target.value as RoutingMode)}
            className="h-8 shrink-0 rounded-lg bg-transparent px-1.5 text-[11.5px] font-medium text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100 cursor-pointer focus:outline-none"
          >
            <option value="auto">Auto</option>
            <option value="solo">Solo</option>
            <option value="team">Team</option>
          </select>

          {/* Send or Stop */}
          {sending ? (
            <button
              type="button"
              onClick={() => void onCancel()}
              aria-label="Stop generation"
              title="Stop"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 cursor-pointer"
            >
              <Square className="h-3 w-3 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!input.trim() && attachments.length === 0}
              onClick={() => void handleSubmit()}
              aria-label="Send message"
              className="stroke-primary-gradient inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full disabled:opacity-30 cursor-pointer"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Hidden inputs for image selection & live screen-share frame capture */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => void handleImagesPicked(e.target.files)}
      />
      <video ref={screenVideoRef} muted playsInline className="hidden" />
    </div>
  );

  return (
    <div className="stroke-hero-aurora stroke-grain relative flex h-full flex-col overflow-hidden">
      {/* Ultra-Minimal Top Bar */}
      <header className="relative z-10 flex h-12 shrink-0 items-center justify-between px-5">
        <div className="flex min-w-0 items-center gap-2 text-[13px]">
          {!isEmpty && (
            <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
              {chatTitle}
            </span>
          )}
          {projectName && (
            <span className="shrink-0 rounded-md bg-zinc-200/60 px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--stroke-ink-muted)] dark:bg-white/[0.06]">
              {projectName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeTeamTasks > 0 && (
            <button
              type="button"
              onClick={onOpenSwarm}
              className="inline-flex h-6 items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>A2A · {activeTeamTasks}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Canvas: Centered Minimal Hero OR Active Chat Stream */}
      {isEmpty ? (
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 pb-16">
          <h1 className="font-display text-3xl font-medium tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-[34px]">
            Ready to <span className="stroke-gradient-text">build?</span>
          </h1>
          <div className="mt-7 w-full">{composerElement}</div>
          <div className="mt-5 flex max-w-[680px] flex-wrap items-center justify-center gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void handleSubmit(q)}
                className="rounded-full border border-[var(--stroke-border)] bg-white/55 px-3 py-1 text-[11.5px] text-[var(--stroke-ink-muted)] hover:bg-zinc-100 hover:text-zinc-900 dark:bg-white/[0.025] dark:hover:bg-white/[0.06] dark:hover:text-zinc-100 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="stroke-scrollbar relative z-10 flex-1 overflow-y-auto px-6 py-6">
            <div role="log" aria-label="Conversation messages" className="mx-auto max-w-3xl space-y-6">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                const showActivity = Boolean(expandedActivity[msg.id]);
                const activityId = `activity-${msg.id}`;
                const hasText = msg.text.trim().length > 0;
                const badgeLabel = formatAgentBadge(msg.activeAgents, msg.escalated);

                return (
                  <div
                    key={msg.id}
                    className={`group flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {isUser ? (
                      <div className="max-w-[82%] space-y-2 rounded-2xl bg-zinc-900 px-4 py-2.5 text-sm leading-relaxed text-white dark:bg-white/[0.08] dark:text-zinc-100">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {msg.attachments.map((att) => (
                              <span
                                key={att.id}
                                className="inline-flex items-center gap-1.5 rounded-md bg-white/12 px-2 py-0.5 text-[11px]"
                              >
                                {att.previewDataUrl ? (
                                  <img
                                    src={att.previewDataUrl}
                                    alt={att.name}
                                    className="h-5 w-5 rounded object-cover"
                                  />
                                ) : (
                                  <FileText className="h-3 w-3 opacity-80" />
                                )}
                                <span className="max-w-[140px] truncate">{att.name}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                      </div>
                    ) : (
                      <div className="min-w-0 w-full max-w-[92%] space-y-2 text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--stroke-border)] bg-white/60 px-2 py-0.5 font-medium text-zinc-700 dark:bg-white/[0.045] dark:text-zinc-300">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                msg.escalated ? "bg-indigo-400" : "bg-emerald-400"
                              }`}
                            />
                            {badgeLabel}
                          </span>
                          {msg.pending && hasText && (
                            <span className="stroke-shimmer-text text-[11px]">streaming…</span>
                          )}
                          {msg.cancelled && (
                            <span className="text-[11px] text-[var(--stroke-ink-muted)]">
                              stopped
                            </span>
                          )}
                          {!msg.pending && hasText && (
                            <button
                              type="button"
                              onClick={() => void copyMessage(msg.id, msg.text)}
                              aria-label={copiedId === msg.id ? "Response copied" : "Copy response"}
                              className="ml-auto rounded p-1 text-[var(--stroke-ink-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          )}
                        </div>

                        {msg.pending && !hasText ? (
                          <div
                            role="status"
                            aria-live="polite"
                            className="inline-flex items-center gap-2.5 py-0.5 text-[13.5px] text-[var(--stroke-ink-muted)]"
                          >
                            <span className="inline-flex items-center gap-1" aria-hidden="true">
                              {[0, 180, 360].map((delay) => (
                                <span
                                  key={delay}
                                  className="h-1.5 w-1.5 rounded-full bg-current opacity-40 animate-pulse"
                                  style={{
                                    animationDelay: `${delay}ms`,
                                    animationDuration: "1.2s",
                                  }}
                                />
                              ))}
                            </span>
                            <span className="stroke-shimmer-text">Thinking…</span>
                          </div>
                        ) : hasText ? (
                          <MarkdownContent text={msg.text} />
                        ) : (
                          <div className="text-[14px] leading-[1.68] text-[var(--stroke-ink-muted)]">
                            No output returned.
                          </div>
                        )}

                        {msg.authRequired && (
                          <button
                            type="button"
                            onClick={onOpenFreebuffTerminal}
                            className="stroke-primary-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Complete Freebuff Sign-In</span>
                          </button>
                        )}

                        {msg.rawActivity && msg.rawActivity.trim().length > 0 && (
                          <div className="pt-0.5">
                            <button
                              type="button"
                              aria-expanded={showActivity}
                              aria-controls={activityId}
                              onClick={() =>
                                setExpandedActivity((prev) => ({
                                  ...prev,
                                  [msg.id]: !prev[msg.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 rounded px-1 py-0.5 -ml-1 text-[11px] text-[var(--stroke-ink-muted)] hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
                            >
                              {showActivity ? (
                                <ChevronDown className="h-3 w-3" />
                              ) : (
                                <ChevronRight className="h-3 w-3" />
                              )}
                              <span>{msg.pending ? "Activity (live)" : "Activity"}</span>
                            </button>
                            {showActivity && (
                              <pre
                                id={activityId}
                                role="region"
                                aria-label={msg.pending ? "Live agent activity" : "Agent activity"}
                                className="stroke-scrollbar mt-1.5 max-h-52 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[var(--stroke-border)] bg-zinc-900/[0.04] p-3 font-mono text-[11px] leading-relaxed text-zinc-700 dark:bg-[#0d0d11] dark:text-zinc-400"
                              >
                                {msg.rawActivity}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          </div>

          <div className="relative z-20 shrink-0 px-6 pb-5 pt-2">{composerElement}</div>
        </>
      )}
    </div>
  );
}
