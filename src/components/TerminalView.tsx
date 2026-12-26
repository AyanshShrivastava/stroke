import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { strokeApi } from "../lib/tauri";

interface TerminalViewProps {
  ptyId: string;
  darkMode: boolean;
}

export default function TerminalView({ ptyId, darkMode }: TerminalViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 13,
      lineHeight: 1.35,
      allowProposedApi: false,
      scrollback: 5000,
      theme: darkMode
        ? {
            background: "#0c0c0f",
            foreground: "#e4e4e7",
            cursor: "#a5b4fc",
            selectionBackground: "rgba(129, 140, 248, 0.32)",
            black: "#18181b",
            brightBlack: "#52525b",
            red: "#f87171",
            green: "#4ade80",
            yellow: "#fbbf24",
            blue: "#60a5fa",
            magenta: "#c084fc",
            cyan: "#2dd4bf",
            white: "#f4f4f5",
          }
        : {
            background: "#fbfaf7",
            foreground: "#18181b",
            cursor: "#4f46e5",
            selectionBackground: "rgba(79, 70, 229, 0.2)",
            black: "#18181b",
            brightBlack: "#71717a",
            red: "#dc2626",
            green: "#16a34a",
            yellow: "#d97706",
            blue: "#2563eb",
            magenta: "#9333ea",
            cyan: "#0d9488",
            white: "#f4f4f5",
          },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(new WebLinksAddon());
    term.open(el);
    termRef.current = term;

    const syncSize = () => {
      try {
        fitAddon.fit();
        void strokeApi.ptyResize(ptyId, term.cols, term.rows);
      } catch {
        // Ignore transient unmount resize
      }
    };

    const inputDisposable = term.onData((data) => {
      void strokeApi.ptyWrite(ptyId, data);
    });

    // Subscribe to live output FIRST into a buffer before loading history so
    // bytes arriving during startup are neither lost nor duplicated.
    let cancelled = false;
    let historyReady = false;
    const pendingChunks: string[] = [];
    let unlistenOutput: (() => void) | undefined;
    let unlistenExit: (() => void) | undefined;

    void (async () => {
      const outFn = await strokeApi.onPtyOutput((ev) => {
        if (ev.id !== ptyId) return;
        if (!historyReady) {
          pendingChunks.push(ev.data);
        } else {
          term.write(ev.data);
        }
      });
      if (cancelled) {
        outFn();
        return;
      }
      unlistenOutput = outFn;

      const exitFn = await strokeApi.onPtyExit((ev) => {
        if (ev.id === ptyId) {
          term.writeln(`\r\n\x1b[90m[process exited with code ${ev.exitCode ?? "unknown"}]\x1b[0m`);
        }
      });
      if (cancelled) {
        exitFn();
        return;
      }
      unlistenExit = exitFn;

      let history = "";
      try {
        history = await strokeApi.ptyHistory(ptyId);
      } catch {
        history = "";
      }
      if (cancelled) return;

      if (history) {
        term.write(history);
      }

      // Deduplicate any exact suffix overlap between ring-buffer history and queued live chunks.
      const queued = pendingChunks.join("");
      pendingChunks.length = 0;
      if (queued) {
        let overlap = 0;
        if (history) {
          const maxCheck = Math.min(history.length, queued.length, 4096);
          for (let len = maxCheck; len > 0; len--) {
            if (history.endsWith(queued.slice(0, len))) {
              overlap = len;
              break;
            }
          }
        }
        const tail = queued.slice(overlap);
        if (tail) term.write(tail);
      }

      historyReady = true;
      syncSize();
    })();

    const ro = new ResizeObserver(() => syncSize());
    ro.observe(el);

    return () => {
      cancelled = true;
      ro.disconnect();
      inputDisposable.dispose();
      unlistenOutput?.();
      unlistenExit?.();
      term.dispose();
      termRef.current = null;
    };
  }, [ptyId, darkMode]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full overflow-hidden rounded-lg p-1"
      aria-label="Interactive terminal session"
    />
  );
}
