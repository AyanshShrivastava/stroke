<p align="center">
  <img src="public/stroke-mark.svg" width="76" height="76" alt="Stroke logo" />
</p>

<h1 align="center">Stroke</h1>

<p align="center">
  <strong>Minimalist desktop multi-agent game-development studio.</strong><br />
  Wraps Freebuff, OpenCode, Freepi, and Kilo inside one calm Mist-inspired chat workspace with automatic A2A peer collaboration, unified 4-CLI MCP sync, screen sharing, auto-updates, and 403 pre-loaded skills.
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
  <a href="https://ayanshshrivastava.github.io/stroke/"><strong>Website &amp; Direct Downloads</strong></a> ·
  <a href="https://github.com/AyanshShrivastava/stroke/releases/latest">Releases</a> ·
  <a href="https://github.com/AyanshShrivastava">More Projects by Ayansh Shrivastava</a>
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

Get the latest installers from [GitHub Releases](https://github.com/AyanshShrivastava/stroke/releases/latest) (or the [Stroke website](https://ayanshshrivastava.github.io/stroke/)). Starting with `v1.2.0`, Stroke bundles **Node.js 24 LTS** directly inside the app (while still preferring any newer user-level Node/Homebrew install from your terminal `PATH`) and uses signed **in-place Restart to Update** via `tauri-plugin-updater` + `latest.json`.

> **macOS first-launch note:** Stroke's macOS builds are currently ad-hoc signed and are not Apple-notarized. macOS may block the app or require an administrator password when clicking **Open Anyway**.
>
> If Stroke won't open and you don't have administrator access:
>
> 1. Make sure you downloaded Stroke from the official [GitHub Releases](https://github.com/AyanshShrivastava/stroke/releases/latest) page.
> 2. Move `Stroke.app` into your personal Applications folder (`~/Applications`, inside your home folder). Create this folder if it doesn't already exist.
> 3. Open Terminal and run:
>
> ```bash
> APP="$HOME/Applications/Stroke.app" && codesign --force --deep --sign - "$APP" && xattr -dr com.apple.quarantine "$APP"
> ```
>
> 4. Open Stroke from your personal Applications folder.
>
> **Important:** This workaround applies an ad-hoc signature and removes macOS quarantine metadata. It is not Apple notarization or a security verification. Only use it with a genuine Stroke release that you trust. Do not use `sudo` or enter administrator credentials for this per-user installation.
>
> We plan to provide Developer ID-signed and Apple-notarized builds in a future release, eliminating this manual workaround.
>
> **Windows note:** Click *More info → Run anyway* if SmartScreen warns.

---

## What Stroke Sets Up Automatically

When you launch Stroke for the first time, its **Setup Wizard** verifies **Node.js `>= 22.15.0`** (Node **24 LTS** recommended — with one-click upgrade via Homebrew or `winget`) and requires **Freebuff** before launching (OpenCode, Freepi, and Kilo can be installed anytime):

| Agent | Install Package | Role in Stroke | Config Path | Skills Path |
| --- | --- | --- | --- | --- |
| **Freebuff** *(required)* | `freebuff` | Lead Builder & Primary Responder | `~/.agents/mcp.json` | `~/.agents/skills/` |
| **OpenCode** | `@opencode/cli` | Multi-File Engineer & Reviewer (`mcp.servers` V2 format) | `~/.config/opencode/opencode.json` | `~/.config/opencode/skills/` |
| **Freepi** | `free-pi-cli` (`npx` fallback) | Systems & Game-Logic Peer (requires Node `22.15+`) | `~/.free-pi/agent/mcp.json` | `~/.agents/skills/` |
| **Kilo** | `@kilocode/cli` | Architect & QA Verifier (direct `mcp` + `enabled` format) | `~/.config/kilo/kilo.jsonc` | `~/.kilo/skills/` |

When you install any CLI inside Stroke:
1. All **403 bundled game-dev skills** are synced automatically (custom skills marked `.stroke-custom` are preserved across updates).
2. The CLI's interactive **OAuth / sign-in terminal window opens automatically** so it works immediately.
3. **MCP servers start at 0** — Stroke never scrapes or pre-fills your existing MCP configs.
4. Optional **fal.ai** (`FAL_KEY`) and **ElevenLabs** (`ELEVENLABS_API_KEY`) API keys configured in the Setup Wizard (scroll below the 4 CLIs) or **Settings → General** are stored locally (`0600`) and injected into all 4 CLIs for image, SFX, and voice generation.

---

## Key Features

### 1. Minimalist Mist UI + Everything in Settings
- Ultra-calm obsidian dark or warm ivory daylight canvas with Stroke's signature slow 90s drifting OKLCH aurora blend.
- Clean left rail with **New Chat**, **Search (`⌘K`)**, **Projects**, **Recents**, and **Settings (`⌘,`)**.
- All operational tools live neatly inside **Settings**: **General & Node.js**, **Agents & OAuth**, **Skills Vault**, **MCP Hub**, **Swarm / A2A**, **Terminals**, and **Updates**.

### 2. Direct In-Chat Streaming, Attachments & Screen Sharing
- Deterministic Stroke-owned routing sends simple questions directly to **Freebuff** and escalates complex builds to your local **A2A Hub** (`http://127.0.0.1:4310`), displaying crisp agent badges (`Freebuff` vs `4 AIs · A2A`), a live **Stop** button, and a collapsible **Activity** trace.
- Click the **`+`** button in the composer to **Add Files**, **Add Folder**, **Add Images**, or **Share Screen / Window / Tab** (frames are captured as PNGs into `.stroke/attachments/`).
- Projects and conversations automatically save to disk (`workspace.json` + `<workspace>/.stroke/workspace.json`).

### 3. Unified MCP Hub (Starts at 0)
- Add any **Streamable HTTP** or **local stdio** MCP server once and Stroke syncs it to each CLI using its exact native schema:
  - Freebuff / Freepi: `mcpServers.<id>` (rejects legacy `/sse` URLs for Freepi)
  - OpenCode V2: `mcp.servers.<id>` with `disabled: true`
  - Kilo CLI: `mcp.<id>` with `enabled: true/false`
- Optional **Connect A2A MCP** button inside Settings → MCP Hub (never injected automatically).
- Saves `*.stroke.bak` backups before writing.

### 4. Vendored A2A Hub & Separate Native Terminal Windows
- Backed by vendored [`a2a-hub/`](./a2a-hub) with `freebuff`, `opencode`, `freepi`, and `kilo` peer presets. Automatically restarts on app launch when enabled, streams stdout/stderr to a rotating 5 MB log file, reinstalls dependencies automatically when `package-lock.json` changes, and supports atomic port switching with **Apply & Restart**.
- **First-run note:** Installing A2A Hub dependencies runs `npm ci` (fallback `npm install`) once and requires internet access on first launch.
- Toggle the bottom **Terminal Drawer** (`⌘\`` / ``Ctrl+` ``) or pop any CLI out into a separate native OS window with race-free history + live output streaming.

### 5. 403 Pre-Loaded Game-Development Skills
Pre-bundled and secret-scanned snapshot covering **Roblox (129)**, **Blender (79)**, **3D & Art (67)**, **Game Design (25)**, **Desktop & Tauri (24)**, **Workflow & AI (24)**, **Backend & Infra (18)**, **UI & Web (15)**, **Security (13)**, and **Engines — Unity/Godot/Unreal/Three.js (9)** with safe YAML frontmatter escaping and `@skill-name` composer autocomplete.

### 6. Built-In GitHub Auto-Update Checker
- Checks `AyanshShrivastava/stroke` Releases automatically on launch, matches your OS/architecture installer, shows live download progress, and launches the downloaded installer cleanly.

---

## Developing From Source

Prerequisites: **Node.js 24 LTS** (minimum `22.15.0` for Freepi), Rust (`rustup`), and platform Tauri dependencies ([Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/)).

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
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

### Re-bundling Skills or Icons

```bash
npm run skills:bundle    # Re-index & secret-scan ~/.agents/skills -> ./skills/
npm run icons:generate   # Regenerate src-tauri/icons/*
```

---

## License

MIT — see [LICENSE](./LICENSE). Bundled third-party skills retain their respective licenses; the four wrapped CLIs remain MIT/open-source upstream projects (`freebuff`, `@opencode/cli`, `free-pi-cli`, `@kilocode/cli`).
