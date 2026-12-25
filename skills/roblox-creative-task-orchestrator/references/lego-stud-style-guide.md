# LEGO / stud style guide

The "studded plastic" look: bright plastic blocks with visible studs, chunky silhouettes, lots of small detail. Two ways to make it: **parts in Studio** (classic, cheapest, what stud simulators use) or **meshes from Blender** (when you need shapes parts can't make, or a whole kit as a few meshes). For the user's own packs read `library/skills/stud-asset-pack/SKILL.md` first (exact palette and generators); for the modern revival look read `library/archive-guides/roclicks-skills-main/` studify guide.

## 1. Non-negotiables (parts in Studio)

- `Material = Plastic` on every part. Never SmoothPlastic or textured PBR materials (Brick, Concrete, WoodPlanks, Glass). Colour does the work.
- **Studs on every face**, walls included, applied consistently by role:
  - Preferred: Plastic-based `MaterialVariant`s in `MaterialService` (check which exist before building; never assume). Common roster in stud places: a universal stud field for big fills/ground, a clean "no grid" field for floors/roofs, an X/weld pattern for structure (posts, rails, crates), classic round studs for walls and accents.
  - Fallback: `SurfaceType.Studs` on top faces and `Inlet` underneath (classic), or studs on all six faces; tell the user they can add MaterialVariants for a stronger render.
- **Neon is an accent, never a body:** thin glow strips, lava, portals, machine cores, crystals. Neon parts skip the stud pattern.
- **Exceptions:** parts under ~0.5 stud in every visible dimension skip studs (noise); rocks get studs only on the top face.
- **Tiling overlays:** checker ground is a `Texture` instance over a studded part, not coloured plates.

## 2. Grid, scale and proportion

- Massing in whole studs; detail on a **0.1-stud grid** (0.2-0.5 plates, sills, trim). Rotations in 15° steps, used with intent.
- Character ruler: ~5 studs tall, 3-4 wide. Doors ≥ 7-8 × 4-5 (with frame); storeys 10-12; counters 2.5-3; seats ~1.5; railings 3-4; hand props 1-3.
- Classic LEGO brick proportions, if you model real bricks: plate height = 1/3 brick height; brick 1×1 is 1 unit wide × 1.2 tall; stud diameter ≈ 0.6 of the pitch, stud height ≈ 0.18 of the pitch. In Roblox stud space a 1×1 brick is **1 × 1.2 × 1 studs**, a plate **1 × 0.4 × 1**, a stud cylinder **0.6 Ø × 0.2 tall**, studs centred on each 1-stud cell. `scripts/blender/stud_brick.py` builds these at those numbers.

## 3. Shape language: chunky, not blocky

Three scales on every build:
1. **Massing** (whole studs): the body, tower shaft, ground slab.
2. **Mid detail** (0.5-1): frames proud of the wall by 0.1-0.3, corner posts, trim bands at floor lines, sills, fence posts.
3. **Fine detail** (0.1-0.4): shingle lips, petals, handles, bolts.

- Break the box: L-shaped footprints, stepped wings, a pier or window every 8-12 studs on long walls. A flat single-colour rectangle needs a detail pass.
- Roofs: stepped slabs or overlapping shingle rows; wedges only as accents.
- Stay rectilinear: balls only for tiny accents; trunks and pillars as square posts; cylinders sparingly.
- Use Part, WedgePart, CornerWedgePart, TrussPart. Unions only for shapes steps can't make (arches, round cut-outs), never "for performance" (a Part is already the cheapest thing Roblox renders).

## 4. Fit: no gaps, no z-fighting, no clipping

- Faces meet exactly: place by min corner + size (`y = baseY + height/2`).
- **Close seams by overlap, never by inset.** An inset hairline reads as a daylight crack at player height.
- Kill z-fighting on **every axis**: when two coplanar faces overlap, offset one by 0.01-0.02 (or make it 0.02 bigger) at placement time.
- Openings are sealed: frames on all four sides overlap 0.1 into the wall; door leaves are framed panels (stiles, rails), not bare slabs.
- One transparent layer per opening, edges buried in frames.
- Run an overlap check (shrunk `GetPartBoundsInBox` probes) on new builds; the user's pack rules require zero clipping.

## 5. Colour

- High-key, saturated, 5-8 colours per zone including one accent; apply uniformly per role.
- Earth reads warm (salmon/terracotta/coral) in the revival style; classic Roblox style uses red (196,40,28), yellow (245,205,48), white (242,243,243) and warm woods.
- One leaf colour per tree, vary between neighbouring trees. Themes recolour the same vocabulary (summer, winter, sakura, halloween), they don't relayout.
- Windows: plain Plastic panes, light blue, opaque or Transparency 0.2-0.4 inside a protruding frame. Never Glass material.

## 6. Stud style from Blender (meshes)

When a kit must be meshes (thousands of repeated pieces, custom silhouettes, a hero creature in brick style):
- Model at 1 unit = 1 stud (`blender-3d-pipeline.md` §0). Studs as 8-12-sided cylinders (they are tiny on screen; 8 sides is plenty), merged into the brick, flat shaded.
- Palette atlas UVs (one swatch per colour) so a whole kit is one texture; or export per-colour meshes and colour them with `MeshPart.Color` + `Material = Plastic`.
- Triangles add up fast: 1 stud ≈ 16-24 tris with a cap. A 4×8 plate is ~700 tris with studs; skip studs on faces the player never sees (undersides, buried faces).
- Bevel 0.02-0.04 on brick edges for the "toy" highlight.
- Pivot at the bottom centre; sizes in whole studs so pieces snap on Studio's 1-stud grid.
- In Studio: `CollisionFidelity = Box` for bricks (their collision is a box anyway), `RenderFidelity = Automatic`.

## 6b. Stud models as code (meshlab + Lune)

A third route, bundled in `library/collections/roclicks-meshlab/` (RoClicks, MIT; read its `BRIEF.md` first): each prop is a Luau function that adds triangles to an `EditableMesh`. The same file runs under **Lune** (a stand-in EditableMesh writes an `.obj`) and inside Studio.

1. Model: `return function(em, lib, Shapes, part) … end` using `S:bevelBox`, `S:box`, `S:lathe`, `S:loft`, `S:tube`; units are studs, front faces −Z, ground Y = 0; a separately moving piece is its own `part("Name")`. Ambient occlusion is baked into vertex colours between `Shapes.beginBake` and `Shapes.finishBake`.
2. Studs are a **tiling normal map** (one UV unit = one stud cell, cell 0.6 studs in that kit), not geometry: far cheaper than modelled studs.
3. Build and look: `lune run meshlab/run <Name>` → `blender -b -P meshlab/render.py -- out/<Name>.obj out/<Name>.png hero 1.4`. Check hero, front, side and rear renders for floating pieces, reversed faces, holes and proportions against a 5-stud character; batch renders on a labelled contact sheet.
4. Into Roblox: run live on EditableMesh (`StudioBuild.luau`, needs "Allow Mesh & Image APIs"), bake to data modules (`tools/bake_meshdata`), or export OBJ parts + `tools/pack_glb.py` and import with Scale Unit = Stud (merge meshes off; parts arrive rotated 180° on Y).
5. Limits and gotchas: 20,000 triangles / 60,000 vertices per EditableMesh (small props 200-3k, vehicles < 15k); in Lune 0.10.5 `CFrame.lookAt` is wrong for directions with a Z component (use the kit's `Props.lookAt`); lathed shapes shear the stud grid unless each rib gets its own UV island.

Review the kit's scripts before running them (they are local only: no network calls).

## 7. Blockout checkpoint for maps

For a whole map: block every zone with plain named parts (`BLOCKOUT_Shop`, `BLOCKOUT_Spawn`), screenshot, and let the user approve or move blocks before decorating (`maps-level-design.md`).

## 8. Checklist

- [ ] Plastic + studs on every part (variants or surfaces), consistent by role; neon only as accent.
- [ ] Scale against a 5-stud character; doors, stairs and counters usable.
- [ ] Three detail scales present; no plain slab walls.
- [ ] Zero gaps, zero z-fighting, zero clipping (overlap check returns 0).
- [ ] 5-8 colour palette per zone, one accent.
- [ ] Decoration `CanCollide/CanQuery/CanTouch = false`, everything anchored, tiny parts `CastShadow = false`.
- [ ] Part count reasonable for the target device (see `qa-optimization-checklist.md`); repeated props are clones of one template.

## Sources

Style doctrine summarised in our own words from zriptic/roclicks-skills `studify` (MIT) and the user's `stud-asset-pack` skill; brick proportions from standard LEGO geometry ratios. meshlab route: zriptic/roclicks-skills `meshlab/` and roclicks.gg "stud models with Lune" (MIT), bundled unchanged.
