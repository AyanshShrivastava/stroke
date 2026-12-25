# Luau architecture, animation and cinematics

How the code that runs creative features is organised, how animations get from Blender into gameplay, and how to stage cutscenes. Deeper: `library/skills/roblox-code/`, `roblox-animation/`, `roblox-secure-remotes/`, `library/archive-guides/cutscene-skill-by-fwjelaa/`, `library/collections/openrig-studio/`.

## 1. Client/server architecture

```
ReplicatedStorage/
  Shared/        -- types, config, pure utilities (no side effects)
  Remotes/       -- RemoteEvent / UnreliableRemoteEvent / RemoteFunction instances (or a remotes module)
  Assets/VFX, Assets/SFX, Assets/Animations   -- templates
ServerScriptService/
  Services/      -- one ModuleScript per domain: Combat, Economy, Data, Quests…
  Main.server.luau  -- requires and starts services in order
StarterPlayerScripts/
  Controllers/   -- UI, Input, Camera, VFX, SFX, Cutscene
  Main.client.luau
ServerStorage/   -- server-only templates (loot tables, NPC models)
```

- `--!strict` and typed module APIs. One responsibility per module; `Init` (wire) then `Start` (run) phases so services can reference each other safely.
- **Server authority:** the server owns health, currency, inventory, cooldowns, hit validation, purchases. Clients send *intent* ("I want to swing", "buy item 12") and render results.
- Remotes: validate every argument (type, range, NaN/inf, instance ancestry, ownership), rate-limit per player, never trust client-sent damage, positions beyond tolerance, or prices. `UnreliableRemoteEvent` for cosmetic high-frequency events (VFX/SFX cues, look direction).
- Replication of presentation: server sets state (attribute, value) or fires a cue; clients play VFX/SFX/tweens locally.
- Clean-up: every connection made per player/character is disconnected on leave/death (Trove/Maid pattern or explicit tables). `CollectionService` tags instead of scripts inside every clone.

## 2. Animation: Blender → Roblox → gameplay

1. **Rig:** R15 (or R6) proportions; for custom rigs, `Motor6D` joints between parts with names the code expects. In Blender: bones match the Roblox joint names, scale 1, root at origin, no leaf bones.
2. **Animate:** strong key poses first (anticipation, contact, recoil, settle), then breakdowns; arcs on hands/feet; ease in/out; 1-2 frame holds on impact. Attack timing that reads in Roblox: wind-up 0.15-0.35 s, strike 0.05-0.12 s, recovery 0.2-0.5 s.
3. **Export:** one animation per FBX, Bake Animation on for that export only; or animate directly in Studio's Animation Editor (rig imported or built in Studio).
4. **Import/publish:** Animation Editor → Import FBX → publish; the asset must be owned by the experience owner (user/group) or it silently fails in live servers.
5. **Markers:** add named markers (`Hit`, `FootL`, `FootR`, `Release`, `VFX_Start`) at the exact frames. Gameplay, VFX and SFX listen to `track:GetMarkerReachedSignal(name)` (`KeyframeReached` is superseded).
6. **Playback:**
   - Load each Animation once per Animator; cache tracks; reuse.
   - Priorities: `Core < Idle < Movement < Action < Action2 < Action3 < Action4`. Attacks Action+, emotes Action, locomotion Movement.
   - `track:Play(fadeTime, weight, speed)`, `AdjustSpeed`, `AdjustWeight`, `Stop(fade)`.
   - Player's own character: play on the client (replicates through its Animator). NPCs: server, or clients for purely cosmetic crowds.
   - Replace default animations by editing the `Animate` script's values on `CharacterAdded` or shipping a custom `Animate`.
7. **Procedural:** `IKControl` for look-at, foot planting, reaching; Animation Graphs / state machines for locomotion and combos where the project uses them.
8. **Tweening vs animation:** `TweenService` for anchored parts, doors, platforms, UI and camera; never for unanchored physics (use constraints). Tween models through a `CFrameValue` + `PivotTo`.

OpenRig Studio rules worth remembering when writing keyframes by hand or with AI: R15 faces −Z, ground y = 0; easing is taken from the **earlier** keyframe; rotations blend the short way (split turns > 120° into steps); root offsets do not scale with bigger rigs (vault note `Animation Rules - OpenRig Studio`).

## 3. Cinematics and cameras

- Cutscenes run on the **client**: `camera.CameraType = Enum.CameraType.Scriptable`, then drive `camera.CFrame` and `FieldOfView` with tweens or a per-frame interpolation along shots; restore `CameraType = Custom` and `CameraSubject = humanoid` at the end (also on error and on character death).
- **Shot list first:** for each shot, start/end CFrame, FOV, duration, easing, subject, cue (VFX/SFX/dialogue). Typical: establishing wide (2-4 s) → medium on subject → close-up on reaction → return to gameplay.
- Camera language: ease-in-out (Sine/Quad) for drifts; quick cuts on action; FOV 50-70 for drama (narrower = more cinematic), 70-80 gameplay; avoid rolling the camera unless stylized; keep the horizon level.
- Use invisible anchored parts named `Shot_01_Start`/`Shot_01_End` placed in Studio as camera markers, read their CFrames in code (easy to adjust without editing code).
- Letterbox bars (ScreenGui), hide HUD (`StarterGui:SetCoreGuiEnabled` and own HUD), lock input (disable controls via `PlayerModule` controls or Input Action System contexts), allow skip after first view.
- Characters in cutscenes: clones or anchored NPC rigs with their own Animators; play animations with markers driving dialogue and VFX.
- Sync: one cutscene clock; events at absolute times (`at 2.4 s: play SFX "Roar"`, `at 2.5 s: camera shake`). Don't chain `task.wait`s that drift.
- Camera shake: offset applied on top of the scripted CFrame with decaying noise (amplitude 0.2-1 stud, 0.1-0.4 s), not by moving the subject.
- Return to gameplay smoothly: tween from the last shot to the default camera position over 0.4-0.8 s before switching back to Custom.

## 4. Anti-exploit for creative features

- Cutscene triggers, rewards at the end, skip buttons: the server decides eligibility; client only plays.
- Ability VFX are requested via remote → server validates cooldown, range, line of sight, state → server applies damage → broadcasts the cue.
- Shops/chests/roulettes: server picks the result (seeded `Random` on the server), stores it before revealing, client only animates the reveal. Odds displayed must match server odds (see monetization rules in `roblox-monetization-compliance`).
- Never let the client set `WalkSpeed`, `JumpHeight`, position teleports or animations that grant gameplay advantages without server checks.

## 4b. Prove code before Studio (four gates)

For Rojo projects, keep disk as the source of truth and run four gates in about a second, without Studio: `rojo build` (does it assemble?) → `lune run test` (pure game rules in Core modules with headless specs) → `selene` (lint) → `stylua --check` (format). `library/skills/roblox-code/scripts/check.py` runs them in order and its scaffold starts green; only then `rojo serve` to Studio. Camera and animation traps (replication side, 64-track cap, priorities, cutscene camera fighting the controller, recoil drift): `traps-and-limits.md` §2 and §6.

## 5. Checklist

- [ ] Modules organised by domain; `--!strict`; server authority for state and rewards.
- [ ] Every remote validated and rate-limited; cosmetic cues on unreliable remotes.
- [ ] Animations owned by the experience owner; tracks cached; priorities set; markers drive hits/VFX/SFX.
- [ ] Cutscene restores camera, HUD and controls on finish, error, death and skip.
- [ ] Shots defined by marker parts; one clock for camera, VFX, SFX and dialogue.
- [ ] No server-side tweening of visuals; no unanchored tweens.
- [ ] Connections cleaned per player/character.

## Sources

Creator Hub animation, camera, TweenService and security pages (checked 2026-12); summarised with EL4CTEO/roblox-skills `roblox-characters-animation` (MIT) and hildlabs/openrig-studio (MIT, bundled).
