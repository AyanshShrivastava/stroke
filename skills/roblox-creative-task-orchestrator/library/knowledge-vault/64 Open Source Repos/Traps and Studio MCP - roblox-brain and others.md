---
tags: [open-source, roblox, blender, obsidian, ai-agents]
added: 2026-12-08
---
# Traps and Studio MCP - roblox-brain and others

Sources reviewed for v1.5.0 of the orchestrator, with what each is good for and what was (and wasn't) taken.

| Source | License | What it is good for | What we did |
|---|---|---|---|
| TabooHarmony/roblox-brain (v3, 23 skills) | MIT | Short skills written only as "symptom → cause → fix" traps plus exact engine limits; author's own test: 85 real cases, full passes 52% without skills → 79% with v3 (not independent). Best parts: building/lighting, animation-VFX, audio (Audio API wiring, permissions, LUFS levels), UI (insets, top bar, 3-slot mobile hotbar), camera, built-in Studio MCP | Rewritten in our words in `references/traps-and-limits.md` and `mcp-coordination.md`; "field" numbers kept labelled as field measurements |
| zriptic/roclicks-skills + roclicks.gg | MIT | meshlab: props as Luau code on EditableMesh, previewed with Lune + a Studio-lit Blender render; HTML-first UI maker; VFX with capture tool | meshlab bundled unchanged in `library/collections/roclicks-meshlab/`; flow summarised in `lego-stud-style-guide.md` §6b and `ui-hud-architecture.md` §7b |
| SyphoDev-yt/roblox-ai-skills | SyphoDev free licence (no resale) | Map **prover** (reachability, kill planes, sightlines from a JSON spec), VFX texture generator (2,000+ textures, numpy/scipy/Pillow) and pack harvester, four code gates (rojo build, lune test, selene, stylua) | Already bundled in `library/skills/`; manuals now point to `roblox-map/scripts/prove.py`, `roblox-vfx` and `roblox-code/scripts/check.py` |
| ahujasid/mcp-for-blender (ex blender-mcp) | GPL-3.0 since v2.4.0 (MIT up to 2.3.4) | `look` tool: auto-framed views from front/back/left/right/top/three-quarter, solid/material/rendered/wireframe/X-ray shading, animation strips | Idea only; `scripts/blender/visual_check.py` is original code |
| AkitoDevs/top-g-vault | No licence | 3,897 notes, colour-coded by area; ~2,200 are mirrored Creator Hub docs, plus community resources and an FBX library | Not copied (no licence; official docs are better read at the source) |
| shawngraham/obsidian-game-design-vault | No licence | GDD template in Obsidian: design pillars, game loops, player motivation and progression, level and narrative summaries, testing plan kanban | Structure inspired the "Plan-phase documents" in `production-playbooks.md`; nothing copied |
| MCP Notes Tools (Obsidian plugin, msnp1381) | 0BSD | Local MCP server for a vault: search notes, read a note, append a confirmed change note (`http://127.0.0.1:39399/mcp`) | Described in `mcp-coordination.md` §3b as optional; review before use |
| r/ObsidianMD game-dev vault threads | — | ADRs (Decision / Why / Trade-offs / When to revisit) and `.canvas` diagrams for state machines and loops | Pages could not be fetched (reddit blocks automated reads); the ADR and canvas practice is described from general knowledge |

Correction found while checking: the Highlight limit is **255** per client (Creator Hub highlighting guide), not 31 as v1.4.0 said; disabled Highlights still take a slot.
