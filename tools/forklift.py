"""Electric counterbalance forklift, forward = +y, origin on the floor. Saves build/forklift.blend, build/forklift.glb and a preview."""
import bpy, bmesh, math, os, sys, mathutils
from mathutils import Vector
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
M = {}
def mat(n, c, r, m=0, coat=0, em=0):
    k = bpy.data.materials.new('fl_' + n); b = next(x for x in k.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .12
    if em: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = em
    M[n] = k
mat('paint', (.50, .022, .014), .34, coat=.5); mat('graphite', (.045, .048, .052), .45); mat('black', (.014, .014, .015), .62); mat('rubber', (.022, .022, .023), .86); mat('steel', (.42, .43, .44), .36, 1)
mat('chrome', (.8, .8, .8), .1, 1); mat('forks', (.10, .10, .105), .42, 1); mat('seat', (.028, .028, .03), .72); mat('hub', (.72, .72, .70), .42); mat('lens', (1, .96, .9), .12, em=2.5); mat('tail', (.55, .01, .008), .2, coat=.8); mat('amber', (.95, .32, .01), .18, em=.8); mat('screen', (.03, .16, .26), .1, em=.8); mat('white', (.8, .8, .78), .4)
PARTS = {}
def finish(me, part, m, bev=0, seg=3, angle=32):
    ob = bpy.data.objects.new(part, me); sc.collection.objects.link(ob); me.materials.append(M[m])
    if bev:
        b = ob.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(angle); b.use_clamp_overlap = True; b.harden_normals = True
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(38)); PARTS.setdefault(part, []).append(ob); return ob
def solid(part, prof, x0, x1, m, bev=.012, seg=3):
    """Extrude a side profile [(y, z), ...] from x0 to x1."""
    bm = bmesh.new(); a = [bm.verts.new((x0, y, z)) for y, z in prof]; f = bm.faces.new(a); r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(x1 - x0, 0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(part); bm.to_mesh(me); bm.free(); return finish(me, part, m, bev, seg)
def box(part, c, s, m, bev=.006, rx=0, seg=3):
    y, z = c[1], c[2]; q = [(-s[1] / 2, -s[2] / 2), (s[1] / 2, -s[2] / 2), (s[1] / 2, s[2] / 2), (-s[1] / 2, s[2] / 2)]; ca, sa = math.cos(rx), math.sin(rx)
    return solid(part, [(y + a * ca - b * sa, z + a * sa + b * ca) for a, b in q], c[0] - s[0] / 2, c[0] + s[0] / 2, m, bev, seg)
def pipe(part, pts, r, m, cyclic=False, res=6):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; c.resolution_u = 8; c.use_fill_caps = True; s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1); s.use_cyclic_u = cyclic
    for b, p in zip(s.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); me.materials.clear(); return finish(me, part, m)
def bent(a, b, c, k=.1):  # straight tube with a rounded corner at b
    a, b, c = map(Vector, (a, b, c)); u = (a - b).normalized() * k; v = (c - b).normalized() * k
    q = [b + u * (1 - t) ** 2 + v * t ** 2 for t in (0, .25, .5, .75, 1)]; return [a, a.lerp(q[0], .5), a.lerp(q[0], .97)] + q + [c.lerp(q[-1], .97), c.lerp(q[-1], .5), c]
def cyl(part, p0, p1, r, m, bev=.004, n=32):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=d.length); bmesh.ops.transform(bm, matrix=mathutils.Matrix.Translation((p0 + p1) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=bm.verts)
    me = bpy.data.meshes.new(part); bm.to_mesh(me); bm.free(); return finish(me, part, m, bev, 2)
def arc(cy, cz, r, a0, a1, n=10): return [(cy + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

# ---- body -------------------------------------------------------------
W = .55
for s in (-1, 1):  # side skirts with wheel arches
    x0, x1 = sorted((s * .36, s * W))
    solid('body', [(-.98, .20)] + arc(-.66, .22, .30, 176, 4)[1:-1] + [(-.34, .16), (.08, .16)] + arc(.46, .30, .375, 200, 30) + [(.80, .50), (.79, .735), (.06, .735), (.0, .70), (-.98, .70)], x0, x1, 'paint', .018, 4)
solid('body', [(-.32, .16), (.74, .16), (.74, .46), (-.02, .46), (-.1, .7), (-.32, .7)], -.37, .37, 'graphite', .01)
solid('body', [(-.97, .16), (-.31, .16), (-.31, .7), (-.97, .7)], -.13, .13, 'black', .01); box('body', (0, -.65, .61), (.74, .68, .18), 'black', .01)  # narrow at the rear, so the steered wheels have room to turn
cw = solid('body', [(-1.12, .30), (-1.17, .42), (-1.17, .80), (-1.10, .97), (-.98, 1.03), (-.80, 1.03), (-.72, .97), (-.72, .64), (-.96, .60), (-.96, .24), (-1.08, .24)], -W, W, 'paint', .055, 6)
box('body', (0, -1.172, .56), (.62, .02, .17), 'graphite', .012); [box('body', (0, -1.183, .51 + i * .034), (.56, .012, .012), 'black', .003) for i in range(4)]
box('body', (0, -1.165, .355), (.2, .05, .1), 'graphite', .01); cyl('body', (0, -1.17, .28), (0, -1.17, .43), .018, 'steel')
solid('body', [(-.76, .66), (-.02, .66), (.03, .74), (.0, .90), (-.06, .93), (-.76, .97)], -.46, .46, 'graphite', .035, 5)
box('body', (0, .32, .478), (.98, .66, .018), 'black', .004); [box('body', (0, .06 + i * .055, .49), (.9, .012, .006), 'graphite', .002) for i in range(11)]
solid('body', [(.60, .47), (.80, .47), (.80, .93), (.74, 1.02), (.64, 1.02), (.56, .93)], -W, W, 'paint', .03, 5); solid('body', [(.555, .90), (.60, .985), (.52, .97), (.50, .92)], -.44, .44, 'graphite', .014)
for s in (-1, 1):  # steps, grab lights, reflectors
    box('body', (s * .555, -.12, .25), (.03, .30, .09), 'black', .012); box('body', (s * .47, -.955 - .215, .78), (.11, .02, .19), 'graphite', .008)
    for z, m in ((.835, 'amber'), (.78, 'tail'), (.725, 'white')): box('body', (s * .47, -1.183, z), (.09, .016, .046), m, .006)
    box('body', (s * .553, -.30, .575), (.006, .42, .028), 'white', .001)
# ---- overhead guard ---------------------------------------------------
for s in (-1, 1):
    pipe('body', bent((s * .50, .70, .99), (s * .47, .40, 2.12), (s * .47, -.10, 2.15), .13), .032, 'graphite'); pipe('body', bent((s * .50, -.92, .99), (s * .47, -.70, 2.12), (s * .47, -.10, 2.15), .13), .032, 'graphite')
    pipe('body', [(s * .52, .60, 1.16), (s * .545, .575, 1.28), (s * .535, .53, 1.50), (s * .50, .50, 1.60)], .012, 'black')
    cyl('body', (s * .40, .475, 1.99), (s * .40, .55, 1.965), .062, 'black'); cyl('body', (s * .40, .55, 1.965), (s * .40, .556, 1.963), .052, 'lens')
for y in (.34, -.66): box('body', (0, y, 2.135), (.96, .06, .045), 'graphite', .012)
for i in range(8): box('body', (0, .22 - i * .108, 2.142), (.94, .028, .034), 'graphite', .008)
cyl('body', (.36, -.68, 2.155), (.36, -.68, 2.185), .05, 'black'); cyl('body', (.36, -.68, 2.185), (.36, -.68, 2.275), .042, 'amber', .016)
# ---- cockpit ----------------------------------------------------------
solid('body', [(-.60, .96), (-.12, .96), (-.07, 1.02), (-.10, 1.075), (-.58, 1.06)], -.235, .235, 'seat', .034, 5); solid('body', [(-.60, 1.04), (-.50, 1.06), (-.585, 1.56), (-.64, 1.60), (-.70, 1.57)], -.215, .215, 'seat', .036, 5)
for s in (-1, 1): solid('body', [(-.55, 1.05), (-.16, 1.05), (-.13, 1.085), (-.17, 1.115), (-.56, 1.10)], s * .225 - .035, s * .225 + .035, 'black', .018, 4); solid('body', [(-.585, 1.12), (-.50, 1.14), (-.57, 1.50), (-.63, 1.50)], s * .205 - .03, s * .205 + .03, 'black', .02, 4)
box('body', (-.33, -.36, 1.13), (.075, .34, .05), 'black', .02); box('body', (.33, -.32, 1.15), (.10, .40, .06), 'black', .022)
for i in range(4): cyl('body', (.30 + i * .02, -.18 + (i % 2) * .03, 1.17), (.30 + i * .02, -.17 + (i % 2) * .03, 1.235), .007, 'steel'); cyl('body', (.30 + i * .02, -.17 + (i % 2) * .03, 1.23), (.30 + i * .02, -.168 + (i % 2) * .03, 1.262), .0125, ('black', 'tail')[i == 0])
cyl('body', (0, .60, .96), (0, .37, 1.20), .030, 'black'); wc = Vector((0, .355, 1.215)); ax = Vector((0, -.23, .24)).normalized(); e1 = Vector((1, 0, 0)); e2 = ax.cross(e1)
pipe('body', [wc + (e1 * math.cos(t) + e2 * math.sin(t)) * .165 for t in [i * math.pi / 6 for i in range(12)]], .0145, 'black', True)
for t in (90, 210, 330): pipe('body', [wc - ax * .015, wc + (e1 * math.cos(math.radians(t)) + e2 * math.sin(math.radians(t))) * .16], .010, 'steel')
cyl('body', wc - ax * .02, wc + ax * .012, .036, 'black'); box('body', (.27, .56, 1.13), (.2, .025, .13), 'black', .01, -.35); box('body', (.27, .5475, 1.1335), (.176, .004, .104), 'screen', .001, -.35)
for x in (-.12, .12, .22): box('body', (x, .52, .56), (.07, .02, .11), 'black', .006, -.7)
# ---- wheels (own origins, so they can spin) ---------------------------
def wheel(name, x, y, r, w):
    s = 1 if x > 0 else -1; a, b = x - w / 2, x + w / 2; cyl(name, (a, y, r), (b, y, r), r, 'rubber', .032, 48)
    for i in range(28):
        t = i / 28 * 2 * math.pi
        for e in (-1, 1): o = box(name, (x + e * w * .24, 0, r - .004), (w * .42, .022, .016), 'rubber', .004); o.matrix_world = mathutils.Matrix.Translation((0, y, r)) @ mathutils.Matrix.Rotation(t + e * .06, 4, 'X')@ mathutils.Matrix.Translation((0, 0, 0));
    f = x + s * w / 2; cyl(name, (f - s * .02, y, r), (f + s * .006, y, r), r * .60, 'hub', .010, 40); cyl(name, (f, y, r), (f + s * .010, y, r), r * .47, 'graphite', .006, 40); cyl(name, (f, y, r), (f + s * .034, y, r), r * .22, 'hub', .010, 24)
    for i in range(6): t = i * math.pi / 3; p = (y + math.cos(t) * r * .35, r + math.sin(t) * r * .35); cyl(name, (f, *p), (f + s * .024, *p), .013, 'steel', .003, 6)
REAR = .40
for s, n in ((-1, 'L'), (1, 'R')): wheel('wheel_f' + n, s * .455, .46, .30, .20); wheel('wheel_r' + n, s * REAR, -.66, .235, .17)
# ---- mast -------------------------------------------------------------
def channel(part, x, y, z0, z1, m, w=.05, d=.12, t=.014):
    s = 1 if x > 0 else -1; box(part, (x, y, (z0 + z1) / 2), (t, d, z1 - z0), m, .003); [box(part, (x - s * w / 2, y + e * (d / 2 - t / 2), (z0 + z1) / 2), (w, t, z1 - z0), m, .003) for e in (-1, 1)]
for s in (-1, 1): channel('body', s * .37, .93, .07, 2.10, 'graphite'); channel('mast', s * .305, .93, .09, 2.06, 'steel', .045, .105); cyl('body', (s * .235, .885, .12), (s * .235, .885, 1.25), .032, 'graphite'); cyl('mast', (s * .235, .885, 1.0), (s * .235, .885, 2.0), .021, 'chrome'); box('mast', (s * .15, .93, 1.1), (.022, .012, 1.75), 'black', .002)
for z, y in ((.14, .87), (1.12, .86), (2.06, .87)): box('body', (0, y, z), (.74, .03, .10), 'graphite', .008)
for z in (.16, 2.0): box('mast', (0, .925, z), (.60, .035, .09), 'steel', .008)
for s in (-1, 1): cyl('mast', (s * .15 - .012, .93, 2.0), (s * .15 + .012, .93, 2.0), .042, 'steel'); cyl('body', (s * .40, .80, .52), (s * .40, .92, .72), .024, 'chrome')
for i in range(3): pipe('mast', [(-.06 + i * .03, .905, 1.9), (-.06 + i * .03, .95, 2.04), (-.06 + i * .03, .985, 1.8), (-.06 + i * .03, .98, 1.0), (-.06 + i * .03, .985, .62)], .008, 'black')
# ---- carriage and forks ----------------------------------------------
for z in (.16, .54): box('carriage', (0, 1.035, z), (.96, .035, .10), 'graphite', .008)
for x in (-.28, .28): box('carriage', (x, 1.025, .35), (.05, .05, .44), 'graphite', .006)
for x in (-.46, -.31, -.155, 0, .155, .31, .46): box('carriage', (x, 1.03, .90), (.022, .022, .66), 'graphite', .004)
for z in (.60, 1.23): box('carriage', (0, 1.03, z), (.945, .026, .035), 'graphite', .006)
for s in (-1, 1): solid('carriage', [(1.055, .62), (1.055, .045), (1.075, .035), (2.18, .035), (2.20, .040), (2.20, .047), (1.55, .075), (1.13, .080), (1.10, .11), (1.10, .62)], s * .25 - .055, s * .25 + .055, 'forks', .007, 3); box('carriage', (s * .25, 1.07, .625), (.1, .05, .05), 'forks', .008)
PIV = {'wheel_fL': (-.455, .46, .30), 'wheel_fR': (.455, .46, .30), 'wheel_rL': (-REAR, -.66, .235), 'wheel_rR': (REAR, -.66, .235)}  # each wheel turns about its own centre
tot = 0; bpy.context.view_layer.update()
for part, obs in PARTS.items():
    dg = bpy.context.evaluated_depsgraph_get(); bm = bmesh.new(); names = []; pv = Vector(PIV.get(part, (0, 0, 0)))
    for o in obs:  # bake modifiers and transforms so everything joins cleanly
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); me.transform(mathutils.Matrix.Translation(-pv) @ o.matrix_world); o.modifiers.clear(); o.data = me; o.matrix_world = mathutils.Matrix.Identity(4)
    with bpy.context.temp_override(active_object=obs[0], object=obs[0], selected_objects=obs, selected_editable_objects=obs): bpy.ops.object.join()
    o = obs[0]; o.name = o.data.name = part; o.location = pv; o.data.calc_loop_triangles(); tot += len(o.data.loop_triangles)
print('@@ forklift tris', tot, [o.name for o in sc.objects])
bpy.ops.wm.save_as_mainfile(filepath=ROOT + '/build/forklift.blend'); bpy.ops.export_scene.gltf(filepath=ROOT + '/build/forklift.glb', export_apply=True)
# ---- preview ----------------------------------------------------------
bpy.ops.mesh.primitive_plane_add(size=30); f = bpy.context.object; mat('floor', (.32, .32, .32), .5); f.data.materials.append(M['floor'])
for p, e, z in (((3, 3, 4), 260, 3), ((-4, 1, 3), 120, 3), ((0, -4, 4), 160, 3)):
    l = bpy.data.lights.new('l', 'AREA'); l.size = z; l.energy = e; o = bpy.data.objects.new('l', l); o.location = p; o.rotation_euler = (Vector((0, 0, .8)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
w = bpy.data.worlds.new('w'); sc.world = w; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.35, .37, .4, 1)
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPTIX'; sc.view_settings.view_transform = 'AgX'; sc.render.resolution_x, sc.render.resolution_y = 900, 760
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50
for n, e in (('front', (3.1, 4.3, 1.9)), ('rear', (-3.3, -3.9, 1.9))): cam.location = e; cam.rotation_euler = (Vector((0, .35, .95)) - Vector(e)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{ROOT}/build/fork_{n}.png'; bpy.ops.render.render(write_still=True)
