# Production playbooks

How the orchestrator breaks common creative requests into ordered phases. Every playbook follows the same six phases; skip the ones the request doesn't need, never reorder dependencies.

| # | Phase | Output | Guide |
|---|---|---|---|
| 1 | Plan | Brief: goal, scale, style, devices, budget, list of deliverables, what is out of scope | this file, `maps-level-design.md` §1 |
| 2 | Block & model (Blender) | Greybox or final meshes at correct scale, clean normals, pivots, palette UVs, exported | `blender-3d-pipeline.md`, `lego-stud-style-guide.md` |
| 3 | Import & layout (Studio) | Meshes imported and measured, map assembled, collisions set, lighting baseline | `blender-3d-pipeline.md` §7, `maps-level-design.md` |
| 4 | VFX + SFX + animation | Effects, sounds and clips on one clock, triggered by markers/events | `vfx-guide.md`, `sfx-audio-guide.md`, `luau-animations-cinematics.md` |
| 5 | UI / HUD | Responsive screens wired to server state | `ui-hud-architecture.md` |
| 6 | QA & optimisation | Audit numbers, playtest notes, fixes, honest report | `qa-optimization-checklist.md` |

Systems code (data, remotes, economy) runs alongside phases 3-5, before UI that depends on it. Get the user's approval at the end of phase 1 for large jobs and after the greybox for maps.

## Plan-phase documents

Keep the plan in files the next session (or agent) can read, not only in chat:

- **Mini GDD** (one page per feature): player fantasy, core loop (action → reward → spend → stronger action), session length, progression curve (what the player unlocks at minutes 1, 5, 15, 60), reward table with sources and sinks, pacing of the level (tension / release beats, where the landmarks and rewards sit), retention hooks (daily, streaks, goals), and how each will be tested (concept → prototype → build).
- **Decision records (ADR)** for choices that are expensive to undo, one short note each: *Decision / Why / Trade-offs / When to revisit*. Examples: Audio API vs legacy Sound, meshes vs parts for the stud look, streaming mode for the hub, server-authoritative combat model.
- **Diagrams as data:** state machines (boss phases, UI flow), skill trees and economy loops as Obsidian `.canvas` (JSON) or Mermaid, so they diff in git; keep binary assets out of the vault.
- If the project vault is reachable over MCP (see `mcp-coordination.md` §3b), read it before planning and append a change note after each phase.

## Island (floating island, biome, hub)

1. **Plan:** purpose (hub, level, biome), radius, connection to other islands, landmark, 3-5 zones, style (stud / voxel / low-poly), budget (parts, meshes).
2. **Block:** greybox in Studio with named parts (`BLOCKOUT_*`), walk the path; approve. Hero pieces (giant tree, crystal, arch) modelled in Blender if parts can't make them.
3. **Layout:** stepped island body, top surface, path from arrival to goal, scatter in clusters, edge fences, kill volume underneath; `Atmosphere` haze below; `LightingStyle` per style (Soft for stud/voxel).
4. **VFX/SFX:** ambient particles (pollen, fireflies) low `Rate`; ambience loop on a persistent emitter; landmark glow; arrival sting.
5. **UI:** zone name toast on arrival, waypoint to goal if needed.
6. **QA:** walk every path, fall-off test, part/triangle counts, mobile FPS, streaming (`ModelStreamingMode` for the landmark).

## Boss (character, arena, fight)

1. **Plan:** fantasy and silhouette, size relative to the 5-stud player, 2-3 attack patterns with tells (anticipation ≥ 0.4 s for dodgeable attacks), phases (HP thresholds), arena size, reward.
2. **Model:** blockout silhouette → model (budget 5-10k tris) → rig (Motor6D/bones named for Roblox) → skin; weapon as separate mesh with grip pivot. Export FBX (no leaf bones).
3. **Import & arena:** measure, set collision (simple hitbox parts, not the mesh), arena with cover and readable boundaries, spawn safety.
4. **Animation/VFX/SFX:** idle, walk, each attack (wind-up/strike/recover with `Hit` markers), hurt, phase change, death. VFX per attack (telegraph decal on the ground showing the danger area, impact skeleton), roar/stomp SFX layered, music change per phase.
5. **UI:** boss health bar (top-centre, name, phase pips), damage numbers optional, victory/defeat popup.
6. **Systems & QA:** server-authoritative AI state machine, hit validation, damage on server, loot on server; 2-player test; performance with all VFX on screen.

## Chest / roulette / gacha

1. **Plan:** reward table with odds, currency/price, pity rules, **compliance** (paid random items require disclosed odds and must follow current Roblox policy: read `library/skills/roblox-monetization-compliance/` first), animation length (2-5 s, skippable after first time).
2. **Model:** chest with lid as separate part (hinge pivot) or a wheel with segments; palette UVs; glow interior.
3. **Layout:** placed in a lit, uncluttered spot with a ProximityPrompt; camera framing point.
4. **Code + VFX/SFX/anim:** server picks the result with server-side `Random`, records it (DataStore/session) **before** revealing; client plays shake → lid open/wheel spin (decelerate with Quint Out to the pre-chosen segment) → rarity-coloured burst (colour per rarity, bigger for rarer) → item reveal; SFX: rising tick, open thump, rarity sting.
5. **UI:** odds panel, price, result card with rarity frame, "open again"/close; inventory updated from server state.
6. **QA:** spam-clicking can't open twice or for free; leaving mid-animation still grants the stored result; odds displayed = odds used; purchase flow idempotent.

## UI pack (shop, inventory, HUD set)

1. **Plan:** screens list, style (cartoony/LEGO, clean/glass, simulator), tokens (colours, radii, stroke, fonts), devices, data each screen shows and actions it sends.
2. **Assets:** icons (consistent stroke/size/background), panel art 9-slice (`SliceCenter`) where needed; upload and record ids.
3. **Build:** ScreenGui layers, Scale layout + constraints, components (Button, Card, Tab, CurrencyLabel, Modal) reused, StyleSheet or token module.
4. **Feel:** hover/press/open/close tweens, currency count-up, reward pops, sounds on the UI bus.
5. **Wire:** controller reads server state, sends requests; server validates.
6. **QA:** Device Simulator matrix, gamepad navigation, text overflow with long translations.

## Full scene / vertical slice

1. Plan the slice: one complete loop (spawn → do the thing → get rewarded → spend) at final quality in a small area. Write deliverables per discipline.
2. Greybox and code the loop with placeholder art; playtest until fun.
3. Replace art (Blender kits + Studio layout), then VFX/SFX/animation, then UI polish.
4. QA, optimise, report. Only then scale content.

## Delegation

When the user asks for parallel work or subagents (`library/agents/syphodev/` has map, mesh, UI, VFX, SFX, animation and market-scout agents), give each one: the brief, its phase's guide, the scale/style rules, the files/instances it owns, and what "done" means. Integrate and run QA yourself. Without that request, do the phases in order in one session.
