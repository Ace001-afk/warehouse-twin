"""Preview renders. blender -b build/aisle.blend -P tools/shots.py -- <samples> <shot,...>"""
import bpy, sys, os, mathutils
a = sys.argv[sys.argv.index('--') + 1:]; sc = bpy.context.scene; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'GPU'; c.samples = int(a[0]); c.use_adaptive_sampling = True; c.use_denoising = True; c.denoiser = 'OPTIX'; c.sample_clamp_indirect = 8; c.max_bounces = 8
sc.render.resolution_x, sc.render.resolution_y = 1280, 720; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
SHOTS = {'aisle': ((.35, -1.2, 1.7), (-.1, 14, 1.9), 26), 'dock': ((-6.5, 25.2, 2.3), (3.2, 37, 1.2), 24), 'close': ((-.7, 6.3, 1.5), (1.9, 8.4, 1.25), 35), 'high': ((-3.2, -3.5, 7.4), (1.5, 14, 1.5), 24), 'lift': ((-1.6, 24.9, 1.75), (.9, 28.2, 1.1), 32)}
SHOTS.update({'sort': ((-16, 1.5, 3.4), (8, -11, .8), 24), 'docks': ((-3, -13.2, 2.4), (14, -22, 1.0), 24), 'racks': ((23, 2.2, 2.2), (4, 13, 2.6), 24), 'over': ((-46, -66, 44), (0, -6, 0), 32)})
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
for n in a[1].split(','):
    if 'roof' in bpy.data.objects: bpy.data.objects['roof'].hide_render = n == 'over'
    e, t, f = SHOTS[n]; cam.location = e; cam.data.lens = f; cam.rotation_euler = (mathutils.Vector(t) - mathutils.Vector(e)).to_track_quat('-Z', 'Y').to_euler(); cam.data.clip_start = .05
    sc.render.filepath = f'{ROOT}/build/shot_{n}.png'; bpy.ops.render.render(write_still=True); print('@@ shot', n)
