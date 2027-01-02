# Blender side of dev/basemesh.js for sources that ship as USD (.usdz, .usdc, .usda): import into an empty scene and
# export the meshes to OBJ, so the converter (plain Node, no Blender) can read them.
#
#   blender -b --factory-startup --python dev/usd_export.py -- <in.usdz|.usdc> <out.obj> [key=value ...]
#
# A USD file is data (no scripts run on import). Coordinates are written as the importer leaves them (z up, metres):
# basemesh.js orients and scales. Prints each mesh's name, face count and bounds. Options, for photogrammetry scans
# (many overlapping patches, holes, a stand), applied in this order to all meshes joined into one:
#   remesh=<m>        voxel remesh at that size: one closed skin instead of overlapping patches (the UVs are lost:
#                     the models paint their own pages by projection)
#   rotz=<deg>        turn about the vertical axis first (to face the source the way basemesh.js's axes expect)
#   plane=x,y,z,nx,ny,nz  cut away everything behind that plane (repeatable as plane2=, plane3=), and fill the cut
#   zmin=<m>          cut away everything below that height (a horizontal plane; the stand, a perch, the body below
#                     a head), and fill the cut
#   largest=1         keep only the largest connected piece (twigs and crumbs the cut left loose)
#   tris=<n>          collapse-decimate to about that many triangles (the converter works down from there)
import bpy, bmesh, sys
a = sys.argv[sys.argv.index('--') + 1:]
src, out = a[0], a[1]
opt = dict(x.split('=', 1) for x in a[2:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.usd_import(filepath=src)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in meshes:
    bb = [o.matrix_world @ v.co for v in o.data.vertices]
    lo = [min(p[i] for p in bb) for i in range(3)]; hi = [max(p[i] for p in bb) for i in range(3)]
    print('MESH', o.name, len(o.data.polygons), 'lo %.4f %.4f %.4f' % tuple(lo), 'hi %.4f %.4f %.4f' % tuple(hi))
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')   # (the importer's parent transforms: kept on the meshes)
if len(meshes) > 1: bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if 'remesh' in opt:
    m = ob.modifiers.new('rm', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = float(opt['remesh']); m.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=m.name)
    print('REMESHED', len(ob.data.polygons))
if 'rotz' in opt:
    import math
    ob.rotation_euler = (0, 0, math.radians(float(opt['rotz']))); bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
bm = bmesh.new(); bm.from_mesh(ob.data)
def cut(co, no):
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_inner=True)
    edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_valid]
    if edges: bmesh.ops.holes_fill(bm, edges=edges, sides=0)
for k in sorted(x for x in opt if x.startswith('plane')):
    q = [float(v) for v in opt[k].split(',')]; cut(q[:3], q[3:])
print('JOINED', len(bm.faces), 'z', min(v.co.z for v in bm.verts), max(v.co.z for v in bm.verts))
if 'zmin' in opt:
    cut((0, 0, float(opt['zmin'])), (0, 0, 1))
print('CUT', len(bm.faces))
if opt.get('largest'):
    seen, best = set(), []
    for f in bm.faces:
        if f.index in seen: continue
        st, comp = [f], []
        seen.add(f.index)
        while st:
            g = st.pop(); comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: seen.add(h.index); st.append(h)
        if len(comp) > len(best): best = comp
    keep = set(f.index for f in best)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
print('KEPT', len(bm.faces))
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.to_mesh(ob.data); bm.free()
if 'tris' in opt:
    m = ob.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = min(1.0, float(opt['tris']) / max(1, len(ob.data.polygons)))
    bpy.ops.object.modifier_apply(modifier=m.name)
print('RESULT', len(ob.data.polygons), 'faces', len(ob.data.vertices), 'vertices')
bpy.ops.wm.obj_export(filepath=out, export_selected_objects=False, apply_modifiers=True, export_uv='remesh' not in opt, export_normals=False,
                      export_materials=False, export_triangulated_mesh=True, forward_axis='Y', up_axis='Z',
                      export_object_groups=True, global_scale=1.0)
print('EXPORTED', out)
