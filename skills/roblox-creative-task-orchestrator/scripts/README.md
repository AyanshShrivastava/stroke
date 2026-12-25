# Scripts

Small, reviewed tools the orchestrator runs through Blender MCP, Studio MCP or the command line. None of them download anything or call the network.

| Script | Runs in | What it does | Writes? |
|---|---|---|---|
| `blender/roblox_export_check.py` | Blender 4.x/5.x (headless, MCP or console) | Audits meshes for Roblox import problems (unapplied scale/rotation, inverted normals, n-gons, loose verts, open edges, UVs, > 20k tris, > 2048 studs, origin, material count). `--fix` applies transforms, merges doubles, recalculates normals and moves the origin to the base. `--export` writes FBX with the Roblox preset (FBX Unit Scale, triangulated, no leaf bones, embedded textures). JSON report. | Only with `--fix` / `--export`, only the objects passed |
| `blender/visual_check.py` | Blender | One contact-sheet PNG of the target from front, back, left, right, top and three-quarter, one row per shading (solid, wireframe edges, X-ray, rendered with `--studio-light`), optional 2×5×1 character proxy and animation strip (`--frames N`); JSON sidecar lists the tiles. Restores the scene afterwards. | Writes the PNG and JSON only |
| `blender/stud_brick.py` | Blender | Generates LEGO-style bricks/plates/tiles at 1 unit = 1 stud (brick 1.2 tall, plate 0.4, stud 0.6 Ø × 0.2), origin at base, flat shading, one material, one UV map; optional FBX export. | Creates new objects |
| `luau/qa_audit.luau` | Studio (MCP `execute_luau` or Command Bar) | Read-only scene report: streaming/lighting settings, part and mesh counts, loose unanchored parts, expensive fidelity, emitter/beam/trail budgets, Highlights vs the 255 limit (and disabled ones), emitters above the mobile rate cap or using local `vfxpreview` textures, models with many lights, shadow lights, Sounds without SoundGroup or with Volume > 1, listener location, Offset-only UI, centred lists in ScrollingFrames, screen orientation, legacy `wait/spawn/delay`. | Nothing |
| `luau/vfx_play.luau` | Client ModuleScript | Plays VFX templates on one clock using `EmitCount` / `EmitDelay` / `EmitDuration` / `EffectDuration` attributes; beams, trails and lights included; auto clean-up. | Clones templates at runtime |
| `luau/sfx_play.luau` | Client ModuleScript | Sound registry with SoundGroup buses, variants (never the same twice), random PlaybackSpeed, voice caps, 3D roll-off, streak pitch steps. | Creates Sounds/SoundGroups at runtime |

## Command line

```powershell
blender -b scene.blend --python scripts/blender/roblox_export_check.py -- --report report.json
blender -b scene.blend --python scripts/blender/roblox_export_check.py -- --fix --origin base --export out/Asset.fbx
blender -b scene.blend --python scripts/blender/visual_check.py -- --shading solid,wireframe,rendered --studio-light --proxy --out check.png
blender -b --python scripts/blender/stud_brick.py -- --w 2 --d 4 --plates 3 --color C4281C --out out/Brick_2x4.fbx
```

From Blender MCP, load a script as a module and call its functions:

```python
import runpy
m = runpy.run_path(r"<skill>/scripts/blender/roblox_export_check.py", run_name="rce")
print(m["audit"](m["pick_objects"](None)))
```

In Studio, paste `qa_audit.luau` into `execute_luau`; copy `vfx_play.luau` / `sfx_play.luau` into ModuleScripts under `ReplicatedStorage`.

## Tested

- Blender 5.3.1 headless: `stud_brick.py` generated and exported a 2×4 brick (2 × 4 × 1.4 studs with studs, ~268 tris). `roblox_export_check.py` flagged a scaled, rotated cube with inverted normals and an off-centre origin, fixed all four issues, exported, and the re-imported FBX kept its size with scale 1.
- Blender 5.3.1 headless: `visual_check.py` rendered a 6-angle × 4-shading sheet of a stud brick with a floating cube and the character proxy, plus a 6-frame animation strip; the floating piece was visible in every tile and the scene was restored (no leftover objects, engine and camera unchanged).
- Luau scripts: parse and lint clean with selene 0.32 (`std = "roblox"`) and formatted with StyLua 2.6. Not yet run inside a live Studio session.
