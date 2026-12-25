"""Generate LEGO/stud-style bricks and plates as low-poly meshes (1 Blender unit = 1 stud).

Proportions in stud space: 1x1 brick = 1 x 1.2 x 1 (plate = 0.4 tall), stud = 0.6 diameter x 0.2 tall,
one stud centred on each 1-stud cell. Origin at the bottom centre, flat shading, one material.

Command line:
    blender -b --python stud_brick.py -- --w 2 --d 4 --plates 3 --color C4281C --out out/Brick_2x4.fbx
    (needs roblox_export_check.py next to it only when --out is used)
Options:
    --w N --d N        footprint in studs (default 2 x 4)
    --plates N         height in plates: 1 = plate, 3 = brick (default 3)
    --sides N          stud cylinder sides (default 8; 8-12 is plenty at game scale)
    --no-studs         flat tile
    --bevel F          edge bevel width in studs (default 0.03; 0 = none)
    --color HEX        base colour (default C4281C, classic Roblox red)
    --name NAME        object name (default Brick_<w>x<d>[_plate])
    --out PATH         also export FBX with the Roblox preset
From Blender MCP:
    import runpy; m = runpy.run_path(r"<path>/stud_brick.py", run_name="sb"); obj = m["make_brick"](2, 4, 3)
"""
import math
import os
import sys

import bmesh
import bpy

PLATE_H = 0.4
STUD_D = 0.6
STUD_H = 0.2


def _material(hex_color):
    name = f"M_Stud_{hex_color.upper()}"
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    r, g, b = (int(hex_color[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    # sRGB -> linear for the viewport/base colour
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in (r, g, b)]
    mat.diffuse_color = (*lin, 1.0)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*lin, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.35
    return mat


def make_brick(w=2, d=4, plates=3, studs=True, sides=8, bevel=0.03, color="C4281C", name=None):
    h = plates * PLATE_H
    name = name or (f"Brick_{w}x{d}" if plates >= 3 else f"Plate_{w}x{d}")
    bm = bmesh.new()
    # body: box from (-w/2, -d/2, 0) to (w/2, d/2, h)
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= w
        v.co.y *= d
        v.co.z = (v.co.z + 0.5) * h
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES", profile=0.5)
    if studs:
        for i in range(w):
            for j in range(d):
                cx = -w / 2 + 0.5 + i
                cy = -d / 2 + 0.5 + j
                res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=sides,
                                            radius1=STUD_D / 2, radius2=STUD_D / 2, depth=STUD_H)
                for v in res["verts"]:
                    v.co.x += cx
                    v.co.y += cy
                    v.co.z += h + STUD_H / 2 - 0.001  # sink 0.001 to avoid a coplanar seam
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = False
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    me.materials.append(_material(color))
    # simple planar UV so the mesh has the single UV map Roblox expects
    me.uv_layers.new(name="UVMap")
    for loop in me.loops:
        co = me.vertices[loop.vertex_index].co
        me.uv_layers[0].data[loop.index].uv = (co.x / w + 0.5, co.y / d + 0.5)
    return obj


def _parse(argv):
    a = {"w": 2, "d": 4, "plates": 3, "sides": 8, "studs": True, "bevel": 0.03, "color": "C4281C", "name": None, "out": None}
    i = 0
    while i < len(argv):
        k = argv[i]
        if k in ("--w", "--d", "--plates", "--sides"):
            a[k[2:]] = int(argv[i + 1]); i += 1
        elif k == "--bevel":
            a["bevel"] = float(argv[i + 1]); i += 1
        elif k in ("--color", "--name", "--out"):
            a[k[2:]] = argv[i + 1].lstrip("#") if k == "--color" else argv[i + 1]; i += 1
        elif k == "--no-studs":
            a["studs"] = False
        i += 1
    return a


def main(argv):
    a = _parse(argv)
    obj = make_brick(a["w"], a["d"], a["plates"], a["studs"], a["sides"], a["bevel"], a["color"], a["name"])
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"[stud_brick] {obj.name}: {tuple(round(x, 3) for x in obj.dimensions)} studs, ~{tris} tris")
    if a["out"]:
        import runpy
        here = os.path.dirname(os.path.abspath(__file__))
        rce = runpy.run_path(os.path.join(here, "roblox_export_check.py"), run_name="rce")
        os.makedirs(os.path.dirname(os.path.abspath(a["out"])) or ".", exist_ok=True)
        rce["export_fbx"]([obj], os.path.abspath(a["out"]))
        print(f"[stud_brick] exported {a['out']}")
    return obj


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
