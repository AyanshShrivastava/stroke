# Traps and limits (symptom → cause → fix)

Short list of the mistakes that cost the most time in Roblox creative work, with the engine numbers agents tend to invent. Read the section for the phase you are in **before** building, and again when something "doesn't work". Labels: **[docs]** = Creator Hub (checked 2026-12); **[field]** = measured in real projects by the roblox-brain author, verify on your content.

## 1. Building, geometry and lighting

| Symptom | Cause | Fix |
|---|---|---|
| Flicker where two faces meet | Coplanar or almost coplanar faces (even 0.005 studs apart) [field] | Push one face ~0.01 studs inside the other; CSG cutters should overshoot the surface by ~0.05 per side |
| Hairline gaps between parts | Odd decimals (0.333, 1.17) adding up | Snap sizes/offsets to 0.125 / 0.25 / 0.5; place sub-parts relative to an anchor part's CFrame, not guessed world positions |
| Players walk through, get stuck in or escape a mesh map | Visible mesh used as collision; `CollisionFidelity` is never exact (`Box` = bounding box, `Hull` fills cavities) | Meshes `CanCollide`/`CanQuery` off; invisible box/wedge parts for walkable and blocking surfaces; walk every gate before handover |
| Props slide off shelves seconds after Play | Only the base was anchored | Anchor all display props |
| "No scripts" store pack runs scripts | Descriptions aren't evidence [field] | Inspect the whole inserted hierarchy for scripts before Play; ask before inserting paid/cross-owner assets |
| Rotated model "didn't move" by its bounding box | `GetBoundingBox` is oriented to the pivot | Measure world extents from part corners |
| Props float or sink on smooth terrain | Raycast in the same frame terrain was written; visible surface ~1-1.5 studs above occupancy [field] | Wait a frame, place on a raycast hit, tilt to the hit normal |
| Room burns white | Many PointLights add up (32 × Brightness 1.5 blew out a room; 0.25 with Range 16 read right) [field] | Fewer, dimmer lights; merge bulbs closer than ~2 studs; Neon in dark tones keeps its hue |
| Metal/smooth plastic looks flat | `EnvironmentDiffuseScale`/`EnvironmentSpecularScale` at 0 | Raise them (0.5-1), lower `Ambient`/`OutdoorAmbient` |
| `ShadowSoftness` does nothing | Only works with `LightingStyle = Realistic` on capable devices | Switch style or drop the tweak |
| Colour grading ignored | Only the most recently parented `ColorGradingEffect` under Lighting applies; effects under Camera show only to that player | One grading effect; know where it lives |
| Effect visible in Studio, missing on phones | Some post effects turn off at low quality | Preview at the lowest and highest Editor Quality Level before tuning |
| `Lighting.Technology` script error | Deprecated and not scriptable [docs] | Set `LightingStyle` + `PrioritizeLightingQuality` in Studio (see `maps-level-design.md` §5) |
| Terrain thinner than 16 voxels vanishes on some clients | Small streaming radius [field] | Keep terrain thick |

Limits: avatar ~5 studs tall, eyes ~4.5; draw distance at lowest quality ≥ 500 studs; `EditableMesh` 20,000 triangles / 60,000 vertices (a quad = 2 triangles); custom terrain material slots 2-63 (Expanded Terrain). Published games need "Allow Mesh & Image APIs" on to use EditableMesh/EditableImage.

## 2. Animation

| Symptom | Cause | Fix |
|---|---|---|
| Animation plays for you, nobody else sees it | Wrong side: player characters load/play on the owning client; any other Animator (NPC, prop) must load and play on the **server**; an Animator created on a client never replicates | Create Animators on the server; play NPC animations on the server |
| Animation silently doesn't play live | The experience has no permission to the asset | Publish it under the group that owns the game, or grant the experience on the asset's permissions page; Output shows a clickable error |
| "AnimationTrack limit of 64 exceeded", ghost poses | `LoadAnimation` always creates a new track; every loader shares one Animator's cap | Load once per Animator, find tracks with `Animator:GetTrackByAnimationId`, destroy tracks you stop for good |
| Attack looks half-strength | Same priority blends 50/50 | Raise priority (`Core < Idle < Movement < Action < Action2 < Action3 < Action4`); never compare enum numbers (`Core` = 1000, `Idle` = 0) |
| Distant NPCs animate choppy | Animation LOD throttling | `Animator.PreferLodEnabled = false` only on key NPCs |
| Scripted face expression never shows | Default idle/walk write face controls every frame | Strip face channels or apply after the Animator; check in Play |
| State machine flickers | Several transitions true at the same priority → random pick | Distinct transition priorities |

## 3. VFX

| Symptom | Cause | Fix |
|---|---|---|
| Stream thins out on phones | One emitter is capped (~400 particles/s, ~100/s on mobile) [field, not in the class reference] | More emitters, bigger or longer-lived particles, not a higher `Rate` |
| Smoke cut off / particles vanish | `Lifetime` is capped (~20 s) [field]; destroying an emitter kills live particles | Disable, wait the longest lifetime, then destroy (`vfx_play.luau` does this) |
| Flipbook stops on older phones | Clients drop flipbooks under memory pressure | Fewer unique flipbooks, smaller textures |
| `Brightness` does nothing | Only scales light when `LightInfluence = 0` | Set `LightInfluence` 0 on glow layers; small accents need Brightness ~4 |
| Trail streaks across the map | It records the teleport | Move, then `Trail:Clear()` |
| Effect fine in Studio, invisible live | `rbxasset://textures/vfxpreview/...` exists only in local Studio | Upload every texture; one broken id hides every copy |
| Particles left behind as a welded model moves | Model pivot frozen after `PivotTo` | Parent emitters to an Attachment on a welded part |
| Highlights stop showing | 255 per client, disabled ones count [docs] | Delete unused ones; restyle instead of add/remove |
| Tween sequence skips a phase | A new tween on the same property cancels the old (`Completed` fires Cancelled) | Start the next phase on real completion |
| Spring/camera shake explodes at low FPS | Explicit integration at big `dt` | Fixed substeps (1/240 s), clamp `dt` to 0.1 s |

Check effects with `TimeScale = 0` to freeze a frame for a screenshot (screen capture has ~1 s latency), under the game's real lighting.

## 4. Audio

| Symptom | Cause | Fix |
|---|---|---|
| Plays for you, silent for others | Uploaded audio is private until the experience is granted | Grant the experience on the asset page, or upload as the owning group |
| 3D `AudioEmitter` silent, 2D fine | No `AudioListener` | Set `SoundService.DefaultListenerLocation` to Camera/Character in Studio, or wire your own listener; same `AudioInteractionGroup` |
| `AudioPlayer.IsPlaying` true, nothing heard | Nothing wired | `AudioPlayer → Wire → AudioDeviceOutput` (or `→ AudioEmitter`); effects are wired in between, not parented |
| Toolbox sound has no Audio API features | Store inserts a legacy `Sound` | Put the asset id into an `AudioPlayer` |
| UI click pans as the camera turns | 2D cue played on a 3D source | UI and own-weapon sounds flat: `Sound` in SoundService or `AudioPlayer → AudioDeviceOutput` |
| Blast distorts | `Volume` above 1 clipped [field] | Keep Volume ≤ 1; raise `RollOffMinDistance` to make it carry |
| Hit sound late | Peak 0.45 s into the file [field] | Trim leading silence; start just before the peak |
| Middle hit of a combo silent | Cooldown longer than the fastest real hit spacing | Size caps from real timings; every visible hit gets a sound |
| Walls muffle AudioEmitters but not Sounds | Acoustic simulation is Audio API only in live games | Occluded sources on the Audio API |

Upload limits [docs]: mp3/ogg/wav/flac, < 20 MB, < 7 min, ≤ 48 kHz; 100 uploads per 30 days unverified, 2,000 ID-verified. Levels [field]: music ≈ −28.5 LUFS, ambience ~5 dB under music, effects ≈ −18 LUFS, true peak ≤ −3 dBTP.

## 5. UI

| Symptom | Cause | Fix |
|---|---|---|
| Cut off on notched phones | ScreenGui canvas smaller than the screen (`ScreenInsets` default `DeviceSafeInsets`; 780×360 → 685×338) [field] | Lay out on the ScreenGui's `AbsoluteSize`; interactive UI in `CoreUISafeInsets` |
| Overlap maths off by the top bar | `AbsolutePosition` is measured below the inset in every ScreenGui | Add `GuiService:GetGuiInset().Y` for screen Y |
| Top-centre pill off-centre | `TopbarSafeInsets` is lopsided | Place from `GuiService.TopbarInset` and re-place when it changes |
| Text tiny on PC / huge on phone | `UITextSizeConstraint` limits are screen px and ignore `UIScale`; `TextScaled` stops at 100 px | Scale the caps with the stage or drop them |
| Whole screen blurry | Lives inside a `CanvasGroup` (resolution capped by quality) | Plain Frame; reparent into a CanvasGroup only for the fade |
| Gamepad stuck or focus jumps to the HUD | No `SelectionGroup` boundary, focus on hidden button | Selection groups per menu; clear `GuiService.SelectedObject` on close |
| Mobile players in portrait | `StarterGui.ScreenOrientation` default `Sensor` | `LandscapeSensor` in every place |
| 4th tool missing on phones | Default hotbar: 10 slots desktop, **3 on touch** [field, Studio-verified] | Custom hotbar + bag for 4+ tools |
| Console detected wrong | `IsTenFootInterface` deprecated | `ViewportDisplaySize == Large` for layout, `PreferredInput` for controls; inset from every TV edge |
| Menu reopens blank / opens twice | Stale close tween finished after reopen | One controller per window, cancel token for tweens |
| Clicking inside closes the menu | Plain Frame passes input | `Active = true` on the panel |
| List opens scrolled to the middle | `UIListLayout.VerticalAlignment = Center` in a ScrollingFrame | `Top` |
| BillboardGui balloons across the screen | Offset sizes don't shrink with distance | Scale sizes + `TextScaled` |

API facts: flex is `UIListLayout.HorizontalFlex/VerticalFlex` + `UIFlexItem` (there is no `UIFlexLayout`); `UIGridLayout` ignores child `Size`; animate `UIGradient.Offset/Rotation`, not its colours; never `RichText` on player text; build big windows detached and parent once (~1.4k instances: 55 ms in place vs 41 ms detached [field]).

## 6. Camera and cutscenes

| Symptom | Cause | Fix |
|---|---|---|
| Camera clips through a mesh map | Default occlusion ignores `CanCollide = false` and nearly transparent parts | Collidable, visible geometry where walls are; verify with rays in Play |
| Shift lock / camera mode won't change from a LocalScript | `DevEnableMouseLock`, `DevComputerCameraMode` are server-set | Set on the server / StarterPlayer; never make shift lock the only way to aim |
| Aim ray off by the top bar | Mixed spaces: `GetMouseLocation` ignores the inset → `ViewportPointToRay`; `InputObject.Position` includes it → `ScreenPointToRay` | Match the pair; scale the unit ray before raycasting |
| View drifts after recoil/shake | Default camera reads its own rotated CFrame back | Remove the kick before the camera step, re-apply after (translation-only shake doesn't drift) |
| Cutscene camera snaps back | The game's camera controller keeps writing | Bind the override at `RenderPriority.Last`, disable other camera controllers during the shot |
| Fast subject trails | Exponential follow lags ~speed/rate | Lead the follow point by velocity × dt |
| Spare cameras vanish | Setting `CurrentCamera` destroys other Cameras directly under Workspace | Keep them in a Folder |

Use `CFrame.lookAt(at, target, up)` (not `CFrame.new(pos, lookAt)`); near straight up/down pass your own `up`.

## 7. Studio MCP

See `mcp-coordination.md` §1 for the full rules. Traps: every call targets a `studio_id` (wrong id = writes in the wrong place); `execute_luau` freezes Studio until it yields (chunk ~1,000 items with `task.wait()`); calls are stateless with their own `require` cache; a bare "Unknown error" may still have run, read back before retrying; scripts over ~200,000 characters are refused; in Rojo projects files own the code; captures lie when Studio isn't rendering; `ChangeHistoryService:Undo()` from MCP doesn't restore destroyed instances, so back up first.

## Sources

TabooHarmony/roblox-brain v3 (MIT; skills `roblox-building`, `roblox-animation-vfx`, `roblox-audio`, `roblox-ui`, `roblox-camera`, `roblox-studio-mcp`), rewritten in our own words; [field] numbers are that author's measurements. Highlight limit and lighting deprecations checked on the Creator Hub (create.roblox.com/docs/effects/highlighting, Lighting class) in 2026-12. Particle rate and lifetime caps are not in the class reference: treat them as field values.
