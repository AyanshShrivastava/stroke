# QA and optimization checklist

Run this at the end of every production phase that touched the place, and always before telling the user something is finished. Automated part: `scripts/luau/qa_audit.luau` through Studio MCP `execute_luau` (read-only report). Manual part: the lists below. Report what was checked, what was not, and how.

## 1. Measure first

| Question | Tool |
|---|---|
| Is the client CPU/GPU-bound? | MicroProfiler (Ctrl+Alt+F6), Performance Stats (Ctrl+Alt+F7) |
| What uses memory? | Developer Console (F9) → Memory; Luau heap snapshots; Scene Analysis |
| Which scripts are hot? | Script Profiler; `debug.profilebegin/profileend` labels |
| Network cost? | Dev Console → Network; Studio Network Simulator |
| Live numbers by device? | Creator Hub performance dashboard |

Targets: 60 FPS on a mid-range phone (16.6 ms/frame), server heartbeat ~60 Hz, client memory well under ~1-1.5 GB on low-end devices. Never optimise without a before/after number.

## 2. Automated audit (`qa_audit.luau`)

Read-only. Returns counts and the worst offenders for:
- Parts/MeshParts total, unanchored static-looking parts, decoration with collision on, `PreciseConvexDecomposition` meshes, MeshParts with `RenderFidelity = Precise`.
- Triangle-heavy MeshParts (when available through Studio), unique MeshIds vs instances.
- ParticleEmitters: total, enabled with high `Rate`, very long lifetimes, huge sizes, `LightInfluence` > 0 on glow layers; Beams/Trails count; `Highlight` count vs the 255 client limit (disabled ones count).
- Lights with `Shadows = true`.
- Sounds without `SoundGroup`; Sounds playing on the server; looping Sounds in non-persistent parts under streaming.
- GuiObjects sized by Offset only at container level; `TextScaled` without `UITextSizeConstraint`; ScreenGuis with `ResetOnSpawn = true`.
- Scripts: count, disabled scripts, `wait(` / `spawn(` / `delay(` legacy calls (deprecated), `while true do` without yields (pattern search).
- Workspace: `StreamingEnabled`, `LightingStyle`, `FallenPartsDestroyHeight`.

## 3. Manual QA by domain

**Maps**
- [ ] Walk the critical path; nothing blocks, nothing lets you fall out unintentionally; kill/respawn works.
- [ ] Spawn → first goal under 15 s; landmarks visible.
- [ ] No z-fighting or gaps at player height; no floating props.

**3D models**
- [ ] Size vs 5-stud character correct; pivot at base; no inverted normals (look from all sides); textures load.
- [ ] Collision fidelity appropriate; decoration non-collidable; triangles in budget.

**VFX**
- [ ] Readable from gameplay distance; synced to markers; ends cleanly (no leftovers); within particle/emitter budget; looks right on low quality.

**SFX**
- [ ] All Sounds routed to a bus; volumes balanced (player actions loudest); variants on frequent sounds; spatial ranges sensible; settings sliders work.

**UI**
- [ ] Device Simulator: small phone portrait/landscape, tablet, 1080p, 4K, console. Nothing clipped, overlapping or off-screen; touch targets ≥ 44 px; gamepad navigation; text ≥ 14 px.

**Animation and cinematics**
- [ ] No foot sliding on locomotion; priorities don't fight; markers fire; cutscene restores camera, HUD and controls (including on skip, death, error).

**Gameplay/code**
- [ ] Output clean (no errors/warnings) after a full playtest; no infinite yields.
- [ ] Remotes validated and rate-limited; purchases idempotent; data saves and loads (test leave/rejoin).
- [ ] Two-player test (Studio Test → 2 players) for replication bugs.

## 4. Optimisation playbook (by symptom)

| Symptom | First fixes |
|---|---|
| Low client FPS | Fewer shadowed lights; `CastShadow = false` on small parts; reduce particle overdraw; merge/instance repeated geometry; streaming on; lower `RenderFidelity` on detailed meshes |
| Memory grows | Disconnect per-player/character connections; clear tables on `PlayerRemoving`; destroy one-shot VFX/SFX; check unparented instances in Scene Analysis |
| Spikes every N seconds | Stagger autosaves/loops; pool instead of `Clone()` bursts; avoid synchronized timers |
| Server lag | Event-driven code instead of per-frame loops per player; anchor static parts; fewer unanchored assemblies; throttle AI think rates |
| High ping/rubber band | Batch/throttle remotes; tween on clients; smaller payloads |
| Long joins | Streaming; fewer unique assets; preload only critical assets |
| Physics jitter | Network ownership set deliberately; constraints instead of CFrame-setting unanchored parts |

Luau hot paths: cache services and instances; no `GetDescendants`/`FindFirstChild` per frame (use tags/sets); reuse tables; `--!native` only for math-heavy modules.

## 5. Low-end/mobile pass

- Studio Settings → Rendering → Editor Quality Level 1; the lowest quality now draws at least ~500 studs: check distant detail.
- Halve VFX counts at `SavedQualityLevel` ≤ 3; disable decorative shadows; shorter `StreamingTargetRadius` if memory is tight.
- Test touch controls with the UI open.

## 6. Reporting

In the final answer, separate:
- **Verified:** what you ran (audit output numbers, playtest done, screenshots taken).
- **Not verified:** what needs a live server, a real phone, or a second player.
- **Known issues** with the next action for each.

Never claim a playtest, render, import or test that did not happen.

## Sources

EL4CTEO/roblox-skills `roblox-performance` (MIT) for tool names and targets; gogolumo/rbsmithy-roblox-claude-skill (MIT) playbook topics (frame budget, low-end pass, UI device test, asset audit); Creator Hub performance pages (checked 2026-12).
