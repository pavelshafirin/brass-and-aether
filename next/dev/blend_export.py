# Blender side of dev/basemesh.js: export named objects of a downloaded .blend to OBJ, so the converter (plain Node,
# no Blender) can read them. Only for sources that ship as .blend; OBJ and glTF sources go to basemesh.js directly.
#
#   blender -b --factory-startup --disable-autoexec <file.blend> --python dev/blend_export.py -- <out.obj> <level> <obj1|obj2|...> [mtl] [bones]
#
# --disable-autoexec: a downloaded .blend may carry Python (drivers, startup scripts); nothing in it runs. <level> is
# the subdivision or multiresolution level to bake (0: the base cage, which is what we want: the simplifier works
# down from there). Coordinates are written as Blender has them (z up, metres): basemesh.js orients and scales.
# Each object becomes an OBJ group named after it, so the converter can keep, drop or tag parts (eyes, teeth).
# 'mtl': also write material names (usemtl), for sources whose parts are materials (beak, claws). 'bones': print every
# armature bone's head and tail at rest in world coordinates (BONE name parent head tail), to place our rig's joints.
import bpy, sys
a = sys.argv[sys.argv.index('--') + 1:]
out, level, names = a[0], int(a[1]), a[2].split('|')
flags = a[3:]
bpy.ops.object.select_all(action='DESELECT')
for n in names:
    o = bpy.data.objects[n]
    o.hide_set(False); o.hide_viewport = False; o.select_set(True)
    for m in o.modifiers:
        if m.type in ('MULTIRES',): m.levels = min(level, m.total_levels); m.render_levels = m.levels
        elif m.type == 'SUBSURF': m.levels = level; m.render_levels = level
        elif m.type in ('ARMATURE',): m.show_viewport = False      # the rest pose, not an animated frame
bpy.context.view_layer.objects.active = bpy.data.objects[names[0]]
bpy.ops.wm.obj_export(filepath=out, export_selected_objects=True, apply_modifiers=True, export_uv=True, export_normals=False,
                      export_materials='mtl' in flags, export_triangulated_mesh=False, forward_axis='Y', up_axis='Z',
                      export_object_groups=True, global_scale=1.0)
print('EXPORTED', out)
if 'bones' in flags:
    for o in bpy.data.objects:
        if o.type != 'ARMATURE': continue
        for b in o.data.bones:
            h, t = o.matrix_world @ b.head_local, o.matrix_world @ b.tail_local
            print('BONE', b.name, b.parent.name if b.parent else '-', '%.4f %.4f %.4f' % tuple(h), '%.4f %.4f %.4f' % tuple(t))
