# Maps and level design (Roblox)

Plan, greybox, light, stream and optimise a Roblox map. Pairs with `library/skills/roblox-map/` (building workflow) and `lego-stud-style-guide.md` (stud look).

## 1. Plan before building

Write a one-page map brief:
- **Purpose:** hub/lobby, obby, arena, open zone, dungeon, island chain, tycoon plot.
- **Player count and session length**, camera (third person default, first person, top-down), movement (default WalkSpeed 16, JumpHeight 7.2, Workspace.Gravity 196.2; obbies tune jumps to these, see §2a).
- **Core path:** spawn → first goal in < 15 s → loop. Mark the critical path, optional branches, landmarks.
- **Zones** with a purpose each (spawn, shop, quests, combat, social area) and their size in studs.
- **Target devices** (assume a mid-range phone) and a part/triangle budget.

## 2. Greybox (blockout)

- Plain anchored parts, one neutral colour per zone, named `BLOCKOUT_<Zone>`. No decoration.
- Measure with the character: paths ≥ 8-12 studs wide for groups (4-6 for single-file obby lanes), doorways 7-8 tall, stairs rise ≤ 1 stud per step (or a ramp ≤ ~40°), jumps tested against default JumpHeight.
- Walk it (Studio playtest or `character_navigation`) before art: time from spawn to each goal, dead ends, places you get stuck.
- Hand the screenshot to the user for approval on big maps; changes are cheap now, expensive later.

### 2a. Movement numbers (size gaps with maths, not by eye)

With default physics (gravity g = 196.2, JumpHeight 7.2 → take-off speed v₀ = √(2·g·h) ≈ 53.2 studs/s):

| Quantity | Formula | Default value |
|---|---|---|
| Jump apex | v₀²/(2g) | **7.2 studs** (the highest ledge a standing jump reaches; leave ≥ 0.5 margin) |
| Air time, flat | 2·v₀/g | ≈ 0.54 s |
| Flat gap at walk speed 16 | 16 · air time | ≈ **8.7 studs** (design comfortable gaps ≤ 7, hard ≤ 8) |
| Gap that also rises by dy | t = (v₀ + √(v₀² − 2·g·dy))/g, range = speed · t | rise 4 → ≈ 7.2 studs; rise 6 → ≈ 6.1 studs |
| Fall time from h | √(2h/g) | 20 studs → ≈ 0.45 s |

If the game changes gravity, JumpHeight/JumpPower or speed (sprint, slide, wall-run), recompute and name the profile the map was built against. For a headless check that proves reachability, kill planes, pockets with no exit and sightlines from a JSON spec, use the bundled prover: `library/skills/roblox-map/scripts/prove.py` (read its SKILL.md; movement profiles in `library/skills/roblox-map/profiles/`).

## 3. Flow, sightlines and readability

- **Landmarks:** one tall, unique silhouette per zone visible from far (tower, giant tree, statue). Players navigate by them.
- **Leading lines:** paths, fences, light poles and colour contrast pull toward goals. Brighter, warmer, more saturated = "go here".
- **Weenies and reveals:** frame the next goal through an opening; compress (narrow, low) before expanding (wide vista).
- **Sightlines in combat maps:** no lane longer than the weapon's effective range without cover; cover every 10-20 studs; avoid spawn sightlines.
- **Spawn safety:** spawns face the action, protected from immediate attack; spawn protection time if PvP.
- **Hubs:** everything important visible within 1-2 camera turns from spawn; shop and play portals most prominent.
- **Verticality:** at least two heights in large areas; ramps/ladders clearly readable.
- **Negative space:** leave room to breathe; scatter in clusters of 3-5 with varied scale, not uniformly.

## 4. Collisions

- Invisible walls (`Transparency = 1`, `CanCollide = true`, `CanQuery = false`) at map edges and where props would snag; make them obvious through art (fences, cliffs), not surprise.
- Decoration: `CanCollide = false`, `CanTouch = false`, `CanQuery = false`.
- Walkable meshes: simple collision (`Box`/`Hull` or proxy parts), not `PreciseConvexDecomposition` everywhere.
- `CollisionGroup`s to stop pairs that never need to collide (players vs pets, debris vs debris).
- Kill planes: `workspace.FallenPartsDestroyHeight` and a respawn volume under floating islands/obbies.

## 5. Lighting and atmosphere

Current engine (Creator Hub, Unified Lighting): `Lighting.LightingStyle` (**Realistic** or **Soft**) plus `Lighting.PrioritizeLightingQuality` replace `Lighting.Technology`:

| Old Technology | New equivalent |
|---|---|
| Future | LightingStyle = Realistic, PrioritizeLightingQuality = on |
| ShadowMap | LightingStyle = Soft, PrioritizeLightingQuality = on |
| Voxel | LightingStyle = Soft, PrioritizeLightingQuality = off |

- **Realistic** for moody/realistic maps with many local lights and specular; **Soft** for the bright, flat, stylized/LEGO look. If a project still sets `Technology`, read what it maps to before changing it.
- Light range at "Future quality" can be shorter than old Future; test far lights in a live build.
- `Lighting.LightAttenuationMode` (Legacy/Realistic) changes point/spot falloff; compare both before switching an existing map.
- Baseline outdoor setup: `ClockTime` 13-15 (day) or 17-18 (golden hour), `Brightness` 2-3, `EnvironmentDiffuseScale`/`EnvironmentSpecularScale` 0.5-1 with a matching `Sky`, `ExposureCompensation` −0.5…+0.5. Those two environment scales are often 0 in places created from scripts or old templates: metal and smooth plastic then look flat until you raise them and lower `Ambient`/`OutdoorAmbient` to compensate.
- `Atmosphere`: `Density` 0.25-0.4 for depth haze, `Offset` 0-0.25, `Color`/`Decay` toward the sky colour, `Glare`/`Haze` low (0-2) unless stylized.
- Post-processing (all under Lighting; subtle is better):
  - `ColorCorrectionEffect`: Saturation +0.05…+0.25 for stylized, Contrast +0.05…+0.15, TintColor for mood.
  - `BloomEffect`: Intensity 0.3-1, Size 24-40, Threshold 1.5-2.5 (only bright things bloom; Neon needs room).
  - `SunRaysEffect`: Intensity 0.01-0.1, Spread 0.5-1.
  - `DepthOfFieldEffect` mainly for cutscenes/menus; `ColorGradingEffect` for tone mapping where supported.
- Local lights: few with `Shadows = true`; prefer `SurfaceLight`/`SpotLight` aimed where needed; fake bounce with low-brightness lights without shadows.
- Day/night: compute `ClockTime` on each client from `workspace:GetServerTimeNow()` (smooth, no replication).
- Indoors vs outdoors: different `Ambient` per area via client-side zone detection, or local lights for interiors.

## 6. Streaming and instance budget

- **Enable `Workspace.StreamingEnabled`** for anything bigger than a small arena. Set `StreamingMinRadius`/`StreamingTargetRadius` to what the camera needs (e.g. 64/512), `StreamOutBehavior = Opportunistic` to free memory.
- Group related parts into **Models** (a house, a car); don't put the whole map in one giant model (hurts streaming).
- `ModelStreamingMode`: **Atomic** (model arrives/leaves as one unit: vehicles, interactive machines), **Persistent** (arrives before `Workspace.PersistentLoaded`, never streams out: core lobby pieces, small essential models; use sparingly), **PersistentPerPlayer** (persistent only for players added with `AddPersistentPlayer`), **Nonatomic/Default**. Set it on the server only.
- Client scripts must `WaitForChild`/`StreamingEnabled`-safe access (things may not exist yet); use `player:RequestStreamAroundAsync(position)` before teleporting a player.
- `Model.LevelOfDetail = StreamingMesh` (SLIM/imposter) for big static models seen from far.
- Instance budget guide for mobile (rule of thumb, measure in your place): visible parts in the low thousands, unique meshes in the low hundreds, active shadowed lights in single digits, particle emitters active on screen < 30.
- Draw calls: many identical meshes/parts with the same material are cheap (instanced); unique MeshIds, unions and textures add calls. Reuse kits.

## 7. Terrain

- `Terrain:FillBlock/FillBall/FillCylinder/FillWedge` for shapes; `ReadVoxels/WriteVoxels` in 4-stud-aligned chunks (yield between chunks) for generation; seeds with `Random.new(seed)` and `math.noise` octaves for heightmaps.
- Keep terrain thick (thin terrain shows LOD gaps). Custom terrain materials via MaterialVariants (Expanded Terrain).
- Water: `Terrain.WaterColor`, `WaterWaveSize` small for stylized maps.

## 8. Floating islands (common request)

1. Island brief: purpose, size (radius 30-120 studs), connection type (bridge, jump pads, teleport).
2. Body: stepped layers tapering downward (grass top 1-2 layers, earth/rock body, a few hanging rocks), silhouette readable from neighbouring islands.
3. Top: one landmark, a path from arrival point to the goal, scatter in clusters, edge fences where falls are not intended.
4. Between islands: distance ≤ what the chosen connection allows; frame the next island from the current one.
5. Under: kill/respawn volume; atmosphere haze below for depth.
For the Expedición Prisma look, read `references/voxel-game-art/` and `assets/visual-references/00_Resumen_Islas.png`.

## 9. Checklist

- [ ] Brief written; critical path walkable; first goal reached in < 15 s.
- [ ] Greybox approved before decoration on large maps.
- [ ] Landmark per zone; goals readable from spawn; no dead ends without reward.
- [ ] Collisions: decoration non-collidable, map edges sealed, kill/respawn volumes.
- [ ] LightingStyle chosen deliberately; atmosphere and post subtle; few shadowed lights.
- [ ] StreamingEnabled on, models grouped, `ModelStreamingMode` set where it matters, client code streaming-safe.
- [ ] Everything static anchored; repeated props are clones; Scene Analysis/triangle counts in budget.
- [ ] Tested on a phone profile (Device Simulator) and lowest graphics quality.

## Sources

Creator Hub: Unified Lighting (`LightingStyle` enum, DevForum announcement mapping), instance streaming and `ModelStreamingMode` pages (checked 2026-12). World-building API notes cross-checked with EL4CTEO/roblox-skills `roblox-world-building` and `roblox-performance` (MIT). Level-design principles: craft knowledge.
