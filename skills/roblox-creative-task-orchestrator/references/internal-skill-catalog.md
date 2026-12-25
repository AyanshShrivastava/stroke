# Included standalone skills

The folders under library/skills/ hold 34 self-contained guides: the 29 contributed .skill packages, claude-eyes (extracted from claude-eyes-v1.zip), learn-from-videos (written for this repository), and since v1.3.0 create-roblox-game, roblox-skills-setup (SyphoDev) and blender-creature (UIverse). More Blender skills, Luau modules and SyphoDev agents live in library/collections/ and library/agents/, indexed in references/collections-index.md. Open a folder's SKILL.md only when the matrix says it helps with the request. Its local references/scripts are part of that copy; do not run scripts or external dependencies without inspecting them and checking that they apply.

## This skill's own manuals (read before the library)

Since v1.4.0 the skill has its own manuals in references/ and tested tools in scripts/. They are short, current (checked 2026-12) and organised by production phase; the library skills below are the deeper, third-party layer. See the "Read the skill's own manual first" table in routing-matrix.md.

## Orchestration

- roblox-build-orchestrator: coordinates the production phases of a Roblox game.
- blender-skill-harmonizer: orders handoffs and resolves conflicts between Blender skills.
- roblox-blender: integrated Roblox Studio and Blender workflow (guide written in French).
- create-roblox-game: genre → playable, published game, one section per session with a HANDOFF.md between sessions (pairs with the SyphoDev agents in library/agents/syphodev/).
- roblox-skills-setup: checks the tools on this machine (Python, Rojo, Wally, Lune, Selene, StyLua, Blender, Studio MCP) and writes each skill's LOCAL.md.

## Roblox code and systems

- roblox-code: Luau implementation, architecture, configuration and build-flow review.
- roblox-debugging: reproduce, isolate and verify bugs.
- roblox-secure-remotes: validation and limits for RemoteEvents/RemoteFunctions.
- roblox-anti-exploit-review: defensive analysis of abuse vectors.
- roblox-datastore-safety: persistence, sessions, saving, migrations and recovery.
- roblox-monetization-compliance: purchases, game passes, products and odds; check current policies.
- roblox-performance-audit: FPS, memory, network and mobile limits.

## World and 3D assets

- roblox-map: maps, arenas, terrain and playable composition.
- roblox-3d-model: 3D model pipeline for Roblox.
- stud-asset-pack: props and nature in the Stud Asset Pack style.
- blender-modeling: mesh creation and editing.
- blender-materials: PBR materials and assignment.
- blender-uv-texturing: UV, atlas, decals and baking.
- blender-export: output formats and preparation.
- roblox-asset-import: scale, pivot, collision, rig and budget when importing into Studio.
- blender-pro-workflow: work order for a full scene and delivery.
- blender-lighting: lighting.
- blender-rendering: render, color and image/video output.
- roblox-texture-gen: texture generation for Roblox when its dependencies are available.
- blender-creature: reference images → Roblox-ready creature/pet/prop with a local image-to-3D model (Hunyuan3D-2), then cleanup, scale and decimation in Blender. Needs a GPU and its own Python environment.

## Interface, animation, VFX and audio

- roblox-ui: HUD, menus, shop, inventory and mockups.
- roblox-simulator-ui: the specific simulator UI style of the bundled kit (guide written in French).
- roblox-animation: Roblox R6/R15 character animation.
- blender-animation: general animation of objects, cameras and properties.
- roblox-vfx: building and reviewing Roblox VFX.
- roblox-vfx-animation: integrating VFX and animation with Roblox Studio.
- roblox-sfx: finding and wiring sound in Roblox, subject to the available tools and permissions.
- claude-eyes: local video analysis through frame sheets, useful for timing, visual bugs and rebuilding sequences.
- learn-from-videos: turns videos into vault notes (group by technique, certainty labels, no duplicates, hub/index updates) and tells the user how to send videos that teach the most.

Names match library/skills/<name>/SKILL.md. The full description and local resources are in that folder. For extra guides that only came inside ZIPs, check references/archive-skill-index.md and read only the chosen guide.
