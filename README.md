<p align="center">
  <img src="public/stroke-mark.svg" width="76" height="76" alt="Stroke logo" />
</p>

<h1 align="center">Stroke</h1>

<p align="center">
  <strong>Desktop multi-agent game-development studio.</strong><br />
  Wraps Freebuff, OpenCode, Freepi, and Kilo inside one calm workspace with automatic A2A peer collaboration, unified 4-CLI MCP sync, separate native terminal windows, and 403 pre-loaded skills.
</p>

<p align="center">
  <a href="https://github.com/AyanshShrivastava/stroke/releases/latest">
    <img alt="Download for macOS (.dmg)" src="https://img.shields.io/badge/macOS-Download_.dmg-111114?style=for-the-badge&logo=apple&logoColor=white" />
  </a>
  <a href="https://github.com/AyanshShrivastava/stroke/releases/latest">
    <img alt="Download for Windows (.exe)" src="https://img.shields.io/badge/Windows-Download_.exe-111114?style=for-the-badge&logo=windows&logoColor=white" />
  </a>
  <a href="https://github.com/AyanshShrivastava/stroke/releases/latest">
    <img alt="Download for Linux" src="https://img.shields.io/badge/Linux-AppImage_%7C_.deb_%7C_.rpm-111114?style=for-the-badge&logo=linux&logoColor=white" />
  </a>
</p>

<p align="center">
  <sub>Desktop-only download (no Stroke CLI or web app). Built with Tauri v2, Rust <code>portable-pty</code>, React 19, Tailwind v4, and vendored A2A Hub.</sub>
</p>

---

## Downloads

| Platform | Package Formats | Architecture |
| --- | --- | --- |
| **macOS** | `.dmg` / `.app` | Apple Silicon (`aarch64`) & Intel (`x86_64`) |
| **Windows** | `.exe` (NSIS) & `.msi` | `x64` |
| **Linux** | `.AppImage`, `.deb`, `.rpm` | `x86_64` |

Get the latest installers from [GitHub Releases](https://github.com/AyanshShrivastava/stroke/releases/latest).

> **Note:** Bundles are ad-hoc signed and resource-sealed on macOS (not Apple-notarized yet). On first launch, macOS may ask you to confirm via **System Settings → Privacy & Security → Open Anyway** (or run `xattr -cr ~/Applications/Stroke.app` / `/Applications/Stroke.app` if you previously hit Gatekeeper quarantine). On Windows, click *More info → Run anyway* if SmartScreen warns.

---

## What Stroke Sets Up Automatically

When you launch Stroke for the first time, its built-in **Setup Wizard** detects Node.js/npm and configures all four agents, skills, MCPs, and your offline A2A Hub:

| Agent | Install Package | Role in Stroke | Config Path | Skills Path |
| --- | --- | --- | --- | --- |
| **Freebuff** | `freebuff` | Lead Router & Fast Builder (answers simple prompts directly) | `~/.agents/mcp.json` | `~/.agents/skills/` |
| **OpenCode** | `@opencode/cli` | Multi-File Engineer & Reviewer (200+ providers, rotating free tier) | `~/.config/opencode/opencode.json` | `~/.config/opencode/skills/` |
| **Freepi** | `free-pi-cli` (`npx` fallback) | Systems & Game-Logic Peer (free-tier allowances, Streamable HTTP MCP) | `~/.free-pi/agent/mcp.json` | `~/.agents/skills/` |
| **Kilo** | `@kilocode/cli` | Architect & QA Verifier (Kilo Auto Free + BYOK) | `~/.config/kilo/kilo.jsonc` | `~/.config/kilo/skills/` |

---

## Key Features

### 1. Hidden Freebuff-First Routing → Automatic A2A Escalation
Send every prompt from Stroke's calm **Studio** composer:
- **Simple questions** stay with **Freebuff** and return directly — zero A2A overhead or CLI clutter.
- **Complex builds** (multi-file refactors, Roblox combat/VFX systems, Blender pipelines, architecture) trigger the bundled local **A2A Hub** (`http://127.0.0.1:4310`, leaving port `8501` free for Roblox Animation Previewer) and bring **OpenCode**, **Freepi**, and **Kilo** in as equal peers.
- Switch anytime between **Auto**, **Solo**, and **Team (A2A)** modes in the composer.

### 2. Separate Native Terminal Windows (`portable-pty` + `xterm.js`)
- Every CLI runs inside its own real OS PTY so agents can open and use terminals just like in their native CLIs.
- Toggle the bottom **Terminal Drawer** (`⌘\`` / ``Ctrl+` ``) or click **Pop Out / Separate Window** to move any CLI or shell into its own dedicated OS window while preserving the full rolling scrollback buffer.
- Need one-time device OAuth sign-in? Click **Sign In** on any agent card to finish auth in its live interactive terminal.

### 3. Single Unified "Add MCP Server" for All 4 CLIs
Add any **Streamable HTTP** or **local stdio** MCP server **once** in **MCP Hub**:
- Atomically merges into all 4 CLI config files (including JSONC parsing for Kilo and OpenCode's `mcp` remote/local schema).
- Preserves existing servers and saves `*.stroke.bak` backups before writing.
- Rejects legacy `/sse` URLs with a clear warning so Freepi stays healthy.
- Automatically maintains the managed `a2a-hub` entry with peer-specific endpoints (`/mcp/freebuff`, `/mcp/opencode`, `/mcp/freepi`, `/mcp/kilo`).

### 4. 403 Pre-Loaded Game-Development Skills Vault
Pre-bundled and secret-scanned snapshot of 403 skills covering **Roblox (129)**, **Blender (79)**, **3D & Art (67)**, **Game Design (25)**, **Desktop & Tauri (24)**, **Workflow & AI (24)**, **Backend & Infra (18)**, **UI & Web (15)**, **Security (13)**, and **Engines — Unity/Godot/Unreal/Three.js (9)**:
- Instant search, category pills, and full `SKILL.md` reader drawer.
- Type `@skill-name` right in the Studio composer with live autocomplete.
- One-click **Sync All to 4 CLIs** and **Add Custom Skill** (writes across all skill directories simultaneously).

### 5. Live Swarm Board (Vendored A2A Hub)
Built-in collaboration view backed by your vendored [AyanshShrivastava/A2A](https://github.com/AyanshShrivastava/A2A) hub:
- Peer status cards (`active`, `reviewing`, `idle`, `rate_limited`, `offline`).
- Kanban task columns (`Open`, `In Progress`, `Peer Review`, `Done`).
- Live peer message feed with human steering notes, active resource locks, blackboard decisions, and handoff tracking.
- **Update A2A from GitHub** button inside Settings.

---

## Architecture

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `xterm.js` — Mist-inspired calm ivory/obsidian surfaces with a slow 90s drifting OKLCH hue cycle.
- **Native Shell:** Tauri v2 (Rust), `portable-pty`, `tauri-plugin-single-instance`, `tauri-plugin-window-state`, `tauri-plugin-dialog`, `tauri-plugin-notification`, `tauri-plugin-opener`, `tauri-plugin-store`, native system tray, least-privilege capabilities (no wildcard shell execution).
- **Collaboration Backend:** Vendored [`a2a-hub/`](./a2a-hub) running offline on `127.0.0.1:4310` with added `freepi` and `kilo` peer presets.
- **Previous OpenCode Snapshot:** Preserved on tag [`opencode-v2.6.7-backup`](https://github.com/AyanshShrivastava/stroke/releases/tag/opencode-v2.6.7-backup).

---

## Developing From Source

Prerequisites: Node.js 20+, Rust (`rustup`), and platform Tauri dependencies ([Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/)).

```bash
npm install
npm run dev          # Frontend dev preview
npm run tauri:dev    # Run native Stroke desktop app
npm run tauri:build  # Build .dmg / .exe / .AppImage / .deb / .rpm for current OS
```

### Verification Commands

```bash
npm run typecheck
npx tsx --test src/lib/router.test.ts
npm run build
npm --prefix a2a-hub test
cargo check --manifest-path src-tauri/Cargo.toml
```

### Re-bundling Skills or Icons

```bash
npm run skills:bundle    # Re-index & secret-scan ~/.agents/skills -> ./skills/
npm run icons:generate   # Regenerate src-tauri/icons/{32x32,128x128,128x128@2x,icon}.png, icon.icns, icon.ico
```

---

## License

MIT — see [LICENSE](./LICENSE). Bundled third-party skills retain their respective licenses; the four wrapped CLIs remain MIT/open-source upstream projects maintained by their respective teams (`freebuff`, `@opencode/cli`, `free-pi-cli`, `@kilocode/cli`).
