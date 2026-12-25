# Skill and reference selection matrix

Choose by the requested result, not by surface keyword matches. Combine only the rows that match explicit tasks or are needed to integrate the result. Names refer to folders under library/skills/.

## Read the skill's own manual first

Each request type has a manual in `references/` (this skill's own, checked 2026-12). Read it first; open the library skills in the table further down only for depth the manual points to.

| Request | Manual | Playbook / script |
|---|---|---|
| Island, map, level, lobby, arena, obby, lighting, streaming | `maps-level-design.md` | `production-playbooks.md` (Island, Full scene) |
| Boss, enemy, creature fight | `luau-animations-cinematics.md`, `vfx-guide.md`, `sfx-audio-guide.md` | `production-playbooks.md` (Boss) |
| Chest, roulette, gacha, egg, crate | `vfx-guide.md`, `ui-hud-architecture.md` + `roblox-monetization-compliance` | `production-playbooks.md` (Chest / roulette) |
| 3D model, Blender export, scale/pivot/normals | `blender-3d-pipeline.md` | `scripts/blender/roblox_export_check.py` |
| LEGO / stud look (parts or meshes) | `lego-stud-style-guide.md` | `scripts/blender/stud_brick.py` |
| VFX (particles, beams, trails, highlights, lights) | `vfx-guide.md` | `scripts/luau/vfx_play.luau` |
| SFX, music, ambience, mixing, spatial audio | `sfx-audio-guide.md` | `scripts/luau/sfx_play.luau` |
| UI, HUD, shop, inventory, menus, UI pack | `ui-hud-architecture.md` | `production-playbooks.md` (UI pack) |
| Luau architecture, remotes, animation playback, cutscenes, cameras | `luau-animations-cinematics.md` | — |
| QA, performance, "is it ready?" | `qa-optimization-checklist.md` | `scripts/luau/qa_audit.luau` |
| Anything using Studio MCP or Blender MCP | `mcp-coordination.md` | `scripts/blender/visual_check.py` |
| "It doesn't work" / known engine gotchas / exact limits | `traps-and-limits.md` | `scripts/luau/qa_audit.luau` |
| Stud props as code (Luau + Lune), Studio-lit previews | `lego-stud-style-guide.md` §6b | `library/collections/roclicks-meshlab/` |
| Is this jump/gap/ledge reachable? | `maps-level-design.md` §2a | `library/skills/roblox-map/scripts/prove.py` |
| Game design doc, loops, rewards, decisions | `production-playbooks.md` (Plan-phase documents) | — |
| Big multi-part request | `production-playbooks.md` | phases table in SKILL.md |

| Task | Main skill | Complementary skills | Recommended references |
|---|---|---|---|
| Large request combining map, code and art | roblox-build-orchestrator; blender-skill-harmonizer if several Blender phases are involved | Only the rows for the requested subtasks | Island overview, visual references and specific resources from the catalog |
| Audit or errors in Luau | roblox-debugging or roblox-code, depending on whether it is a diagnosis or a structured review | roblox-anti-exploit-review, roblox-secure-remotes, roblox-datastore-safety, roblox-performance-audit or roblox-monetization-compliance only if the code touches those topics | The real project and references for its mechanic; do not change files during an audit |
| Luau mechanics or architecture | roblox-code | roblox-secure-remotes for remotes; roblox-datastore-safety for persistence; debugging for a reproducible bug | Current project source, configuration and existing tests |
| Security and exploitability | roblox-anti-exploit-review | roblox-secure-remotes; roblox-datastore-safety if there is inventory/economy; debugging to reproduce | Server code, remotes, purchase/trade flows |
| Player data, saved inventory or persistent economy | roblox-datastore-safety | roblox-secure-remotes, roblox-monetization-compliance if there are purchases/odds | Current schema, migrations and real flows |
| Monetization, purchases, game passes, dev products, eggs or odds | roblox-monetization-compliance | roblox-datastore-safety; secure-remotes | Current official rules, odds table/UX and shop UI |
| FPS drops, memory, network or mobile | roblox-performance-audit | roblox-map or roblox-code depending on where the cost comes from | The place, metrics/profile and assets that actually load |
| Map, island, arena, paths or terrain | roblox-map | stud-asset-pack for stud props; roblox-3d-model for custom models | 00_Resumen_Islas.png, biome references, trees and existing models |
| Creature, pet, egg, prop or 3D model for Roblox | roblox-3d-model | blender-modeling; blender-materials, blender-uv-texturing, blender-export and roblox-asset-import as needed | Closest visual reference; voxel-game-art/creatures-and-props.md |
| Asset in the block/stud look | stud-asset-pack | roblox-map; blender-modeling | REF ARBOLES.png, referencia ARBOLES IMPORTANTE.png, creature/environment references |
| Export from Blender or fix scale/pivot/import | blender-export to prepare the file; roblox-asset-import for Studio | blender-uv-texturing; roblox-3d-model | Final format, rig, scale, collisions and project budget |
| Model in Blender | blender-modeling | blender-pro-workflow for a full scene; blender-materials, UV, lighting or rendering depending on the result | Asset reference and Roblox constraints |
| Materials, textures, UV, bake | blender-materials or blender-uv-texturing, depending on the problem | blender-export and roblox-asset-import for delivery to Studio | Reference palette; attached texture/atlas |
| Render or model presentation | blender-lighting and blender-rendering | blender-pro-workflow | Background, camera and reference style; for voxel, voxel-game-art/visual-language.md |
| General Roblox UI, HUD, shop, inventory | roblox-ui | roblox-monetization-compliance if it sells goods; roblox-simulator-ui only if that specific style is wanted | ICONOS.png, referencia 6.png, UIverse kits; UI-Icon-Pack.zip and Icons Pack.zip |
| Santchez's saturated Stud simulator UI style | roblox-simulator-ui | roblox-ui for screens outside that kit | Kit bundled with that skill and referencia 6.png; don't force this style on every UI |
| Roblox visual effects | roblox-vfx | roblox-vfx-animation for integration with animation/Studio MCP | SoulShroud, VFX places, night/volcanic references depending on the effect |
| Character, creature or ability animation | roblox-animation for Roblox R6/R15; blender-animation for general animation | roblox-vfx-animation for integrated abilities; blender-export for delivery | Reference models/poses and videos when timing matters |
| Cutscene | Look for make-cutscene or blender-cutscene-production in archive-skill-index.md | roblox-animation, blender-animation, blender-pro-workflow depending on the pipeline | Videos and composition references; check the full clip for pacing |
| Sound, ambience, footsteps, interface | roblox-sfx | Audio guides from the archived index if more sound design is needed | SFX (2).zip if an existing sound must be located |
| AI-generated texture for an asset | roblox-texture-gen if Studio MCP and its workflow are available | blender-uv-texturing and roblox-asset-import to apply/import | Surface, palette, size and target asset |
| Turning a reference or image into a model | roblox-3d-model or the make-model guide, depending on the available method | blender-modeling, materials, export, asset import | Orthographic capture(s); use several angles when precise geometry is needed |
| Whole game from a genre, across several sessions | create-roblox-game (one section per session, HANDOFF.md) | roblox-skills-setup first on a new machine; SyphoDev agents in library/agents/syphodev/ only if the user wants subagents | 65 Top Games Vault (games in that genre); 59/60 teardowns |
| Creature or pet from reference images with local AI 3D | blender-creature | roblox-3d-model, blender-export, roblox-asset-import | Reference images (front/side); 64 Open Source Repos/Blender Creature Skill - UIverse |
| Blender step not covered by the blender-* skills (sculpt, retopo, baking, geometry nodes, rigging, hair, clothing, LODs, asset QA) | library/collections/el4cteo-blender-skills/ (start with skills/blender-core) | blender-export, roblox-asset-import | collections-index.md; 64 Open Source Repos/Blender Agent Skills - EL4CTEO |
| Character animation as keyframes / AI-written clips | roblox-animation | collections/openrig-studio/prompts (R15/R6 rules, tested poses) | 64 Open Source Repos/Animation Rules - OpenRig Studio |
| 3D model inside UI, fake holes/portals/cracks | roblox-ui or roblox-vfx | collections/luau-modules/Module3D or ViewportStencil | 64 Open Source Repos/ViewportFrame Tricks - ViewportStencil and Module3D |
| Heavy CPU work, Parallel Luau, Actors | roblox-performance-audit or roblox-code | collections/luau-modules/ParallelWorker | 64 Open Source Repos/Parallel Luau - Roblox-Parallel-Worker |
| File tooling, CI, rbxm/rbxl parsing, headless checks | roblox-code | archived Roblox Suite rojo/testing guides | 64 Open Source Repos/File and CI Tooling; Headless Checks; Offline Rendering |
| Study what top games do (loop, monetization, art, UI) | roblox-build-orchestrator or the domain skill | archived fwjelaa trend guides | 65 Top Games Vault (Filhao2019)/00 Home, then Games MOC |
| Learning from a video / documenting a technique | learn-from-videos (protocol and vault integration), with claude-eyes to inspect frames | The Roblox/Blender skill for the topic | Attached video; 63 Video Lessons hub to avoid duplicates; separate observed, inferred, verified and pending |

## Resolving overlaps

- For Roblox game models, use roblox-3d-model as the full production guide and open Blender/export/import only for the relevant stages.
- roblox-animation targets Roblox rig animation; blender-animation covers keyframes and general Blender animation.
- roblox-vfx creates/organizes effects; roblox-vfx-animation fits when animation, VFX and a Studio session must be integrated.
- roblox-ui is the general UI guide. roblox-simulator-ui applies only if the user asks for that specific style.
- roblox-map controls level construction. The archived make-map guides are supplements, not authority to replace the project's structure.
- For any archived guide that asks for tools that are not present, use only the conceptual part that still applies or state the limitation.

## Suggested sequencing for combined jobs

1. Confirm project and deliverables; tie each reference to a subtask.
2. Settle reference art and proportions before mass-producing models.
3. Block geometry/scale; then materials, UV and rig.
4. Export/import only to the requested format and destination.
5. Build the map and systems in the target project; respect client-server order.
6. Integrate UI, animation, VFX and audio according to real dependencies.
7. Do QA/playtest only if requested or explicitly part of the deliverable.

If non-critical data is missing, continue with a conservative assumption and write it down. Ask only about a decision that substantially changes the result or requires authorization the user has not given.
