"""One pallet load for the forklift, reusing the goods code from build_aisle.py. Saves web/cargo.glb."""
import os, sys, bpy
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_aisle.py'); src = open(P, encoding='utf-8').read(); __file__ = P
exec(compile(src[:src.index("R_ = Geo('racks'")], P, 'exec'))
class Fixed:  # steer the generator to a tidy three-layer carton load
    def __init__(s, r): s.r, s.k = r, 0
    def __getattr__(s, n): return getattr(s.r, n)
    def random(s, *a): s.k += 1; return .5 if s.k == 1 else s.r.random(*a)
    def integers(s, *a): return 2 if a == (6,) else s.r.integers(*a)
real = np.random.default_rng(4); g = Geo('cargo', real); rng = Fixed(real); load(g, 0, 0, 0, 1, 1.45, True)
ob = g.build(1024, MATS); ob.data.uv_layers.remove(ob.data.uv_layers['UV1'])
for m in MATS.values(): m.node_tree.nodes.clear()
for o in bpy.context.selected_objects: o.select_set(False)
ob.select_set(True); ob.rotation_euler.z = -1.5707963; bpy.ops.export_scene.gltf(filepath=ROOT + '/web/cargo.glb', use_selection=True, export_image_format='NONE', export_vertex_color='ACTIVE'); print('@@ cargo KB', os.path.getsize(ROOT + '/web/cargo.glb') // 1000)
