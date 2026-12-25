<div align="center">

  <p>
    <img src="./roblox.png" alt="Roblox" width="56" height="56" />
    &nbsp;&nbsp;
    <img src="./claude.png" alt="Claude" width="56" height="56" />
  </p>

  <h1>roblox-ai</h1>

  <p><strong>Real games. Real creators. Better Roblox experiences.</strong></p>
  <p>A reference library for Roblox creators and AI coding agents, built from<br />top Roblox games and posts by Roblox developers.</p>

  <p>
    <a href="#get-started">Get started</a> ·
    <a href="#real-games">Games</a> ·
    <a href="#creator-posts-on-x">Creator posts</a> ·
    <a href="#use-with-ai">Use with AI</a> ·
    <a href="./tools/README.md">Tools &amp; setup</a>
  </p>

  <p>
    <a href="https://github.com/isaiahagi/roblox-ai/stargazers"><img src="https://img.shields.io/github/stars/isaiahagi/roblox-ai?style=flat-square&label=Stars" alt="GitHub stars" /></a>
    <a href="https://github.com/isaiahagi/roblox-ai/issues"><img src="https://img.shields.io/github/issues/isaiahagi/roblox-ai?style=flat-square&label=Issues" alt="GitHub issues" /></a>
    <a href="https://github.com/isaiahagi/roblox-ai"><img src="https://img.shields.io/badge/Roblox-visual%20references-ef4a28?style=flat-square" alt="Roblox visual references" /></a>
  </p>
</div>

<hr />

<h2 id="what-is-roblox-ai">What is roblox-ai?</h2>

<p><strong>roblox-ai is a collection of references, not an AI model.</strong> It gives you, and your AI assistant, real examples to work from instead of vague prompts.</p>

<ul>
  <li><strong>257 real games</strong> across 15 genres, each with its official icon and thumbnails, a play link, player numbers and a note on what its art does well.</li>
  <li><strong>328 posts by 242 creators on X</strong> covering VFX, animation, maps, UI, systems, cinematics and more, each with a preview picture and a one-command download of its video or images.</li>
  <li><strong>Roblox interface captures, creator docs images and CC0 sound effects.</strong></li>
  <li><strong>A search tool and MCP server</strong>, plus ready-made instructions for popular coding agents.</li>
</ul>

<h2 id="get-started">Get started</h2>

<ol>
  <li><strong>Pick a genre or a discipline.</strong> Browse <a href="./game-refs/">games</a> or <a href="./x-refs/">creator posts</a>.</li>
  <li><strong>Choose a few examples.</strong> Give your AI assistant 2–5 of them, or let it search with the <a href="./tools/README.md">local tools</a>.</li>
  <li><strong>Describe your goal.</strong> Say what you like about the references and what should differ in your game.</li>
  <li><strong>Build and test.</strong> Check the result in Roblox Studio across your target devices.</li>
</ol>

<p><strong>Example prompt:</strong></p>

<pre lang="text"><code>I'm building an original Roblox game.
Use these as references, not assets to copy.

Create a [shop / HUD / thumbnail / environment] with:
- Style: [colors, layout, typography]
- Platform: [PC, mobile, controller]
- Requirements: [features and performance limits]

Give me Studio / Luau implementation details
and explain how to test the result.</code></pre>

<h2 id="real-games">Real games</h2>

<p>One folder per game under <a href="./game-refs/"><code>game-refs/</code></a>, taken from Roblox's own charts plus a few long-running favourites. Numbers were read on 2026-12-05 and change daily.</p>

| Genre | Genre | Genre |
| :--- | :--- | :--- |
| [Action](./game-refs/action/) | [Party and casual](./game-refs/party-and-casual/) | [Shooter](./game-refs/shooter/) |
| [Adventure](./game-refs/adventure/) | [Puzzle](./game-refs/puzzle/) | [Simulation](./game-refs/simulation/) |
| [Entertainment](./game-refs/entertainment/) | [Roleplay and avatar](./game-refs/roleplay-and-avatar-sim/) | [Sports and racing](./game-refs/sports-and-racing/) |
| [Obby and platformer](./game-refs/obby-and-platformer/) | [RPG](./game-refs/rpg/) | [Strategy](./game-refs/strategy/) |
| [Shopping](./game-refs/shopping/) | [Social](./game-refs/social/) | [Survival](./game-refs/survival/) |

<h2 id="creator-posts-on-x">Creator posts on X</h2>

<p>Work by Roblox developers, grouped by what you can learn from it. Each category page shows a preview of every post. The videos and images are not committed here: they belong to their creators. Download them to your own machine to watch them or hand them to your assistant:</p>

<pre lang="bash"><code>uv run --project tools roblox-refs fetch                 # all of it, about 1.7 GB at 720p
uv run --project tools roblox-refs fetch --category vfx  # one category</code></pre>

<p>Files land in <code>x-refs/media/</code>, which Git ignores.</p>

| Category | Category | Category |
| :--- | :--- | :--- |
| [VFX](./x-refs/vfx.md) | [Maps and lighting](./x-refs/maps.md) | [Cinematics](./x-refs/cinematics.md) |
| [Animation](./x-refs/animation.md) | [Interface](./x-refs/ui.md) | [Sound design](./x-refs/audio.md) |
| [Combat and movement](./x-refs/combat.md) | [Models](./x-refs/models.md) | [Thumbnails and renders](./x-refs/thumbnails.md) |
| [Systems](./x-refs/systems.md) | [Game showcases](./x-refs/showcase.md) | [How they were checked](./x-refs/README.md) |

<h2 id="browse-the-library">All media collections</h2>

| Collection | What you'll find | Files |
| :--- | :--- | ---: |
| [`game-refs/`](./game-refs/) | Official icons and thumbnails of real games | 755 |
| [`ui-styles/`](./ui-styles/) | Shops, inventories, rewards and HUDs | 82 |
| [`visual-refs/`](./visual-refs/) | Stud and sports HUDs, icons, motion clips | 370 |
| [`thumbnails/`](./thumbnails/) | Game cover composition | 28 |
| [`logos/`](./logos/) | Game icon composition | 8 |
| [`map-refs/`](./map-refs/) | Environment and lighting studies | 2 |
| [`motion-references/`](./motion-references/) | Animation and camera frames from Roblox's docs | 172 |
| [`roblox-docs/`](./roblox-docs/) | Creator documentation visuals | 3,732 |
| [`sfx/`](./sfx/) | CC0 sound effects | 2,210 |

<h2 id="use-with-ai">Use with AI</h2>

<p>The <a href="./tools/README.md"><strong>roblox-refs toolkit</strong></a> gives your agent a command line and an <strong>MCP server</strong> that can search games, posts and images, and look at what it finds.</p>

<pre lang="bash"><code>uv run --project tools roblox-refs games horror
uv run --project tools roblox-refs posts rain
uv run --project tools roblox-refs search pet shop</code></pre>

<p><strong>Ready-made integrations:</strong></p>

<p>
  <a href="./agents/claude-code/SKILL.md">Claude Code</a> ·
  <a href="./agents/codex/AGENTS.md">Codex</a> ·
  <a href="./agents/antigravity/rules.md">Antigravity</a> ·
  <a href="./agents/opencode/">OpenCode</a> ·
  <a href="./agents/grok-cli/GROK.md">Grok CLI</a> ·
  <a href="./agents/grok-build/roblox-refs.mdc">Cursor / Grok Build</a> ·
  <a href="./agents/local-llm/">Local LLMs</a>
</p>

<p>For installation, see <a href="./tools/README.md"><strong>Tools &amp; setup →</strong></a>. A separate <a href="./skill/SKILL.md">Claude Code skill</a> is also available.</p>

<details>
<summary><strong>Clone only what you need</strong></summary>
<br />
<p>The repository is large, mostly because of its history. A sparse checkout downloads selected folders (requires Git):</p>

<pre lang="bash"><code>git clone -c core.longpaths=true --filter=blob:none --sparse https://github.com/isaiahagi/roblox-ai.git
cd roblox-ai
git sparse-checkout set tools skill game-refs x-refs ui-styles</code></pre>

<p>Change the folder names to suit your project. For MCP setup you will also need <a href="https://docs.astral.sh/uv/">uv</a>.</p>
</details>

<h2 id="project-information">Project information</h2>

<table>
  <tbody>
    <tr><td><strong>Contribute</strong></td><td><a href="./CONTRIBUTING.md">Contribution guidelines</a> — real, sourced references only</td></tr>
    <tr><td><strong>Documentation</strong></td><td><a href="./docs/">Reference guides</a> · <a href="./tools/README.md">Tool documentation</a></td></tr>
    <tr><td><strong>Security</strong></td><td><a href="./SECURITY.md">Security practices and audit details</a></td></tr>
    <tr><td><strong>Updates</strong></td><td><a href="./CHANGELOG.md">Changelog</a></td></tr>
  </tbody>
</table>

## Rights

<p><strong>Reference does not mean free to reuse.</strong> Game art belongs to the games' creators and linked posts belong to their authors. The audio in <code>sfx/cc0-audio/</code> is CC0 and Roblox documentation images are CC BY 4.0. Create your own work. To have a file or link removed, <a href="https://github.com/isaiahagi/roblox-ai/issues/new">open an issue</a>.</p>

<hr />

<div align="center">
  <p><strong>Make something original.</strong></p>
  <p>If the library helps your workflow, <a href="https://github.com/isaiahagi/roblox-ai/stargazers">star the repository</a> or <a href="./CONTRIBUTING.md">contribute references</a>.</p>
</div>
