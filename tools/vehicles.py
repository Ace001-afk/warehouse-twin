"""Box truck and pallet robot, built with the helpers in forklift.py. Forward = +y. Truck origin: rear of the body, ground level."""
import os, sys
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'forklift.py'); src = open(F, encoding='utf-8').read(); __file__ = F; which = sys.argv[-1]
cut = lambda a, b: src[src.index(a):src.index(b)]
exec(compile(src[:src.index('# ---- body')], F, 'exec'))
exec(compile(cut('def wheel(', "for s, n in ((-1, 'L')"), F, 'exec'))
mat('blue', (.018, .085, .30), .30, coat=.6); mat('panel', (.80, .81, .81), .36, coat=.2); mat('glass', (.012, .016, .019), .05, coat=1); mat('cyan', (.05, .55, 1), .3, em=5); mat('stripe', (.9, .9, .9), .35)
PIV = {}
if which == 'truck':
    B = 'truck'
    # chassis, tanks, skirts
    for s in (-1, 1): box(B, (s * .42, 5.4, .86), (.09, 10.6, .24), 'graphite', .01); cyl(B, (s * .78, 5.0, .72), (s * .78, 6.1, .72), .27, 'chrome', .03) if s > 0 else box(B, (s * .82, 5.6, .70), (.5, 1.1, .5), 'graphite', .04)
    for s in (-1, 1): solid(B, [(4.05, .42), (8.45, .42), (8.45, 1.02), (4.05, 1.02)], *sorted((s * 1.19, s * 1.225)), 'panel', .012); box(B, (s * 1.0, 2.55, 1.02), (.42, 2.7, .03), 'black', .01)
    # body with ribs, frame, rear doors
    for s in (-1, 1): box(B, (s * 1.215, 4.3, 2.40), (.05, 8.6, 2.62), 'panel', .015)
    box(B, (0, 4.3, 3.685), (2.48, 8.6, .05), 'panel', .015); box(B, (0, 4.3, 1.075), (2.44, 8.6, .05), 'graphite', .008); box(B, (0, 8.57, 2.40), (2.44, .05, 2.6), 'panel', .01)
    for s in (-1, 1):
        for y in [.35 + i * .564 for i in range(15)]: box(B, (s * 1.243, y, 2.42), (.012, .035, 2.40), 'panel', .004)
        box(B, (s * 1.245, 4.3, 1.14), (.03, 8.62, .10), 'graphite', .008); box(B, (s * 1.245, 4.3, 3.68), (.03, 8.62, .08), 'graphite', .008); box(B, (s * 1.252, 4.3, 1.42), (.006, 8.5, .22), 'blue', .001)
        for y in (.9, 3.4, 5.9, 8.3): box(B, (s * 1.262, y, 1.14), (.008, .10, .04), 'amber', .002)
        box('doors', (s * .605, -.012, 2.40), (1.17, .03, 2.44), 'panel', .012); [cyl('doors', (s * e, -.045, 1.24), (s * e, -.045, 3.56), .016, 'chrome') for e in (.18, .42)]; [box('doors', (s * 1.18, -.03, z), (.09, .03, .14), 'graphite', .006) for z in (1.45, 2.1, 2.75, 3.4)]
        box(B, (s * .95, -.03, .98), (.44, .06, .14), 'black', .01); [box(B, (s * (.80 + i * .15), -.064, .98), (.12, .014, .09), m, .006) for i, m in enumerate(('white', 'tail', 'amber'))]
        for y in (1.95, 3.25): solid(B, arc(y, .5, .57, 160, 20, 12) + arc(y, .5, .545, 20, 160, 12), *sorted((s * .86, s * 1.2)), 'black', .004, 2)
    box(B, (0, -.02, .62), (2.2, .09, .12), 'graphite', .01); box(B, (0, -.07, .98), (.5, .01, .11), 'white', .004)
    # cab
    ar = arc(10.05, .5, .63, 172, 8, 16)
    solid(B, [(8.98, .62)] + ar + [(11.18, .62), (11.26, .80), (11.26, 1.62), (11.21, 1.78), (10.86, 2.98), (10.66, 3.16), (9.05, 3.22), (8.98, 3.14)], -1.22, 1.22, 'blue', .075, 6)
    solid(B, [(9.0, 3.16), (10.62, 3.16), (10.30, 3.42), (9.0, 3.72)], -1.12, 1.12, 'blue', .07, 5)
    solid(B, [(11.228, 1.80), (10.90, 2.90), (10.872, 2.89), (11.20, 1.79)], -1.07, 1.07, 'glass', .012, 3)
    for s in (-1, 1):
        x0, x1 = sorted((s * 1.205, s * 1.226)); solid(B, [(9.62, 1.82), (11.02, 1.82), (10.74, 2.82), (9.62, 2.86)], x0, x1, 'glass', .012); solid(B, [(9.12, 2.0), (9.46, 2.0), (9.46, 2.84), (9.12, 2.86)], x0, x1, 'glass', .012)
        for y in (9.55, 11.08): box(B, (s * 1.2215, y, 1.78), (.004, .008, 1.9), 'black', 0)
        box(B, (s * 1.232, 9.72, 1.62), (.03, .2, .04), 'black', .01); [box(B, (s * 1.12, 9.24, h), (.26, .36, .035), 'black', .008) for h in (.55, .86)]
        pipe(B, [(s * 1.2, 11.0, 2.78), (s * 1.40, 11.08, 2.74), (s * 1.44, 11.08, 2.45)], .016, 'black'); box(B, (s * 1.44, 11.07, 2.32), (.22, .09, .46), 'black', .03, seg=4); box(B, (s * 1.44, 11.02, 2.32), (.18, .006, .40), 'chrome', .004)
        solid(B, [(11.24, .98), (11.285, .99), (11.285, 1.20), (11.24, 1.22)], *sorted((s * .74, s * 1.14)), 'black', .012); [cyl(B, (s * x, 11.27, 1.095), (s * x, 11.296, 1.095), .078, 'lens') for x in (.84, 1.03)]; box(B, (s * 1.0, 11.292, .74), (.26, .02, .08), 'lens', .01); box(B, (s * .9, 10.9, 3.24), (.07, .05, .05), 'amber', .01)
        box(B, (s * .55, 11.0, 2.02), (.50, .012, .014), 'black', .003, .3)
    solid(B, [(11.05, .42), (11.34, .44), (11.37, .60), (11.35, .90), (11.05, .92)], -1.23, 1.23, 'graphite', .05, 5)
    for i in range(6): box(B, (0, 11.275, 1.02 + i * .10), (1.34 if i < 3 else 1.9, .022, .055), 'black', .008)
    box(B, (0, 11.272, 1.66), (.34, .018, .07), 'chrome', .008); solid(B, [(10.86, 2.99), (11.18, 2.90), (11.18, 2.93), (10.86, 3.05)], -1.05, 1.05, 'black', .008)
    cyl(B, (-.95, 8.80, .9), (-.95, 8.80, 3.3), .06, 'chrome', .01)
    for y in (1.95, 3.25):
        for s, n in ((-1, 'L'), (1, 'R')): wheel(B, s * 1.02, y, .5, .36)
    for s, n in ((-1, 'L'), (1, 'R')): wheel(B, s * 1.05, 10.05, .5, .30)
else:
    B = 'amr'; prof = [(-.58, .07), (.58, .07), (.62, .12), (.62, .20), (.57, .255), (-.57, .255), (-.62, .20), (-.62, .12)]
    solid(B, prof, -.40, .40, 'panel', .03, 5); box(B, (0, 0, .10), (.83, 1.27, .07), 'black', .03, seg=4); box(B, (0, 0, .272), (.62, .95, .03), 'graphite', .01); [box(B, (0, y, .29), (.6, .10, .012), 'black', .004) for y in (-.35, 0, .35)]
    for s in (-1, 1): box(B, (0, s * .634, .175), (.5, .008, .016), 'cyan', .002); box(B, (s * .403, 0, .175), (.006, .9, .014), 'cyan', .002); cyl(B, (s * .30, s * .52, .235), (s * .30, s * .52, .30), .045, 'black', .006); cyl(B, (s * .33, 0, .075), (s * .38, 0, .075), .075, 'rubber', .01)
    box(B, (.28, -.5, .262), (.06, .06, .03), 'tail', .01); box(B, (-.24, .5, .262), (.16, .09, .01), 'screen', .002)
exec(compile(cut('tot = 0; bpy.context', "print('@@ forklift tris'"), F, 'exec')); print('@@', which, 'tris', tot)
os.makedirs(ROOT + '/web/full', exist_ok=True)
bpy.ops.export_scene.gltf(filepath=f'{ROOT}/web/full/{which}.glb', export_apply=True, export_draco_mesh_compression_enable=True, export_draco_position_quantization=15); print('@@ KB', os.path.getsize(f'{ROOT}/web/full/{which}.glb') // 1000)
tail = cut('# ---- preview', "for n, e in (('front'"); exec(compile(tail, F, 'exec'))
e, t = ((8.5, 19.5, 3.4), (0, 6.2, 1.6)) if which == 'truck' else ((1.3, 1.9, 1.0), (0, 0, .15))
for l in [o for o in sc.objects if o.type == 'LIGHT']: l.location *= (3 if which == 'truck' else 1); l.data.energy *= (12 if which == 'truck' else .5); l.data.size *= (2 if which == 'truck' else 1)
cam.location = e; cam.data.lens = 42; cam.rotation_euler = (Vector(t) - Vector(e)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{ROOT}/build/{which}.png'; bpy.ops.render.render(write_still=True)
