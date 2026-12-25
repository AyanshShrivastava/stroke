# VFX guide (Roblox)

Expert manual for building, timing and budgeting Roblox visual effects. Read the section you need. Numbers marked *(measured)* come from a statistical pass over ~23,000 emitters in professional community effect packs (see Sources); numbers marked *(docs)* come from the Creator Hub; the rest is craft judgement.

## 0. Rules that decide whether an effect works

1. **Gameplay first.** An effect communicates an event (hit landed, item ready, danger zone). Decide the message, then the shape. One dominant shape per moment; everything else supports it.
2. **Three beats.** Anticipation (build-up, gathers inward) → impact (fast, bright, biggest silhouette, 1-3 frames) → dissipation (slower smoke, embers, ring, light fade). An effect without anticipation feels weak; one without dissipation feels cheap.
3. **One clock.** Drive every layer (particles, parts, beams, lights, sounds, camera shake) from a single effect time so it can be frozen, slowed (hitstop) and synced to an animation marker.
4. **Judge from the player camera.** A projectile impact is seen from its whole range away. Check close (shape) and far (readability) views.
5. **Client-side presentation.** The server decides that something happened and tells clients; clients play the effect. Damage and rewards never wait on an effect.

## 1. Where effects live and how they play

- Templates in `ReplicatedStorage.VFX.<EffectName>` (one Model or Folder per effect, emitters disabled, `Rate = 0` for burst layers).
- Server → clients: an `UnreliableRemoteEvent` carrying the effect name (string) and a CFrame or position. Unreliable events drop payloads over ~1 KB, so never send instances or big tables.
- Each client clones the template, positions it, plays it and destroys it when the last particle dies (`lifetime max + longest delay`). For effects that fire constantly (muzzle flash, footsteps), **pool** instead of cloning.
- Attribute convention shared by community VFX editors (and by `scripts/luau/vfx_play.luau`):

| On | Attribute | Meaning |
|---|---|---|
| ParticleEmitter | `EmitCount` | Burst this many particles (cap ~500) |
| ParticleEmitter | `EmitDelay` | Seconds after the effect starts (absolute, not cumulative) |
| ParticleEmitter, Beam, Trail | `EmitDuration` | Stay enabled for this long (emitters use their `Rate`) |
| Point/Spot/SurfaceLight | `EmitDuration` | Brightness fades to 0 over this long |
| Effect root | `EffectDuration` | Total length if nothing else defines it |

- **Sync to animation:** put a named marker on the impact keyframe and play the effect from `track:GetMarkerReachedSignal("Impact")`. Never sync with `task.wait(0.35)` guesses: animation speed and network delay drift.

## 2. ParticleEmitter properties that matter

| Property | Use | Typical values |
|---|---|---|
| `Texture` | Shape of each sprite. White/greyscale art tinted by `Color` reuses better than coloured art | Soft glow, ring, spark streak, smoke puff, crack, star |
| `Color` (ColorSequence) | Hot core → cooler edge over life (white → yellow → orange → transparent-ish dark) | 2-4 keypoints |
| `Size` (NumberSequence + envelope) | *(measured)* grow 47%, constant 22%, swell (grow then shrink) 18%, shrink 12% | Flash: 0 → 2.5R in 0.06-0.1 s |
| `Transparency` | Fade-out; end at 1 (or above) so particles never pop | Ease the last 30% |
| `Lifetime` (min, max) | *(measured)* most layers ≤ 1 s; flashes 0.05-0.15; smoke 1-3 | Use a range for variety |
| `Speed` / `SpreadAngle` | Ejection | Streaks 60-200; smoke 10-120; rings ~0.001 (just to orient) |
| `Drag` | Half-life of speed in seconds; makes fast bursts settle | 0 (no slow-down, *(measured)* 55%) or 5-12 for bursts |
| `Acceleration` | Gravity on debris (`0,-30,0`), rise on smoke/embers (`0,3,0`) | |
| `LightEmission` | Additive blending (1 = glow, adds to what is behind) | *(measured)* ~45% of layers are fully additive (1), ~45% use 0 |
| `LightInfluence` | 0 = keeps its own colour in the dark (glows); 1 = lit by the scene (smoke) | *(measured)* 90% of layers use 0; smoke 0.35-1 |
| `Brightness` | Multiplies emitted light when `LightInfluence` is low | *(measured)* most layers 1-20; flashes ~10 |
| `ZOffset` | Moves the layer toward (+) or away (−) from the camera without changing screen size; use it to order layers | ±1 for a 10-stud orb, 0-3 for impacts, tens of studs for huge explosions |
| `Orientation` | `FacingCamera` (default sprite), `VelocityParallel` (streaks/sparks), `VelocityPerpendicular` (flat rings, shockwaves) | *(measured)* 48% / 20% / 30% |
| `Squash` (NumberSequence) | Non-uniform scaling over life: positive values make the sprite tall and narrow, negative values wide and flat. With `VelocityParallel` it turns dots into speed streaks without a streak texture (check the sign on your texture) | Used on ~22% of pro layers *(measured)* |
| `Shape`, `ShapeStyle`, `ShapeInOut`, `ShapePartial` | Emit from the parent part's Box/Sphere/Cylinder/Disc volume or surface. `Inward` on a sphere = gathering (anticipation). `ShapePartial` < 1 on a Disc = ring | Emitter must be a direct child of a part sized for the shape |
| `FlipbookLayout` / `FlipbookMode` / `FlipbookFramerate` | Animated sprites from a 2x2, 4x4 or 8x8 sheet. `OneShot` plays once over the lifetime (smoke, explosions), `Loop`, `PingPong`, `Random` | *(measured)* 4x4 OneShot dominates |
| `LockedToPart` | Particles follow the emitter (auras, held torches). Off for anything thrown off | |
| `TimeScale` | Per-emitter slow motion; a smoke layer at 0.7 lingers behind the core | |
| `Rate` vs `:Emit(n)` | `Rate` for continuous streams (auras, fire); `Emit(n)` for bursts | *(measured)* 70%+ of pro layers are bursts |
| `RotSpeed`, `Rotation` | Spin on rings, stars and wind arcs | ±15-200 |
| `VelocityInheritance` | Trails from moving sources | 0-0.5 |
| `WindAffectsDrag` | Leaves, dust, snow | |

## 3. Layer skeletons (start points, not targets)

R = effect radius in studs. Times relative to the hit.

**Impact / explosion**

| Time | Layer | Recipe |
|---|---|---|
| −0.15 s | Anticipation | Glow shrinking 1.5R → 0, fast spin; or a sphere emitter with `ShapeInOut = Inward` |
| 0 | Flash | Soft ball or 4-point flare, Size 0 → 2.5R, Lifetime 0.06-0.1, Brightness ~10, `LightEmission` 1, `ZOffset` in front |
| +0.03 | Stars | Spiky sheet, Lifetime 0.08-0.15, EmitCount 2-6; add a black twin behind and a white copy in front for punch |
| +0.03 | Dark backing | Soft black blob 2-4R behind the flash (contrast makes glow read in daylight) |
| +0.05 | Streaks | `VelocityParallel` + `Squash`, Speed 60-200, Drag 8-12, a few dark twins |
| +0.05 | Shockwave ring | `VelocityPerpendicular`, Speed 0.001, grows to 2-3R over 0.2-0.4 s, fades to 1 |
| +0.05 | Smoke | 4x4 OneShot puffs, Speed 50-120, Drag ~8, Lifetime 1-1.5, `TimeScale` 0.7, warm + grey pair, `LightInfluence` 0.5-1 |
| +0.05 | Embers | Dots, `LightEmission` 1, Speed 10-120, Drag 10, Lifetime 0.75-2, slight upward acceleration |
| 0 → 0.5 s | Light | `PointLight` Brightness 7-16, Range 7-15, fading to 0 |
| 0 | Optional | Ground decal (scorch/crack) fading over 2-4 s; camera shake 0.1-0.2 s; `Highlight` flash on the victim |

**Slash / swing**: `Trail` between two Attachments on the weapon (`Lifetime` 0.1-0.25, `MinLength` 0.05, `FaceCamera` true, `WidthScale` tapering to 0, `LightEmission` 1) + a crescent sprite emitted once at the arc centre (`VelocityPerpendicular`, grows fast, fades in 0.15 s) + sparks on hit.

**Beam / laser**: `Beam` between two Attachments, `TextureMode = Wrap` with `TextureSpeed` for flow, `Segments` 10-30 when `CurveSize0/1` bends it, `Width0/Width1`, `LightEmission` 1, `FaceCamera` true; muzzle flash + impact skeleton at the far end; optional second, thinner beam with different `TextureSpeed` for depth.

**Aura / buff**: continuous low-`Rate` emitter on a part around the character (`Shape = Cylinder`, `ShapeStyle = Surface`, `LockedToPart`), upward acceleration, `LightEmission` 1, 6-20 particles alive max; optional `Highlight` with low `FillTransparency`.

**Wind / dash**: 3-6 near-transparent grey arcs and rings (`VelocityPerpendicular`), growing to 25-35 studs by 60% of life, `RotSpeed` ±15-20, over a squashed ground-skirt copy of the smoke.

**Pickup / reward**: anticipation sparkle → item pop (`UIScale`/size punch) → 8-20 confetti/coin sprites with gravity → soft ring. Pair with a rising-pitch SFX (see `sfx-audio-guide.md`).

## 4. Beams, Trails, Highlights and lights

- **Beam**: needs `Attachment0`/`Attachment1`; `Segments` only matter when curved; `ZOffset` for layering; textures should tile horizontally.
- **Trail**: emits while the attachments move; `Lifetime` controls length; `MinLength` avoids jitter when still; set `Enabled = false` between swings to avoid ghost trails.
- **Highlight**: outline/fill on a model. The Creator Hub highlighting guide sets the client limit at **255 at once**; extras are silently ignored and a **disabled Highlight still takes a slot**, so delete the ones you won't reuse. Adding or removing one rebuilds geometry (frame spikes): restyle or fade existing ones instead of creating new ones every hit. The first one on screen can cost up to ~1 ms of GPU on phones. `Adornee` must be a Model or BasePart (a Folder draws nothing, no error). Don't nest highlighted objects. One per focused target, `DepthMode = Occluded` unless seeing through walls is intended.
- **Lights**: a short-lived `PointLight` sells an impact more than ten extra particles. `Shadows = true` on very few lights; fade brightness, don't pop.
- **Neon parts / ForceField material**: cheap solid shapes for slashes, shields and shockwave meshes; tween `Size`, `Transparency` and `CFrame` on the client.
- **Mesh VFX**: ring, sphere, crescent and spike MeshParts with `Material = Neon` or a texture with `Transparency`, scaled and faded by tween. Anchored, `CanCollide/CanTouch/CanQuery = false`, `CastShadow = false`.

## 5. Budgets

- Particles alive per effect: a few hundred is fine; pro hits use 1-6 particles per layer and 40-60 emitters for a 1-second moment. Always-on effects: far leaner (≤ 3 emitters, ≤ 30 particles).
- Each emitter is a draw call (particles don't batch). Overdraw (big, overlapping, transparent sprites covering the screen) costs more than many small sprites.
- Don't change emitter properties every frame; set once, `Emit`, done.
- Effect parts: anchored, no collision/query/touch/shadows. Physics debris is a frequent real cause of lag: few pieces, short life.
- Quality scaling: a LocalScript can read `UserSettings():GetService("UserGameSettings").SavedQualityLevel` and play a lighter variant at low settings.
- Mobile: halve counts and sizes; test on the lowest graphics level.

## 6. Checklist before calling an effect done

- [ ] Message clear from the gameplay camera at real distance.
- [ ] Anticipation, impact and dissipation present; impact is the brightest and shortest beat.
- [ ] Layers ordered with `ZOffset`; glow layers `LightInfluence` 0; smoke lit by the scene.
- [ ] No particle pops: transparency ends at 1, size eases out.
- [ ] Played on clients from a server signal; no damage waits on it.
- [ ] Synced to animation markers, not hard-coded waits.
- [ ] Cleaned up (no leftover clones, no enabled emitters) — run `scripts/luau/qa_audit.luau`.
- [ ] Particle and emitter counts within budget; tested at low quality and on a phone in Device Simulator.
- [ ] Sound layered on the same clock (see `sfx-audio-guide.md`).
- [ ] Edit-mode check: Studio windows that are not focused may not age particles; judge final timing in a playtest.

## 7. Where to go deeper

`library/skills/roblox-vfx/`, `library/skills/roblox-vfx-animation/`, archived `roclicks-skills-main` VFX guides, vault `07 Lighting VFX and Audio` and `47 Game Feel and Juice`.

## 8. Tools in the library

- `library/skills/roblox-vfx/` (SyphoDev): browser simulator of Roblox's VFX instances to judge an effect frame by frame, a generator that builds **2,000+ original particle textures** locally (Python with numpy, scipy and Pillow; run once per machine, see its "First run"), Blender meshes for effect bodies (crescents, craters, debris), a pre-recording gate, and a **harvester** that turns free Creator Store packs you own into portable JSON recipes plus a `VFXKit` runtime module (harvested effects are for study, not for shipping). Its traps list covers solid-core textures on huge planes, thin crescent bands vanishing, and SurfaceAppearance drawing pale for ~1 s on first show (pre-warm by drawing the part hidden from t = 0).
- Archived `roclicks-skills-main` VFX guide: layered emitters with custom flipbooks, attribute-driven emit module (same convention as `scripts/luau/vfx_play.luau`), a capture tool that freezes an effect at chosen moments, layered camera shake.
- Traps and caps for particles, trails and Highlights: `traps-and-limits.md` §3.

## Sources

Craft patterns and measured numbers distilled (in our own words) from adnvli/vfxskill (MIT) and Frxctured/roblox-vfxmith (MIT) catalogue statistics; property behaviour from the Creator Hub ParticleEmitter, Highlight and particle-emitters pages (checked 2026-12).
