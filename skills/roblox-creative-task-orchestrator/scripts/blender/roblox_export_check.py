"""Roblox export check for Blender (4.x / 5.x).

Audits mesh objects for the problems that break Roblox imports, optionally fixes the safe ones,
and exports FBX with the settings Roblox's 3D importer expects (1 Blender unit = 1 stud when the
importer's Scale Unit is "Stud").

Command line (headless):
    blender -b scene.blend --python roblox_export_check.py -- --report report.json
    blender -b scene.blend --python roblox_export_check.py -- --fix --origin base --export out/Asset.fbx
Options:
    --objects A,B      only these objects (default: selected meshes, or all meshes if none selected)
    --report PATH      write the JSON report there (always printed too)
    --fix              apply transforms, merge doubles, recalc normals outside, set origin (see --origin)
    --origin MODE      base (bottom centre, default), center, keep
    --export PATH      export the objects to FBX after the audit (and fixes)
    --max-tris N       triangle budget per mesh (default 20000, Roblox's per-mesh import cap)

From Blender MCP / the Python console:
    import runpy; mod = runpy.run_path(r"<path>/roblox_export_check.py", run_name="rce")
    report = mod["audit"](mod["pick_objects"](None))
    mod["fix"](objs, origin="base"); mod["export_fbx"](objs, r"C:/out/Asset.fbx")

Reads and writes only the objects you pass. Nothing is deleted.
"""
import json
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROBLOX_MAX_TRIS = 20000
ROBLOX_MAX_EXTENT = 2048.0


def pick_objects(names):
    if names:
        objs = [bpy.data.objects[n] for n in names if n in bpy.data.objects]
    else:
        objs = [o for o in bpy.context.selected_objects if o.type == "MESH"]
        if not objs:
            objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    return [o for o in objs if o.type == "MESH"]


def _signed_volume(bm):
    vol = 0.0
    for f in bm.faces:
        verts = [v.co for v in f.verts]
        for i in range(1, len(verts) - 1):
            vol += verts[0].dot(verts[i].cross(verts[i + 1])) / 6.0
    return vol


def audit_object(obj, max_tris=ROBLOX_MAX_TRIS):
    deps = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(deps)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    tris = len(me.loop_triangles)
    ngons = sum(1 for p in me.polygons if len(p.vertices) > 4)
    zero_area = sum(1 for p in me.polygons if p.area < 1e-8)

    bm = bmesh.new()
    bm.from_mesh(me)
    non_manifold = sum(1 for e in bm.edges if len(e.link_faces) != 2)
    loose_verts = sum(1 for v in bm.verts if not v.link_edges)
    closed = non_manifold == 0 and len(bm.faces) > 0
    volume = _signed_volume(bm) if closed else None
    bm.free()

    uv_layers = len(me.uv_layers)
    uv_out = 0
    if uv_layers:
        for d in me.uv_layers[0].data:
            u, v = d.uv
            if u < -1e-4 or u > 1.0001 or v < -1e-4 or v > 1.0001:
                uv_out += 1
    ev.to_mesh_clear()

    corners = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    mn = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    mx = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    size = mx - mn
    origin = obj.matrix_world.translation
    base = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))

    issues = []
    if any(abs(s - 1.0) > 1e-4 for s in obj.scale):
        issues.append("scale not applied (Ctrl+A > Scale)")
    if any(abs(r) > 1e-4 for r in obj.rotation_euler):
        issues.append("rotation not applied (Ctrl+A > Rotation) unless intentional")
    if tris > max_tris:
        issues.append(f"{tris} triangles > budget {max_tris} (Roblox simplifies meshes over 20k)")
    if ngons:
        issues.append(f"{ngons} n-gons (triangulate on export; check shading)")
    if zero_area:
        issues.append(f"{zero_area} zero-area faces")
    if loose_verts:
        issues.append(f"{loose_verts} loose vertices")
    if non_manifold:
        issues.append(f"{non_manifold} non-manifold/open edges (fine for cards, bad for solids)")
    if volume is not None and volume < 0:
        issues.append("normals point inward (negative volume): recalc outside")
    if uv_layers == 0:
        issues.append("no UV map (needed for textures/SurfaceAppearance)")
    elif uv_layers > 1:
        issues.append(f"{uv_layers} UV maps (Roblox uses one)")
    if uv_out:
        issues.append(f"{uv_out} UV loops outside 0-1")
    if max(size) > ROBLOX_MAX_EXTENT:
        issues.append(f"extent {max(size):.1f} studs > {ROBLOX_MAX_EXTENT}")
    if (origin - base).length > max(0.05, 0.02 * max(size)):
        issues.append("origin is not at the bottom centre (fine for hinges/grips; use --origin base for props)")
    if len(obj.material_slots) > 1:
        issues.append(f"{len(obj.material_slots)} materials (each becomes a separate MeshPart surface; prefer 1 + atlas)")

    return {
        "name": obj.name,
        "triangles": tris,
        "size_studs": [round(size.x, 3), round(size.y, 3), round(size.z, 3)],
        "size_roblox_xyz": [round(size.x, 3), round(size.z, 3), round(size.y, 3)],
        "origin_offset_from_base": [round(c, 3) for c in (origin - base)],
        "materials": len(obj.material_slots),
        "uv_maps": uv_layers,
        "closed": closed,
        "issues": issues,
    }


def audit(objs, max_tris=ROBLOX_MAX_TRIS):
    scene = bpy.context.scene
    units = scene.unit_settings
    report = {
        "scene_units": {"system": units.system, "scale_length": round(units.scale_length, 6)},
        "unit_warning": None,
        "objects": [audit_object(o, max_tris) for o in objs],
    }
    if abs(units.scale_length - 1.0) > 1e-6:
        report["unit_warning"] = "Unit Scale is not 1.0: with Apply Scalings = FBX Unit Scale the size in Roblox changes"
    report["total_triangles"] = sum(o["triangles"] for o in report["objects"])
    report["objects_with_issues"] = sum(1 for o in report["objects"] if o["issues"])
    return report


def _select_only(objs):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]


def fix(objs, origin="base", merge_distance=1e-5):
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    for obj in objs:
        if obj.data.users > 1:
            obj.data = obj.data.copy()  # don't change other objects sharing this mesh
    _select_only(objs)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for obj in objs:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge_distance)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
        if origin in ("base", "center"):
            local = [Vector(c) for c in obj.bound_box]
            mn = Vector((min(c.x for c in local), min(c.y for c in local), min(c.z for c in local)))
            mx = Vector((max(c.x for c in local), max(c.y for c in local), max(c.z for c in local)))
            target = (mn + mx) / 2
            if origin == "base":
                target.z = mn.z
            obj.data.transform(Matrix.Translation(-target))
            obj.matrix_world.translation = obj.matrix_world @ target
    return [o.name for o in objs]


def export_fbx(objs, path):
    _select_only(objs)
    bpy.ops.export_scene.fbx(
        filepath=path,
        use_selection=True,
        object_types={"MESH", "ARMATURE", "EMPTY"},
        apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_UNITS",
        global_scale=1.0,
        use_mesh_modifiers=True,
        mesh_smooth_type="FACE",
        use_triangles=True,
        add_leaf_bones=False,
        bake_anim=False,
        path_mode="COPY",
        embed_textures=True,
    )
    return path


def _parse(argv):
    args = {"objects": None, "report": None, "fix": False, "origin": "base", "export": None, "max_tris": ROBLOX_MAX_TRIS}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--objects":
            args["objects"] = [s for s in argv[i + 1].split(",") if s]; i += 1
        elif a == "--report":
            args["report"] = argv[i + 1]; i += 1
        elif a == "--fix":
            args["fix"] = True
        elif a == "--origin":
            args["origin"] = argv[i + 1]; i += 1
        elif a == "--export":
            args["export"] = argv[i + 1]; i += 1
        elif a == "--max-tris":
            args["max_tris"] = int(argv[i + 1]); i += 1
        i += 1
    return args


def main(argv):
    args = _parse(argv)
    objs = pick_objects(args["objects"])
    result = {"before": audit(objs, args["max_tris"])}
    if args["fix"]:
        result["fixed"] = fix(objs, args["origin"])
        result["after"] = audit(objs, args["max_tris"])
    if args["export"]:
        result["exported"] = export_fbx(objs, bpy.path.abspath(args["export"]))
    text = json.dumps(result, indent=2)
    print(text)
    if args["report"]:
        with open(bpy.path.abspath(args["report"]), "w", encoding="utf-8") as fh:
            fh.write(text)
    return result


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
