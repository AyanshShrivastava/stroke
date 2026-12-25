---
name: blender-creature
description: Turn reference images of a character, creature, pet or prop into a clean, Roblox-ready 3D model in Blender. Uses a free LOCAL image-to-3D model (Hunyuan3D-2) for the base shape, then cleans, orients, scales and decimates it in the live Blender through the Blender MCP connector, and exports an FBX for Roblox Studio. Use when the user says "use the blender-creature skill", or asks to make a 3D model / Roblox model from reference images or a reference sheet.
---

# Blender Creature: reference images → Roblox-ready model

Hand-placing primitives with bpy makes lumpy "AI blob" models. This skill does it differently:

1. A **local image-to-3D model** (Hunyuan3D-2 mini-turbo, free, runs on your GPU) makes the real sculpted shape from your best reference view.
2. **Claude in Blender** cleans that shape up for games: orientation, scale in studs, floor contact, normals, triangle budget, smooth shading.
3. The model is **exported as an FBX** that imports straight into Roblox Studio.

## Requirements (tell the user if any are missing)

- **Blender 4.2+** with the Blender MCP connector enabled in Claude (Settings → Connectors → Blender).
- **Hunyuan3D-2 WinPortable** (YanWenKun build) with the `tencent/Hunyuan3D-2mini` weights downloaded.
  - Default path is `E:\AI\Hunyuan3D2_WinPortable`. Override it with the `HY3D_ROOT` environment variable.
  - The first run also downloads the VAE (~200 MB).
- **An NVIDIA GPU with 8 GB+ VRAM.** On 12 GB, one generation takes about 2 minutes.
- Hunyuan3D is under the Tencent Hunyuan Community licence. Remind users to check it before commercial use.

## Workflow

### 1. Pick the input image

- From the user's reference images or sheet, choose the **single clearest full-body view**. Front-3/4 is best; a clean front or side view is next best.
- Crop it to the subject with a little margin, at least 512 px on the long side. The background doesn't matter, because the script removes it.
- Don't feed a whole multi-view sheet to the model. Crop one view out of it.
- Keep the rest of the sheet for checking your result (step 4) and for the colour palette (step 6).

### 2. Generate the shape (about 2 min)

```
"%HY3D_ROOT%\python_standalone\python.exe" -s scripts/hy3d_shape.py <input.png> <out>/<Name>_raw.glb --seed 1234
```

- Run it in the background and stream the `[1/4]..[4/4]` progress lines to the user.
- If the result is broken, run again with seeds 7 and 42 and keep the best. Signs of a broken result: missing limbs, fused horns, or a blob where the face should be.
- Useful options: `--octree 380` (default; 256 is faster, 512 is sharper), `--steps 30`, `--faces 40000`.

### 3. Clean it up in the live Blender

Execute `scripts/blender_cleanup.py` inside Blender (the MCP execute tool), with these globals set first:

```python
GLB = r"<out>/<Name>_raw.glb"; NAME = "<Name>"; HEIGHT = 6.0; TRIS = 15000; FLIP = False
exec(open(r"<skill>/scripts/blender_cleanup.py", encoding="utf-8").read())
```

The script does all of this:
- Puts the model in its own `COL_<Name>` collection.
- Turns the long axis to Y with the head toward −Y.
- Sits it on the floor, scales it to `HEIGHT` studs (1 Blender unit = 1 stud) and recalculates normals.
- Decimates it to `TRIS` (Roblox's limit is 20,000 tris per mesh; 10–15k keeps detail) and smooth shades it.

### 4. Check it against the reference

- Frame the model in the viewport (front, side and 3/4), take viewport screenshots, and compare them with the sheet.
- If it faces backwards, rerun with `FLIP = True`.
- If proportions are off (e.g. horns too short), go back to step 2 with another seed or a cleaner crop. Don't hand-sculpt over it.

### 5. Export for Roblox

```python
NAME = "<Name>"; OUT = r"<out>/export"
exec(open(r"<skill>/scripts/export_roblox_fbx.py", encoding="utf-8").read())
```

### 6. In Roblox Studio

- Import with File → Import 3D, or the MCP import tool.
- Optionally split the MeshPart into parts (shell, skin, horns, eyes…).
- Colour each part with the palette taken from the reference sheet.
- Hand the user that palette as hex codes.
- **Studs (optional):** upload `assets/studs_overlay.png`, then run `scripts/roblox_studs.luau` with the model selected. It adds a transparent stud texture to every face, so each part's colour shows through. Hunyuan meshes have no UVs, so use Textures, not a MaterialVariant.

## Rules

- Be honest about what the image-to-3D step made versus what you did in Blender. Never present a downloaded or pre-made model as generated.
- Keep the user's existing Blender scene untouched: work in `COL_<Name>`.
- One mesh per model, front = −Y, origin at the floor centre, ≤ 20k tris.
