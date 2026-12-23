"""Reflection panoramas. blender -b build/full.blend --factory-startup -P tools/env_full.py -- <day|night>"""
import bpy, sys, os, math
mode = sys.argv[-1]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sc = bpy.context.scene
for o in sc.objects:
    if o.type == 'LIGHT' and (o.data.type == 'SUN' or o.location.z < 7.5): o.hide_render = (mode == 'night') == (o.data.type == 'SUN')
if mode == 'night': bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.10, .16, .34, 1); bg.inputs[1].default_value = .05
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'GPU'; c.samples = 200; c.use_denoising = True; c.denoiser = 'OPTIX'; sc.render.resolution_x, sc.render.resolution_y = 1024, 512; sc.view_settings.view_transform = 'Raw'
cam = bpy.data.objects.new('pano', bpy.data.cameras.new('pano')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'PANO'; cam.data.panorama_type = 'EQUIRECTANGULAR'; cam.rotation_euler = (math.pi / 2, 0, 0)
sc.render.image_settings.file_format = 'HDR'; os.makedirs(ROOT + '/web/full', exist_ok=True)
for n, l in (('aisle', (0, 14.6, 1.9)), ('hall', (3, -4.6, 2.4)), ('yard', (10, -36, 1.4))):
    cam.location = l; sc.render.filepath = f'{ROOT}/web/full/env_{n}_{mode}.hdr'; bpy.ops.render.render(write_still=True); print('@@ env', n, mode, os.path.getsize(sc.render.filepath) // 1000, 'KB')
