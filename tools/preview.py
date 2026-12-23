"""Renders finished GLB models on a plain floor. blender -b --factory-startup -P tools/preview.py -- <folder> <unit,unit> <output folder> [hi|lo] [turn]"""
import bpy, sys, math, numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; tag = a[3] if len(a) > 3 else 'hi'; turn = math.radians(float(a[4]) if len(a) > 4 else -122)
for u in a[1].split(','):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; bpy.ops.import_scene.gltf(filepath=f'{a[0]}/{u}.glb'); obs = [o for o in sc.objects if o.type == 'MESH']; pts = []
    for o in obs:
        if not o.name.endswith(tag): o.hide_render = True
        else: pts += [o.matrix_world @ v.co for v in o.data.vertices]
    P = np.array(pts); lo, hi = P.min(0), P.max(0); c = Vector((lo + hi) / 2); s = float(np.linalg.norm(hi - lo))
    bpy.ops.mesh.primitive_plane_add(size=60); f = bpy.data.materials.new('f'); f.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.32, .32, .31, 1); f.node_tree.nodes['Principled BSDF'].inputs[2].default_value = .5; bpy.context.object.data.materials.append(f)
    w = sc.world = bpy.data.worlds.new('w'); w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .60, .68, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .45
    for q, e, z in ((-1.9, 1, 1.5), (.6, .45, 1.2)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = 130 * s * s * e; l.size = s * 1.2; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = c + Vector((math.cos(q) * s * 1.6, math.sin(q) * s * 1.6, s * z)); o.rotation_euler = (c - o.location).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.cameras.new('c'); cam.lens = 60; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = c + Vector((math.cos(turn), math.sin(turn), .42)) * s * 1.75; co.rotation_euler = (c - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); sc.cycles.device = 'GPU'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.render.resolution_x = sc.render.resolution_y = 860; sc.view_settings.view_transform = 'AgX'; sc.render.image_settings.file_format = 'JPEG'; sc.render.filepath = f'{a[2]}/{u}_{tag}.jpg'; bpy.ops.render.render(write_still=True); print('@@ shot', u, flush=True)
