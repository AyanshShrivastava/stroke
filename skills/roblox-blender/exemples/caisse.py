# Exemple minimal et testé: une caisse low-poly avec une texture-palette, export GLB + rendu d'icône.
# blender -b --factory-startup --python caisse.py -- <dossier_sortie>
import bpy, bmesh, os, sys
out = os.path.abspath(sys.argv[sys.argv.index("--")+1])
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
# palette 4x1: bois clair, bois foncé, métal, rouge
img = bpy.data.images.new("palette", 4, 1)
cols = [(0.78,0.55,0.32,1),(0.45,0.28,0.15,1),(0.55,0.57,0.6,1),(0.8,0.15,0.12,1)]
img.pixels = [c for col in cols for c in col]
img.filepath_raw = os.path.join(out, "palette.png"); img.file_format = "PNG"; img.save()
mat = bpy.data.materials.new("Palette"); mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
tex = mat.node_tree.nodes.new("ShaderNodeTexImage"); tex.image = img; tex.interpolation = "Closest"
mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.8
def box(name, size, loc, swatch):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.modifier_add(type="BEVEL"); o.modifiers["Bevel"].width = 0.06; o.modifiers["Bevel"].segments = 2
    bpy.ops.object.modifier_apply(modifier="Bevel")
    o.data.materials.append(mat)
    uv = o.data.uv_layers.active  # jamais uv_layers.new(): la primitive a déjà sa couche UVMap
    u = (swatch + 0.5) / 4
    for l in uv.data: l.uv = (u, 0.5)
    return o
parts = [box("Body", (2,2,2), (0,0,1), 0)]
for z in (0.25, 1.75):
    parts.append(box("Band", (2.06,2.06,0.22), (0,0,z), 1))
parts.append(box("Lock", (0.35,0.12,0.45), (0,-1.07,1.3), 2))
bpy.ops.object.select_all(action="DESELECT")
for p in parts: p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join(); crate = bpy.context.active_object
crate.name = "Crate"; crate.data.name = "Crate"  # le MeshPart prend le nom du mesh
bpy.ops.export_scene.gltf(filepath=os.path.join(out, "crate.glb"), export_format="GLB", use_selection=True)
# rendu d'icône
scn = bpy.context.scene
for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):  # Blender 4.2 à 4.5: BLENDER_EEVEE_NEXT
    try: scn.render.engine = eng; break
    except TypeError: pass
scn.render.resolution_x = scn.render.resolution_y = 512; scn.render.film_transparent = True
bpy.ops.object.camera_add(location=(4.2,-4.2,3.6), rotation=(1.05,0,0.785)); scn.camera = bpy.context.active_object
bpy.ops.object.light_add(type="SUN", rotation=(0.8,0.2,0.6)); bpy.context.active_object.data.energy = 3
w = bpy.data.worlds.new("W"); scn.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
scn.render.filepath = os.path.join(out, "crate_icon.png"); bpy.ops.render.render(write_still=True)
print("DONE", sorted(os.listdir(out)))
