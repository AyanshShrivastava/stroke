"""Multi-angle visual check for Blender models before exporting to Roblox.

Renders the target objects from several fixed angles (and optionally an animation strip) into ONE
contact-sheet PNG, so an agent or a person can catch floating or sunk pieces, holes, inverted faces,
wrong facing and bad proportions in a single look. A JSON sidecar lists what each tile shows.

Command line:
    blender -b scene.blend --python visual_check.py -- --out check.png
    blender -b scene.blend --python visual_check.py -- --objects Crate,Lid --shading solid,wireframe --out check.png
    blender -b scene.blend --python visual_check.py -- --frames 8 --view three_quarter --out walk_strip.png
Options:
    --objects A,B       objects to frame (default: selected, else all visible meshes and armatures)
    --views LIST        any of front, back, left, right, top, bottom, three_quarter (default: front,back,left,right,top,three_quarter)
    --shading LIST      one row per mode: solid, wireframe, xray, rendered (default: solid,wireframe)
    --frames N          instead of the angle grid, render N frames spread over the scene range from --view
    --view NAME         view used for --frames (default three_quarter)
    --size PX           tile size in pixels (default 384)
    --studio-light      "rendered" mode lit like a default Roblox Studio place (warm sun, flat fill, Standard colour)
    --proxy             add a 2 x 5 x 1 grey character proxy next to the target for scale (removed afterwards)
    --out PATH          output PNG (default //visual_check.png); writes PATH.json next to it
From Blender MCP:
    import runpy; m = runpy.run_path(r"<path>/visual_check.py", run_name="vc")
    m["contact_sheet"](m["pick"](None), "C:/tmp/check.png", shading=["solid", "wireframe"])

View names are Blender's (front = seen from -Y, top = from +Z). The scene is left as it was: temporary
camera, lights, proxy and render settings are removed or restored at the end.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

VIEW_DIRS = {
    "front": Vector((0, -1, 0)),
    "back": Vector((0, 1, 0)),
    "left": Vector((-1, 0, 0)),
    "right": Vector((1, 0, 0)),
    "top": Vector((0, 0, 1)),
    "bottom": Vector((0, 0, -1)),
    "three_quarter": Vector((1, -1, 0.8)).normalized(),
}


def pick(names):
    scene_objs = bpy.context.scene.objects
    if names:
        return [scene_objs[n] for n in names if n in scene_objs]
    sel = [o for o in bpy.context.selected_objects if o.type in {"MESH", "ARMATURE", "CURVE"}]
    if sel:
        return sel
    return [o for o in scene_objs if o.type in {"MESH", "ARMATURE"} and o.visible_get()]


def _bounds(objs, with_min=False):
    deps = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in objs:
        ev = o.evaluated_get(deps)
        pts += [ev.matrix_world @ Vector(c) for c in ev.bound_box]
    if not pts:
        return (Vector((0, 0, 0)), 1.0, Vector((0, 0, 0))) if with_min else (Vector((0, 0, 0)), 1.0)
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    if with_min:
        return (mn + mx) / 2, max((mx - mn).length, 1e-3), mn
    return (mn + mx) / 2, max((mx - mn).length, 1e-3)


class _SceneState:
    """Remembers what we change so the user's scene is restored exactly."""

    def __init__(self, scene):
        self.scene = scene
        r = scene.render
        self.saved = {
            "engine": r.engine,
            "res": (r.resolution_x, r.resolution_y, r.resolution_percentage),
            "filepath": r.filepath,
            "film": r.film_transparent,
            "camera": scene.camera,
            "frame": scene.frame_current,
            "world": scene.world,
            "view": scene.view_settings.view_transform,
            "look": scene.view_settings.look,
            "light": scene.display.shading.light,
            "color": scene.display.shading.color_type,
            "xray": scene.display.shading.show_xray,
            "wire": getattr(r, "use_freestyle", False),
        }
        self.temp_objects = []
        self.temp_data = []
        self.wire_mods = []

    def restore(self):
        s, r, v = self.scene, self.scene.render, self.saved
        for mod_owner, mod in self.wire_mods:
            if mod.name in mod_owner.modifiers:
                mod_owner.modifiers.remove(mod)
        for o in self.temp_objects:
            if o.name in bpy.data.objects:
                bpy.data.objects.remove(o, do_unlink=True)
        for d in self.temp_data:
            try:
                d.user_clear()
                for coll in (bpy.data.cameras, bpy.data.lights, bpy.data.worlds, bpy.data.meshes, bpy.data.materials):
                    if d.name in coll and coll[d.name] == d:
                        coll.remove(d)
                        break
            except ReferenceError:
                pass
        r.engine = v["engine"]
        r.resolution_x, r.resolution_y, r.resolution_percentage = v["res"]
        r.filepath = v["filepath"]
        r.film_transparent = v["film"]
        s.camera = v["camera"]
        s.frame_set(v["frame"])
        s.world = v["world"]
        s.view_settings.view_transform = v["view"]
        s.view_settings.look = v["look"]
        s.display.shading.light = v["light"]
        s.display.shading.color_type = v["color"]
        s.display.shading.show_xray = v["xray"]


def _eevee_id():
    for e in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            bpy.context.scene.render.engine = e
            return e
        except TypeError:
            continue
    return "CYCLES"


def _studio_light(state):
    scene = state.scene
    sun_data = bpy.data.lights.new("_vc_sun", "SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.92, 0.80)  # ~ sRGB 255/246/232 in linear
    sun_data.angle = math.radians(2.5)
    sun = bpy.data.objects.new("_vc_sun", sun_data)
    sun.rotation_euler = (math.radians(40), 0, math.radians(35))
    scene.collection.objects.link(sun)
    state.temp_objects.append(sun)
    state.temp_data.append(sun_data)
    world = bpy.data.worlds.new("_vc_world")
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    bg.inputs[0].default_value = (0.22, 0.25, 0.30, 1.0)  # flat grey-blue ambient fill
    bg.inputs[1].default_value = 1.0
    scene.world = world
    state.temp_data.append(world)
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"


def _add_proxy(state, center, size, floor):
    me = bpy.data.meshes.new("_vc_proxy")
    w, d, h = 2.0, 1.0, 5.0
    vs = [(x, y, z) for x in (-w / 2, w / 2) for y in (-d / 2, d / 2) for z in (0, h)]
    fs = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me.from_pydata(vs, [], fs)
    ob = bpy.data.objects.new("_vc_proxy", me)
    # stand it on the target's lowest point, diagonally offset so no orthographic view hides it
    ob.location = (center.x + size * 0.45 + 1.5, center.y + size * 0.45 + 1.0, floor)
    state.scene.collection.objects.link(ob)
    state.temp_objects.append(ob)
    state.temp_data.append(me)
    return ob


def _camera(state, center, radius, direction):
    cam_data = bpy.data.cameras.new("_vc_cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = radius * 1.15
    cam_data.clip_start = 0.01
    cam_data.clip_end = radius * 20
    cam = bpy.data.objects.new("_vc_cam", cam_data)
    state.scene.collection.objects.link(cam)
    state.temp_objects.append(cam)
    state.temp_data.append(cam_data)
    loc = center + direction * radius * 3
    cam.location = loc
    up = Vector((0, 1, 0)) if abs(direction.z) > 0.99 else Vector((0, 0, 1))
    forward = (center - loc).normalized()
    right = forward.cross(up).normalized()
    true_up = right.cross(forward)
    from mathutils import Matrix

    rot = Matrix((right, true_up, -forward)).transposed()
    cam.rotation_euler = rot.to_euler()
    state.scene.camera = cam
    return cam


def _render_tile(state, path, shading, size, objs):
    scene = state.scene
    r = scene.render
    r.resolution_x = r.resolution_y = size
    r.resolution_percentage = 100
    r.film_transparent = False
    if shading == "rendered":
        _eevee_id()
    else:
        r.engine = "BLENDER_WORKBENCH"
        scene.display.shading.light = "STUDIO"
        scene.display.shading.color_type = "MATERIAL" if shading == "solid" else "OBJECT"
        scene.display.shading.show_xray = shading == "xray"
        if shading == "wireframe":
            # edges only (the modifier replaces faces with thin struts): shows topology density
            _, radius = _bounds(objs)
            for o in objs:
                if o.type == "MESH":
                    m = o.modifiers.new("_vc_wire", "WIREFRAME")
                    m.thickness = max(radius * 0.0035, 0.002)
                    m.use_replace = True
                    m.use_even_offset = False
                    state.wire_mods.append((o, m))
    r.filepath = path
    bpy.ops.render.render(write_still=True)
    for o, m in list(state.wire_mods):
        if m.name in o.modifiers:
            o.modifiers.remove(m)
    state.wire_mods.clear()
    img = bpy.data.images.load(path)
    px = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)
    bpy.data.images.remove(img)
    os.remove(path)
    return px


def _save_sheet(tiles, cols, size, out):
    rows = math.ceil(len(tiles) / cols)
    pad = 4
    W, H = cols * size + (cols + 1) * pad, rows * size + (rows + 1) * pad
    sheet = np.full((H, W, 4), 0.08, dtype=np.float32)
    sheet[..., 3] = 1.0
    for i, px in enumerate(tiles):
        r, c = divmod(i, cols)
        y0 = H - pad - (r + 1) * size - r * pad  # Blender pixel rows start at the bottom
        x0 = pad + c * (size + pad)
        sheet[y0:y0 + size, x0:x0 + size] = px
    img = bpy.data.images.new("_vc_sheet", W, H, alpha=True)
    img.pixels[:] = sheet.ravel()
    img.filepath_raw = out
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def contact_sheet(objs, out, views=None, shading=None, size=384, studio_light=False, proxy=False, frames=0, view="three_quarter"):
    views = views or ["front", "back", "left", "right", "top", "three_quarter"]
    shading = shading or ["solid", "wireframe"]
    scene = bpy.context.scene
    state = _SceneState(scene)
    tmp = os.path.join(os.path.dirname(os.path.abspath(out)) or ".", "_vc_tile.png")
    tiles, legend = [], []
    try:
        center, radius, low = _bounds(objs, with_min=True)
        framed = list(objs)
        if proxy:
            framed.append(_add_proxy(state, center, radius, low.z))
            center, radius = _bounds(framed)
        if studio_light and "rendered" in shading:
            _studio_light(state)
        if frames:
            f0, f1 = scene.frame_start, scene.frame_end
            picks = [round(f0 + (f1 - f0) * i / max(frames - 1, 1)) for i in range(frames)]
            _camera(state, center, radius, VIEW_DIRS[view])
            for mode in shading:
                for f in picks:
                    scene.frame_set(f)
                    tiles.append(_render_tile(state, tmp, mode, size, framed))
                    legend.append({"tile": len(legend), "frame": f, "view": view, "shading": mode})
            cols = len(picks)
        else:
            for mode in shading:
                for v in views:
                    for o in list(state.temp_objects):
                        if o.name.startswith("_vc_cam"):
                            bpy.data.objects.remove(o, do_unlink=True)
                            state.temp_objects.remove(o)
                    _camera(state, center, radius, VIEW_DIRS[v])
                    tiles.append(_render_tile(state, tmp, mode, size, framed))
                    legend.append({"tile": len(legend), "view": v, "shading": mode})
            cols = len(views)
        _save_sheet(tiles, cols, size, out)
    finally:
        state.restore()
    info = {
        "image": out,
        "columns": cols,
        "objects": [o.name for o in objs],
        "tiles": legend,
        "read_order": "left to right, top to bottom",
        "look_for": [
            "floating or sunk pieces", "holes or missing faces (inverted normals)", "wrong front/up",
            "proportions vs the 2x5x1 proxy (if --proxy)", "dense edges where detail is wasted (wireframe row)",
        ],
    }
    with open(out + ".json", "w", encoding="utf-8") as fh:
        json.dump(info, fh, indent=2)
    return info


def _parse(argv):
    a = {"objects": None, "views": None, "shading": None, "frames": 0, "view": "three_quarter", "size": 384,
         "studio_light": False, "proxy": False, "out": "//visual_check.png"}
    i = 0
    while i < len(argv):
        k = argv[i]
        if k in ("--objects", "--views", "--shading"):
            a[k[2:]] = [s for s in argv[i + 1].split(",") if s]; i += 1
        elif k in ("--frames", "--size"):
            a[k[2:]] = int(argv[i + 1]); i += 1
        elif k in ("--view", "--out"):
            a[k[2:]] = argv[i + 1]; i += 1
        elif k == "--studio-light":
            a["studio_light"] = True
        elif k == "--proxy":
            a["proxy"] = True
        i += 1
    for v in (a["views"] or []) + [a["view"]]:
        if v not in VIEW_DIRS:
            raise SystemExit(f"unknown view {v!r}; use {', '.join(VIEW_DIRS)}")
    return a


def main(argv):
    a = _parse(argv)
    objs = pick(a["objects"])
    if not objs:
        raise SystemExit("visual_check: no objects to frame")
    out = bpy.path.abspath(a["out"])
    info = contact_sheet(objs, out, a["views"], a["shading"], a["size"], a["studio_light"], a["proxy"], a["frames"], a["view"])
    print(json.dumps(info, indent=2))
    return info


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
