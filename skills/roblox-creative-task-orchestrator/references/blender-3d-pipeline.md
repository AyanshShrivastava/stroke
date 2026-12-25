# Blender → Roblox 3D pipeline

From concept to a clean `MeshPart` in Studio, with Blender MCP and Roblox Studio MCP. Applies to props, environment pieces, creatures and weapons. For avatar bodies, layered clothing and R15 rigs also read `library/collections/el4cteo-blender-skills/skills/blender-export-pipelines/references/roblox.md`.

## 0. Units: the one rule that prevents most bugs

- **Work at 1 Blender unit = 1 stud.** Scene: Unit System **None** (or Metric with Unit Scale 1.0, treating "1 m" as 1 stud), Rotation **Degrees**.
- Export FBX with **Apply Scalings = FBX Unit Scale** (all other scales 1.0); import in Studio with **File Geometry → Scale Unit = Stud** and **World Up = Top**. With these settings the importer keeps Blender's numbers as studs. Always measure after import.
- Real-world references: 1 stud ≈ 0.28 m; a default character is ~5 studs tall (R15 ~5-6), a door 7-8 studs, a storey 10-12 studs. If you model at real-world metres, scale by **1 / 0.28 ≈ 3.57** before export, not in Studio.
- Classic FBX trap: Blender writes a ×100 child under a ×0.01 root; if the root scale is lost the mesh arrives 100× too big. Fixes: Apply Scalings = FBX Unit Scale (above), or Transform Scale 0.01 for a scene at Unit Scale 1, or export glTF (`.glb`), which needs no scale tricks, or OBJ (1 unit = 1 stud, no rig/animation).
- Size limits *(DevForum staff)*: a mesh over **20,000 triangles** is auto-simplified on import; split big geometry into chunks below that. Max extent ~2048 studs per mesh.

## 1. Blockout before detail

1. Gather references (front/side/top, palette). Decide the style (`lego-stud-style-guide.md`, low-poly, stylized).
2. Block with primitives at final size next to a **5-stud character proxy** (a 2×5×1 box) and, for environment kits, on a grid (2, 4 or 8-stud modules so pieces snap in Studio).
3. Check silhouette from the gameplay camera distance; only then add detail.

## 2. Modeling rules for game meshes

- **Topology:** quads while modeling, triangulate at export. No n-gons on curved surfaces (tangent errors), no zero-area faces, no loose verts, no internal faces.
- **Watertight where it matters** (collision, decals, outlines). Doubles merged (`Merge by Distance` ~0.0001).
- **Normals:** recalculate outside (`Shift+N`), check Face Orientation overlay (blue = out, red = inverted). Inverted normals render as holes in Roblox (back-face culling).
- **Shading:** flat for low-poly/LEGO; Smooth + **Auto Smooth / Smooth by Angle ~30°** and edges marked sharp for stylized hard surface; weighted normals for bevelled props.
- **Bevels catch light:** a 1-2 segment bevel on visible hard edges reads better than a sharp 90° in Roblox lighting. Keep it cheap.
- **Budgets (triangles):** small prop 50-500; medium prop 500-2,000; hero prop/weapon 2,000-5,000; creature/character 3,000-10,000; environment chunk ≤ 20,000 (hard cap per mesh). Repeated props are instanced in Roblox (same `MeshId` = cheap); unique meshes are not.
- **Modular kits:** pivots on grid corners, consistent wall thickness (0.5-1 stud), pieces sized in multiples of the module.

## 3. Pivot / origin

- Props and buildings: origin at **bottom centre** (pivoting it to a floor point makes it sit exactly on the floor; easy `PivotTo`).
- Doors/levers: origin on the hinge axis. Weapons/tools: origin at the grip (matches the Tool `Handle`/`Grip`).
- Characters: origin at world origin between the feet, facing **−Y in Blender** (becomes forward in Roblox with the presets).
- Apply rotation and scale (`Ctrl+A` → All Transforms) before export; the object's scale must read 1,1,1. Then set the origin.
- Multiple objects in one FBX keep their relative placement; Studio imports them as a Model with MeshParts.

## 4. UVs and colour

- **Palette atlas (best for low-poly / LEGO / stylized):** a 64×64 to 256×256 PNG of flat colour swatches; unwrap each face island and scale it into its swatch (UVs can be tiny and overlapping). One material, one texture for a whole kit → fewer draw calls, easy recolours.
- **Vertex colours** don't survive to MeshParts reliably; bake them to the palette or a texture.
- **Unique textures** for hero assets: one UV set, all inside 0-1, texel density consistent across the kit (e.g. 5×5-stud object → 256², 10×10 → 512², 20×20 → 1024²; PBR maps ≤ 1024² in practice, max 4096²).
- **PBR (`SurfaceAppearance`)**: ColorMap (+alpha), NormalMap (**OpenGL**, tangent space), MetalnessMap, RoughnessMap, optional EmissiveMask; no packed ORM. Bake procedurals first (procedural nodes don't export).
- Or skip textures entirely: MeshPart `Color` + `Material` (Plastic/SmoothPlastic/Neon) for flat-colour styles; or `MaterialVariant` for tiling surfaces.

## 5. Collision and render settings in Studio

| Property | Choose | When |
|---|---|---|
| `CollisionFidelity` | `Box` | Small props, decoration, anything the player doesn't stand on precisely (cheapest) |
| | `Hull` | Convex-ish props (rocks, barrels) |
| | `Default` | Walkable pieces with concavities |
| | `PreciseConvexDecomposition` | Complex concave geometry that must collide exactly (expensive; few) |
| | Separate invisible collision parts | Big environment chunks: simple anchored Parts as collision, mesh `CanCollide = false` |
| `RenderFidelity` | `Automatic` (default; distance LOD) / `Performance` (lowest detail always) / `Precise` (no LOD; hero assets only) | Don't ship your own LOD meshes for MeshParts |
| `CanCollide/CanTouch/CanQuery` | false on pure decoration | Saves physics and raycast cost |
| `CastShadow` | false on tiny details | Shadow cost |
| `Anchored` | true for everything static | |
| `DoubleSided` | only for thin cards (leaves, cloth) | Doubles raster cost |

## 6. Export presets

| Asset | Format | Settings |
|---|---|---|
| Static mesh/kit | FBX | Selected only, Mesh, Apply Scalings = FBX Unit Scale, Apply Modifiers, Triangulate, Smoothing = Face (or Normals only), Path Mode Copy + Embed Textures if textured, Forward −Z / Up Y (defaults are fine with the importer's World Up = Top) |
| Static mesh, no fuss | glTF/GLB | +Y up, Apply Modifiers, textures embedded |
| Rigged/animated | FBX | Armature + Mesh, **Add Leaf Bones off**, bone scale 1, root at origin, ≤ 4 weights/vertex, no weights on Root, one animation per file, Bake Animation only for clips |

`scripts/blender/roblox_export_check.py` automates the pre-export checks and the FBX export (see `scripts/README.md`).

## 7. Import and layout in Studio

1. **Import 3D** (or Studio MCP `insert_asset` / Open Cloud upload for batches). In the preview: Scale Unit = Stud, World Up = Top, check the reported size and triangle count, fix warnings before importing.
2. Measure: `model:GetExtentsSize()` must match the Blender dimensions (±1%).
3. Set the properties from §5 (`qa_audit.luau` lists MeshParts with expensive collision or missing anchoring).
4. Textures: `SurfaceAppearance` under the MeshPart, or `TextureID` for a simple colour map.
5. Group as a Model, set `PrimaryPart`/`WorldPivot` at the base, name parts meaningfully, tag repeated props (`CollectionService`), put templates in `ReplicatedStorage`/`ServerStorage` and place clones.
6. Package reusable kits (Packages) so edits propagate.

## 8. Troubleshooting

| Symptom | Cause → fix |
|---|---|
| 100× too big / tiny | Unit/scale mismatch → Apply Scalings = FBX Unit Scale, Scale Unit = Stud, scale applied in Blender |
| Lying on its side | Up axis → World Up = Top in importer, or apply rotation in Blender |
| Holes / see-through faces | Inverted normals → recalc outside; check Face Orientation |
| Black or faceted shading | Bad custom normals / n-gons → clear custom split normals, triangulate, smooth by angle |
| Texture missing | Not embedded / wrong path → Path Mode Copy + Embed, or upload separately |
| Texture stretched | Overlapping/zero-area UVs or UVs outside 0-1 |
| Mesh simplified / missing detail | > 20k triangles → split or decimate |
| Player snags on mesh | Collision too precise or too loose → Box/Hull or separate collision parts |
| Pivot far from the model | Origin not set before export → set origin, re-export, or edit `WorldPivot` |
| Rig explodes / 100× bones | Leaf bones / unapplied armature scale → Add Leaf Bones off, apply scale on armature |

## 9. Blender MCP + Studio MCP loop

1. Blender MCP: `get_objects_summary` → build/modify with small `execute_blender_code` steps → `render_viewport_to_path` to check the silhouette → run `roblox_export_check.py` (report first, export second).
2. Studio MCP: import (or `insert_asset` once uploaded) → `inspect_instance` to read size/tris/fidelity → `execute_luau` with `qa_audit.luau` → `screen_capture` from the player camera.
3. Fix in Blender, re-export with the same file name, re-import (replace), re-check. Never fix scale in Studio by resizing a MeshPart you will re-import later.

## 10. Studio-like preview renders

A model judged under Blender's default look (filmic curve, HDRI, soft light) reads differently in Roblox. For previews that match a default Studio place (Future-style lighting, early afternoon): one warm **sun** high up with crisp shadows (energy ~3.2, colour ≈ RGB 255/246/232, angular size ~2.5°); a flat grey-blue **ambient fill** from the world, not an HDRI; a blue gradient **sky visible to the camera only** (horizon ≈ 196/222/245, zenith ≈ 86/156/230) that doesn't light the model; colour management **Standard, look None** (no filmic curve) so saturated colours stay saturated. `scripts/blender/visual_check.py --studio-light` applies this; `library/collections/roclicks-meshlab/render.py` is a complete reference renderer.

## Sources

Creator Hub "Export requirements" and Blender pages; DevForum staff posts on the importer limits (checked 2026-12). Presets cross-checked with EL4CTEO/blender-skills `blender-export-pipelines` (MIT, bundled in library/collections). Budgets and modeling rules: craft knowledge, consistent with RobLe3/cc-blender-skill and arjun988/blender-skills. Preview lighting values from roclicks `meshlab/render.py` (MIT). Multi-angle inspection idea (front/back/left/right/top/three-quarter; solid, wireframe, X-ray; animation strips) from the `look` tool of ahujasid/mcp-for-blender; no code taken (GPL-3.0 since v2.4.0).
