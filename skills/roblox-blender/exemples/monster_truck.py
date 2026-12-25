# Monster truck « BLAZE »: carrosserie + 4 roues séparées, une texture-palette avec flammes et nom peints.
# Une unité = un stud, l'avant pointe vers -Y, Z en haut.
# blender -b --factory-startup --python monster_truck.py -- <dossier_sortie>
import bpy, bmesh, os, sys, math
from math import radians, sin, cos, pi
from mathutils import Vector
out = os.path.abspath(sys.argv[sys.argv.index("--")+1])
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- texture 512x256: palette en haut (cases de 32 px), deux bandes de flammes en bas ----------
W, H, CELL, PAL_Y = 512, 256, 32, 192
SW = {  # couleurs d'affichage (sRGB)
    "body": (0.07, 0.30, 0.95), "body_dk": (0.04, 0.14, 0.52), "trim": (0.07, 0.07, 0.08),
    "tire": (0.085, 0.085, 0.095), "tread": (0.13, 0.13, 0.14), "chrome": (0.82, 0.84, 0.88),
    "metal": (0.24, 0.25, 0.28), "orange": (1.0, 0.45, 0.04), "yellow": (1.0, 0.82, 0.10),
    "red": (0.90, 0.09, 0.07), "glass": (0.09, 0.12, 0.19), "head": (1.0, 0.97, 0.80),
    "tail": (1.0, 0.16, 0.10), "white": (0.96, 0.96, 0.96), "amber": (1.0, 0.68, 0.12),
    "chrome_dk": (0.52, 0.54, 0.60),
}
NAMES = list(SW)
buf = [0.0] * (W * H * 4)
def put(x, y, c):
    i = (y * W + x) * 4; buf[i] = c[0]; buf[i+1] = c[1]; buf[i+2] = c[2]; buf[i+3] = 1.0
for y in range(H):
    for x in range(W):
        put(x, y, SW["body"])
for k, n in enumerate(NAMES):
    cx, cy = (k % 16) * CELL, PAL_Y + (k // 16) * CELL
    for y in range(cy, cy + CELL):
        for x in range(cx, cx + CELL):
            put(x, y, SW[n])
def suv(n):
    k = NAMES.index(n)
    return (((k % 16) + 0.5) * CELL / W, (PAL_Y + ((k // 16) + 0.5) * CELL) / H)

# bandes de flammes: côté droit (avant à gauche) lignes 0-69, côté gauche (avant à droite) lignes 80-149
DH = 70
TONGUES = [(0.18, 0.40, 0.19), (0.50, 0.58, 0.26), (0.82, 0.42, 0.18)]
FONT = {
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "Z": ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
}
def flame(t, s):
    m0 = m1 = m2 = -9.0; mo = -9.0
    for i, (c, L, w) in enumerate(TONGUES):
        if t > L + 0.02: continue
        cc = c + 0.07 * sin(t * 14 + i * 1.7) * (t / L)
        d = abs(s - cc)
        mo = max(mo, w * max(0.0, 1 - t / L) ** 0.75 - d)
        if t < L: m0 = max(m0, w * (1 - t / L) ** 0.75 - d)
        if t < 0.82 * L: m1 = max(m1, 0.66 * w * (1 - t / (0.82 * L)) ** 0.75 - d)
        if t < 0.60 * L: m2 = max(m2, 0.40 * w * (1 - t / (0.60 * L)) ** 0.75 - d)
    if t < 0.035: m0 = 1
    if t < 0.022: m1 = 1
    if t < 0.010: m2 = 1
    if m2 > 0: return SW["yellow"]
    if m1 > 0: return SW["orange"]
    if m0 > 0: return SW["red"]
    if mo > -0.045: return (0.16, 0.03, 0.03)
    return None
def text_mask(cx_px, cy_px, word="BLAZE", P=7, shear=0.25):
    cols = len(word) * 6 - 1
    x0 = cx_px - cols * P / 2; ytop = cy_px + 7 * P / 2
    m = [[False] * W for _ in range(DH)]
    for py in range(DH):
        for px in range(W):
            xs = px - (py - cy_px) * shear
            fc = int((xs - x0) // P); fr = int((ytop - py) // P)
            if 0 <= fr < 7 and 0 <= fc < cols and fc % 6 != 5:
                if FONT[word[fc // 6]][fr][fc % 6] == "1": m[py][px] = True
    return m
def dilate(m, r):
    out_ = [[False] * W for _ in range(DH)]
    for py in range(DH):
        row = m[py]
        for px in range(W):
            if row[px]:
                for yy in range(max(0, py - r), min(DH, py + r + 1)):
                    o = out_[yy]
                    for xx in range(max(0, px - r), min(W, px + r + 1)): o[xx] = True
    return out_
def draw_band(row0, front_left):
    tcx = int(0.74 * W) if front_left else int(W - 1 - 0.74 * W)
    fill = dilate(text_mask(tcx, 36), 1); outl = dilate(fill, 3)
    for py in range(DH):
        s = py / (DH - 1)
        for px in range(W):
            t = (px if front_left else W - 1 - px) / W
            c = flame(t, s)
            if c is None and 4 <= py <= 6: c = SW["orange"]
            sx, sy = px - 3, py + 3  # ombre portée vers le bas-droite
            if 0 <= sx < W and 0 <= sy < DH and outl[sy][sx]: c = SW["body_dk"]
            if outl[py][px]: c = SW["trim"]
            if fill[py][px]: c = SW["white"]
            if c is not None: put(px, row0 + py, c)
draw_band(0, True)    # côté +X: l'avant (-Y) est à gauche quand on le regarde
draw_band(80, False)  # côté -X: l'avant est à droite
img = bpy.data.images.new("blaze_palette", W, H)
img.pixels[:] = buf
img.filepath_raw = os.path.join(out, "blaze_palette.png"); img.file_format = "PNG"; img.save()

mat = bpy.data.materials.new("BlazePalette"); mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
tex = mat.node_tree.nodes.new("ShaderNodeTexImage"); tex.image = img; tex.interpolation = "Closest"
mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.55

# ---------- outils de modélisation ----------
def finish(o, sw, bevel=0.06, segs=2):
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        mod = o.modifiers.new("Bevel", "BEVEL"); mod.width = bevel; mod.segments = segs
        mod.limit_method = "ANGLE"; mod.angle_limit = radians(40)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.clear(); o.data.materials.append(mat)
    if not o.data.uv_layers: o.data.uv_layers.new(name="UVMap")
    uv = o.data.uv_layers.active; u = suv(sw)
    for l in uv.data: l.uv = u
    return o
def box(size, loc, sw, bevel=0.06, rot=(0, 0, 0), segs=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object; o.scale = size
    return finish(o, sw, min(bevel, min(size) * 0.45), segs)
def cyl(r, depth, loc, sw, axis="Z", verts=16, bevel=0.04, segs=None):
    rot = {"X": (0, pi / 2, 0), "Y": (pi / 2, 0, 0), "Z": (0, 0, 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.active_object, sw, min(bevel, r * 0.45, depth * 0.45), segs or (2 if r > 0.9 else 1))
def rod(p1, p2, r, sw, verts=12, bevel=0.02, segs=1):
    p1, p2 = Vector(p1), Vector(p2); d = p2 - p1
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d.length, location=(p1 + p2) / 2,
                                        rotation=Vector((0, 0, 1)).rotation_difference(d).to_euler())
    return finish(bpy.context.active_object, sw, min(bevel, r * 0.4), segs)
def prism(profile, hw, sw, bevel=0.08, xc=0.0, segs=2):
    me = bpy.data.meshes.new("prism"); bm = bmesh.new()
    a = [bm.verts.new((xc - hw, y, z)) for y, z in profile]
    b = [bm.verts.new((xc + hw, y, z)) for y, z in profile]
    bm.faces.new(a); bm.faces.new(b[::-1]); n = len(profile)
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("prism", me); bpy.context.collection.objects.link(o)
    return finish(o, sw, bevel, segs)
def join(parts, name):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    o = bpy.context.active_object; o.name = name; o.data.name = name
    try: bpy.ops.object.shade_smooth_by_angle(angle=radians(35))
    except Exception as e: print("smooth:", e)
    return o

# ---------- carrosserie ----------
Y0, Y1, Z0, Z1, HW = -5.5, 5.4, 4.8, 6.3, 2.6
B = []
lower = prism([(-5.5, 4.8), (5.4, 4.8), (5.4, 6.2), (5.25, 6.3), (-5.1, 6.3), (-5.5, 5.9)], HW, "body", 0.1)
uv = lower.data.uv_layers.active
for f in lower.data.polygons:
    if abs(f.normal.x) > 0.95:
        for li in f.loop_indices:
            co = lower.data.vertices[lower.data.loops[li].vertex_index].co
            zz = (co.z - Z0) / (Z1 - Z0) * (DH - 1) + 0.5
            if f.normal.x > 0: uv.data[li].uv = ((co.y - Y0) / (Y1 - Y0), zz / H)
            else: uv.data[li].uv = ((Y1 - co.y) / (Y1 - Y0), (80 + zz) / H)
B.append(lower)
B.append(prism([(-1.5, 6.3), (2.1, 6.3), (1.95, 8.0), (-0.45, 8.0)], 2.35, "body", 0.12))       # cabine
a = math.atan2(1.05, 1.7)
B.append(box((4.1, 0.08, 1.35), (0, -1.0, 7.17), "glass", 0.03, rot=(-a, 0, 0)))              # pare-brise
B.append(prism([(-0.82, 6.75), (1.72, 6.75), (1.62, 7.75), (-0.2, 7.75)], 2.37, "glass", 0.03))  # vitres latérales
B.append(box((4.78, 0.22, 1.05), (0, 0.75, 7.25), "body", 0.04))                                # montant central
B.append(box((3.6, 0.08, 0.9), (0, 2.06, 7.2), "glass", 0.03, rot=(radians(5), 0, 0)))          # lunette arrière
B.append(box((3.9, 2.6, 0.1), (0, 0.75, 8.02), "body_dk", 0.04))                                # toit sombre
# capot: bossage, compresseur chromé, prise d'air
B.append(box((2.4, 3.2, 0.16), (0, -3.3, 6.36), "body_dk", 0.05))
B.append(box((1.5, 1.5, 0.6), (0, -3.4, 6.7), "chrome", 0.1))
for x in (-0.55, -0.18, 0.18, 0.55):
    B.append(box((0.12, 1.55, 0.5), (x, -3.4, 6.7), "chrome_dk", 0.03))
B.append(box((1.3, 1.1, 0.55), (0, -3.5, 7.27), "trim", 0.1))
B.append(box((1.0, 0.1, 0.32), (0, -4.06, 7.27), "metal", 0.02))
B.append(box((0.14, 0.9, 0.06), (-0.35, -3.5, 7.56), "orange", 0.02))
B.append(box((0.14, 0.9, 0.06), (0.35, -3.5, 7.56), "orange", 0.02))
for x in (-0.4, 0.4):
    B.append(cyl(0.32, 0.18, (x, -4.25, 6.55), "chrome", "Y", 16, 0.04))
# avant: calandre, phares, pare-chocs, crochets
B.append(box((2.6, 0.12, 0.8), (0, -5.52, 5.3), "trim", 0.03))
for z in (5.05, 5.3, 5.55):
    B.append(box((2.4, 0.1, 0.1), (0, -5.6, z), "chrome", 0.02))
for x in (-1.85, 1.85):
    B.append(box((0.98, 0.1, 0.62), (x, -5.52, 5.45), "trim", 0.03))
    B.append(box((0.8, 0.12, 0.45), (x, -5.56, 5.45), "head", 0.04))
B.append(box((5.6, 0.6, 0.55), (0, -5.85, 4.75), "trim", 0.14))
for x in (-1.4, 1.4):
    B.append(box((0.28, 0.5, 0.34), (x, -6.2, 4.62), "orange", 0.06))
# arrière: feux, pare-chocs, benne, bouteilles de nitro
for x in (-2.15, 2.15):
    B.append(box((0.5, 0.1, 0.8), (x, 5.45, 5.6), "tail", 0.03))
B.append(box((5.4, 0.5, 0.5), (0, 5.65, 4.8), "trim", 0.12))
B.append(box((3.6, 0.06, 0.7), (0, 5.42, 5.55), "body_dk", 0.02))
for x in (-2.42, 2.42):
    B.append(box((0.3, 3.3, 0.4), (x, 3.7, 6.5), "trim", 0.08))
B.append(box((5.14, 0.3, 0.4), (0, 5.2, 6.5), "trim", 0.08))
B.append(box((4.5, 3.1, 0.04), (0, 3.65, 6.32), "metal", 0.01))
for x in (-0.75, 0.75):
    B.append(cyl(0.42, 2.4, (x, 3.6, 6.75), "red", "Y", 16, 0.08))
    B.append(cyl(0.3, 0.25, (x, 2.32, 6.75), "chrome", "Y", 16, 0.04))
    B.append(cyl(0.16, 0.25, (x, 2.12, 6.75), "chrome_dk", "Y", 12, 0.03))
for y in (3.0, 4.2):
    B.append(box((2.4, 0.16, 0.12), (0, y, 7.18), "chrome", 0.03))
# cheminées d'échappement
for x in (-1.95, 1.95):
    B.append(cyl(0.2, 2.6, (x, 2.35, 7.5), "chrome", "Z", 16, 0.03))
    B.append(cyl(0.24, 0.32, (x, 2.35, 8.72), "trim", "Z", 16, 0.04))
# rampe de phares sur le toit, rétroviseurs
B.append(box((4.0, 0.3, 0.26), (0, -0.1, 8.35), "trim", 0.06))
for x in (-1.7, 1.7):
    B.append(box((0.15, 0.15, 0.32), (x, -0.1, 8.12), "trim", 0.03))
for x in (-1.35, -0.45, 0.45, 1.35):
    B.append(box((0.62, 0.12, 0.2), (x, -0.27, 8.35), "yellow", 0.03))
for s in (-1, 1):
    B.append(box((0.3, 0.08, 0.08), (s * 2.45, -1.0, 6.9), "trim", 0.02))
    B.append(box((0.12, 0.42, 0.32), (s * 2.65, -1.0, 6.95), "trim", 0.04))
# ailes noires au-dessus des roues
for x in (-2.75, 2.75):
    for y in (-3.7, 3.7):
        B.append(box((0.55, 4.6, 0.36), (x, y, 4.86), "trim", 0.1))
# antenne à fanion
B.append(rod((2.3, 5.1, 6.6), (2.3, 5.1, 10.4), 0.045, "trim", 8, 0.0))
B.append(prism([(5.1, 10.35), (5.1, 9.6), (6.2, 10.0)], 0.03, "orange", 0.0, xc=2.3))
# châssis visible: longerons, traverses, essieux, ponts, cardan, amortisseurs
for x in (-1.3, 1.3):
    B.append(box((0.4, 10.0, 0.55), (x, 0, 4.45), "metal", 0.06))
for y in (-4.6, 0.0, 4.6):
    B.append(box((2.4, 0.35, 0.35), (0, y, 4.45), "metal", 0.05))
for wy in (-3.7, 3.7):
    B.append(box((4.8, 0.45, 0.45), (0, wy, 2.3), "metal", 0.08))
    B.append(cyl(0.62, 0.7, (0, wy, 2.3), "metal", "Y", 16, 0.1))
    B.append(cyl(0.45, 0.76, (0, wy, 2.3), "orange", "Y", 16, 0.06))
    for s in (-1, 1):
        for dy in (-0.55, 0.55):
            top = (s * 1.55, wy + dy, 4.3); bot = (s * 2.05, wy + dy, 2.5)
            B.append(rod(top, bot, 0.09, "chrome", 8, 0.0))
            t1 = Vector(top).lerp(Vector(bot), 0.08); t2 = Vector(top).lerp(Vector(bot), 0.62)
            B.append(rod(t1, t2, 0.24, "orange", 10, 0.03))
            B.append(rod(Vector(top).lerp(Vector(bot), 0.6), Vector(top).lerp(Vector(bot), 0.98), 0.17, "metal", 8, 0.0))
B.append(rod((0, -3.2, 2.35), (0, 3.2, 2.35), 0.15, "chrome_dk", 8, 0.0))
body = join(B, "Body")

# ---------- roue (une, copiée quatre fois) ----------
R_LUG, TW = 2.33, 1.9
P = [cyl(2.0, TW, (0, 0, 0), "tire", "X", 32, 0.3, 3)]
N = 16
for row, xo in ((0, -0.42), (1, 0.42)):
    for k in range(N):
        th = 2 * pi * (k + 0.5 * row) / N
        P.append(box((1.15, 0.78, 0.5), (xo, 2.08 * sin(th), 2.08 * cos(th)), "tread", 0.08, rot=(-th, 0, 0)))
P.append(cyl(1.6, 1.96, (0, 0, 0), "chrome_dk", "X", 32, 0.04))
P.append(cyl(1.4, 2.0, (0, 0, 0), "orange", "X", 24, 0.06))
P.append(cyl(1.0, 2.04, (0, 0, 0), "metal", "X", 24, 0.04))
for k in range(6):
    th = 2 * pi * k / 6
    P.append(box((2.1, 0.28, 0.78), (0, 0.72 * sin(th), 0.72 * cos(th)), "orange", 0.05, rot=(-th, 0, 0)))
for k in range(12):
    th = 2 * pi * (k + 0.5) / 12
    P.append(box((2.02, 0.12, 0.12), (0, 1.5 * sin(th), 1.5 * cos(th)), "chrome", 0.0, rot=(-th, 0, 0)))
P.append(cyl(0.42, 2.24, (0, 0, 0), "chrome", "X", 16, 0.06))
P.append(cyl(0.24, 2.32, (0, 0, 0), "trim", "X", 12, 0.04))
wheel = join(P, "Wheel_FL")
WX, WY, WZ = 3.3, 3.7, 2.3
wheels = []
for name, x, y in (("Wheel_FL", -WX, -WY), ("Wheel_FR", WX, -WY), ("Wheel_RL", -WX, WY), ("Wheel_RR", WX, WY)):
    o = wheel if name == "Wheel_FL" else wheel.copy()
    if o is not wheel:
        o.data = wheel.data.copy(); bpy.context.collection.objects.link(o)
    o.name = name; o.data.name = name; o.location = (x, y, WZ); wheels.append(o)
for o in [body] + wheels:
    print("TRIS", o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))

# ---------- export GLB ----------
bpy.ops.object.select_all(action="DESELECT")
for o in [body] + wheels: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(out, "monster_truck.glb"), export_format="GLB", use_selection=True)

# ---------- rendus: aperçu 3/4 avant + icône ----------
scn = bpy.context.scene; scn.render.film_transparent = True
for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):  # Blender 4.2 à 4.5: BLENDER_EEVEE_NEXT
    try: scn.render.engine = eng; break
    except TypeError: pass
scn.view_settings.view_transform = "Standard"
target = bpy.data.objects.new("target", None); target.location = (0, 0, 4.6); bpy.context.collection.objects.link(target)
bpy.ops.object.camera_add(location=(-19.5, -24.0, 11.0)); cam = bpy.context.active_object; scn.camera = cam
cam.data.lens = 50
tc = cam.constraints.new("TRACK_TO"); tc.target = target; tc.track_axis = "TRACK_NEGATIVE_Z"; tc.up_axis = "UP_Y"
bpy.ops.object.light_add(type="SUN", rotation=(radians(50), radians(10), radians(-35)))
sun = bpy.context.active_object.data; sun.energy = 4.0; sun.angle = radians(8)
bpy.ops.object.light_add(type="AREA", location=(12, -6, 10)); fill = bpy.context.active_object
fill.data.energy = 1500; fill.data.size = 10
fc = fill.constraints.new("TRACK_TO"); fc.target = target; fc.track_axis = "TRACK_NEGATIVE_Z"; fc.up_axis = "UP_Y"
w = bpy.data.worlds.new("W"); scn.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.65, 0.85, 1)
w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.7
for fname, rx, ry in (("monster_truck_preview.png", 1400, 1000), ("monster_truck_icon.png", 512, 512)):
    scn.render.resolution_x, scn.render.resolution_y = rx, ry
    scn.render.filepath = os.path.join(out, fname); bpy.ops.render.render(write_still=True)
print("DONE", sorted(os.listdir(out)))
