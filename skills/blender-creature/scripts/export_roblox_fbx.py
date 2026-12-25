# Runs INSIDE Blender. Set NAME and OUT (folder) before exec. Exports the object NAME as a Roblox-ready FBX.
import bpy, os
g = globals(); NAME = g["NAME"]; OUT = g["OUT"]
os.makedirs(OUT, exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
ob = bpy.data.objects[NAME]; ob.select_set(True); bpy.context.view_layer.objects.active = ob
path = os.path.join(OUT, NAME + ".fbx")
bpy.ops.export_scene.fbx(filepath=path, use_selection=True, global_scale=0.01, apply_unit_scale=True, apply_scale_options="FBX_SCALE_ALL",  # Roblox reads FBX units as cm -> 1 BU = 1 stud
                         object_types={"MESH"}, mesh_smooth_type="FACE", use_mesh_modifiers=True, add_leaf_bones=False,
                         path_mode="COPY", embed_textures=True)
print("exported", path)
