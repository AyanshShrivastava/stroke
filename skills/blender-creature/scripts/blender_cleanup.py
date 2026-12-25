# Runs INSIDE Blender (via the MCP execute tool or blsend.py). Set these before exec:
#   GLB = r"...glb"   NAME = "Turtle"   HEIGHT = 6.0 (studs/BU)   TRIS = 9000   FLIP = False
# Imports the Hunyuan3D mesh into its own collection, faces it to -Y, sits it on the floor,
# scales it, cleans + decimates for Roblox, smooth shades it and adds a clay preview material.
import bpy, bmesh, math, mathutils
g = globals()
GLB = g["GLB"]; NAME = g.get("NAME", "Model"); HEIGHT = g.get("HEIGHT", 6.0)
TRIS = g.get("TRIS", 15000); FLIP = g.get("FLIP", False); OFFSET_X = g.get("OFFSET_X", 0.0)
col = bpy.data.collections.get("COL_" + NAME) or bpy.data.collections.new("COL_" + NAME)
if col.name not in bpy.context.scene.collection.children: bpy.context.scene.collection.children.link(col)
for o in list(col.objects): bpy.data.objects.remove(o, do_unlink=True)
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=GLB)
new = [o for o in bpy.data.objects if o not in before]
meshes = [o for o in new if o.type == "MESH"]
for o in new:
    for c in o.users_collection: c.objects.unlink(o)
    col.objects.link(o)
bpy.ops.object.select_all(action="DESELECT")
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
for o in new:
    if o != ob and o.name in bpy.data.objects: bpy.data.objects.remove(o, do_unlink=True)
ob.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
ob.name = ob.data.name = NAME
me = ob.data
# --- orient: long horizontal axis -> Y, head (the end with the most high geometry) -> -Y
v = [ob.matrix_world @ p.co for p in me.vertices]
xs = [p.x for p in v]; ys = [p.y for p in v]
if (max(xs) - min(xs)) > (max(ys) - min(ys)):
    me.transform(mathutils.Matrix.Rotation(math.radians(90), 4, "Z")); v = [p.co.copy() for p in me.vertices]
zs = [p.z for p in v]; ztop = min(zs) + 0.7 * (max(zs) - min(zs)); ymid = sum(p.y for p in v) / len(v)
neg = sum(1 for p in v if p.z > ztop and p.y < ymid); pos = sum(1 for p in v if p.z > ztop and p.y > ymid)
if (pos > neg) != FLIP: me.transform(mathutils.Matrix.Rotation(math.pi, 4, "Z"))
# --- clean
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(me); bm.free()
# --- scale + floor + centre
v = [p.co for p in me.vertices]
mn = mathutils.Vector((min(p.x for p in v), min(p.y for p in v), min(p.z for p in v)))
mx = mathutils.Vector((max(p.x for p in v), max(p.y for p in v), max(p.z for p in v)))
s = HEIGHT / (mx.z - mn.z)
me.transform(mathutils.Matrix.Translation((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)))
me.transform(mathutils.Matrix.Scale(s, 4))
ob.location = (OFFSET_X, 0, 0)
# --- decimate to Roblox budget
tris = sum(len(p.vertices) - 2 for p in me.polygons)
if tris > TRIS:
    d = ob.modifiers.new("Decimate", "DECIMATE"); d.ratio = TRIS / tris
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=d.name)
bpy.ops.object.shade_smooth()
try: bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
except Exception: pass
mat = bpy.data.materials.get("Clay") or bpy.data.materials.new("Clay")
mat.diffuse_color = (0.8, 0.8, 0.8, 1)
me.materials.clear(); me.materials.append(mat)
tris = sum(len(p.vertices) - 2 for p in me.polygons)
print(f"{NAME}: {tris} tris, dims {tuple(round(d,2) for d in ob.dimensions)}")
