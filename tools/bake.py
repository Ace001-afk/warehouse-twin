"""Bakes raw lightmaps. blender -b build/full.blend --factory-startup -P tools/bake.py -- <object,object,...> <samples> <day|night>
Output: build/lm_<object>_<mode>.npy; tools/denoise.py turns it into web/lm/*.webp"""
import bpy, sys, os, time, numpy as np
names, spp, mode = sys.argv[sys.argv.index('--') + 1:][:3]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sc = bpy.context.scene
RES = {'roof': 2048, 'yard': 2048, 'probe': 512}
for o in sc.objects:  # night: no sun or sky, yard lamps on
    if o.type == 'LIGHT' and (o.data.type == 'SUN' or o.location.z < 7.5): o.hide_render = (mode == 'night') == (o.data.type == 'SUN')
if mode == 'night': bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.10, .16, .34, 1); bg.inputs[1].default_value = .05
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'GPU'; c.samples = int(spp); c.use_adaptive_sampling = False; c.max_bounces = 5; c.diffuse_bounces = 4; c.sample_clamp_indirect = 6; c.caustics_reflective = False; c.caustics_refractive = False
DECALS = {'tape', 'atlas', 'line', 'joint', 'holes'}
for m in bpy.data.materials:
    if not m.node_tree: continue
    nt = m.node_tree; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: continue
    b.inputs['Metallic'].default_value = 0  # metals have no diffuse pass
    if m.name in DECALS or m.name == 'print':  # decals must not shade the surface they sit on
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); mx = nt.nodes.new('ShaderNodeMixShader'); tr = nt.nodes.new('ShaderNodeBsdfTransparent')
        if m.name == 'print': mx.inputs[0].default_value = 1
        else: g = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(g.outputs['Backfacing'], mx.inputs[0])
        nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs['Surface'])
for name in names.split(','):
    R = RES.get(name, 4096); ob = bpy.data.objects[name]; img = bpy.data.images.new('LM', R, R, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; made = []
    for s in ob.material_slots: nt = s.material.node_tree; n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; nt.nodes.active = n; made.append((nt, n))
    ob.visible_camera = True; ob.data.uv_layers['UV1'].active = True
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; t = time.time()
    r = bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=3, margin_type='EXTEND', uv_layer='UV1', use_clear=True); a = np.empty(R * R * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(-1, 4)
    np.save(f'{ROOT}/build/lm_{name}_{mode}.npy', a[:, :3].reshape(R, R, 3).astype(np.float16)); lit = a[a[:, 3] > 0, :3]
    print('@@ baked', name, mode, r, f'{time.time() - t:.0f}s mean {lit.mean():.3f} p50 {np.percentile(lit, 50):.2f} p99 {np.percentile(lit, 99):.2f} p99.9 {np.percentile(lit, 99.9):.2f}', flush=True)
    for nt, n in made: nt.nodes.remove(n)
    bpy.data.images.remove(img)
