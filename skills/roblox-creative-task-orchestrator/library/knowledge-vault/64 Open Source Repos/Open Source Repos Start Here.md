---
tags: [hub, open-source, repos, tooling, type/hub, area/tooling, level/beginner]
source: "22 GitHub repositories reviewed 2026-12-08"
---
# Open Source Repos Start Here

<!-- tldr:start -->
> [!tldr] TL;DR
> - 22 public repos were cloned and read on 2026-12-08. This section keeps one note per repo: what it is, when to use it, what it teaches, its license and where its material lives inside this skill.
> - Bundled (license allows it): SyphoDev skills and agents, EL4CTEO Blender skills, UIverse blender-creature, OpenRig animation prompts, roblox-ai text references, Filhao2019 top-games vault, three Luau modules.
> - Not bundled (license, size or risk): Roblox Cube weights, GPL renderers and add-ons, the RBXL archive, Source2Roblox, tutorial code without a license. One repo was blocked as a likely malware lure.
>
> Cost: TL;DR ~140 tok · whole note ~1.4k tok.
<!-- tldr:end -->

## Pick by task

| You need to… | Note | Bundled at |
|---|---|---|
| Run a full AI build of a Roblox game (design → code → assets → playtest) | [[AI Skill Pack - SyphoDev roblox-ai-skills]] | library/skills/create-roblox-game, roblox-skills-setup, library/agents/syphodev |
| Do serious Blender work (rigging, retopo, baking, geometry nodes, NPR, QA) | [[Blender Agent Skills - EL4CTEO]] | library/collections/el4cteo-blender-skills |
| Turn a reference image of a creature/pet into a low-poly Roblox model | [[Blender Creature Skill - UIverse]] | library/skills/blender-creature |
| Write R15/R6 keyframes that read well and play exactly like Roblox | [[Animation Rules - OpenRig Studio]] | library/collections/openrig-studio |
| See what real games, UIs, maps and creator posts look like | [[Reference Library - isaiahagi roblox-ai]] | library/collections/roblox-ai-refs (text only) |
| Study the top games (loops, UI, VFX, audio, code) | [[Top Games Vault - Filhao2019]] | knowledge-vault/65 Top Games Vault (Filhao2019) |
| Check UI or a build without opening Studio (PNG + JSON, broken-UI checks, free-model scan) | [[Headless Checks - roblox-headless-renderer]] | not bundled (install with uv/pip) |
| Render models/effects offline at Studio quality, video, draw-call cost | [[Offline Rendering - roblox-object-renderer]] | not bundled (GPL, Rust) |
| Holes, cracks and portals in surfaces; 3D models inside UI | [[ViewportFrame Tricks - ViewportStencil and Module3D]] | library/collections/luau-modules |
| Spread heavy work across Actors without boilerplate | [[Parallel Luau - Roblox-Parallel-Worker]] | library/collections/luau-modules/ParallelWorker |
| Script place/model files, run code in Studio from CI, bundle Luau, parse .rbxm | [[File and CI Tooling - Lune Remodel run-in-roblox Wax rbxm-parser]] | not bundled |
| Blender add-on for Roblox avatars, UGC, dummies and staging | [[Blender Addon - RBX Toolbox]] | not bundled (GPL) |
| Text → 3D shape or part-aware meshes with Roblox's own model | [[AI 3D Generation - Roblox Cube 3D and CubePart]] | not bundled (research license, GPU) |
| Lessons from a fully automated AI game builder | [[Agent Game Pipeline - Blocksfield]] | not bundled (lessons only) |
| Beginner Studio scripting episodes (teams, doors, loadouts, lighting) | [[Tutorial Index - Emancyphur Roblox Studio Tutorials]] | not bundled (no license) |
| Old places to study, Source engine imports | [[Use With Care - RBXL Archive and Source2Roblox]] | not bundled |

## Excluded

- **erolilhan/DataForge-Lua:** blocked. The repo has no Lua code, only a README advertising a "Download" button, SVG images and an `index.html` with obfuscated JavaScript (`atob` + `exec`), committed by a bot account the same day. That pattern matches malware lures. Do not download or run anything from it.
- **isaiahagi/roblox-aib:** the URL returns "repository not found" (private, renamed or deleted).
- **Filhao2019 vault, folder `11 LihFolk V2`:** 1,320 of its 1,330 notes are the same notes as this vault's fwjelaa content, so they were not imported again.

## Rules for using these sources

- Read a tool's README and scripts before running it; nothing here was executed during the review.
- Art, thumbnails and screenshots of other games are reference only, never assets to ship.
- APIs and versions were current on 2026-12-08; check each repo before relying on a flag or command.
- [[Traps and Studio MCP - roblox-brain and others]] — roblox-brain traps, roclicks meshlab, SyphoDev prover, mcp-for-blender inspection, Obsidian GDD vaults and MCP Notes Tools (2026-12-08)
