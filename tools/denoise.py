"""Denoise the raw bakes with OpenImageDenoise and encode them for the web. blender -b --factory-startup -P tools/denoise.py -- <object>_<day|night>"""
import bpy, sys, os, numpy as np
n = sys.argv[-1]; R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RANGE = 3.0 if n.endswith('_night') else {'racks_a': 4, 'racks_b': 4, 'line': 6, 'slots': 4, 'roof': 6, 'probe': 6}.get(n[:-4], 8)  # keep in step with src/look.js
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; a = np.minimum(np.load(f'{R}/build/lm_{n}.npy').astype(np.float32), RANGE * 1.5); S = a.shape[0]
im = bpy.data.images.new('in', S, S, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.dstack([a, np.ones((S, S), np.float32)]).ravel()); im.update()
m = bpy.data.materials.new('m'); nt = m.node_tree; nt.nodes.clear(); t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; t.interpolation = 'Closest'; e = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(t.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0])
bpy.ops.mesh.primitive_plane_add(size=1); bpy.context.object.data.materials.append(m); c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 1; k = bpy.data.objects.new('c', c); k.location.z = 1; sc.collection.objects.link(k); sc.camera = k
sc.render.engine = 'CYCLES'; sc.cycles.samples = 1; sc.cycles.pixel_filter_type = 'BOX'; sc.cycles.filter_width = .01; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.denoising_input_passes = 'RGB'; sc.render.resolution_x = sc.render.resolution_y = S
sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '16'; sc.render.filepath = f'{R}/build/dn_{n}.exr'; bpy.ops.render.render(write_still=True)
i = bpy.data.images.load(sc.render.filepath); i.colorspace_settings.name = 'Non-Color'; b = np.empty(S * S * 4, np.float32); i.pixels.foreach_get(b); b = b.reshape(S, S, 4)
print('@@', n, 'mean', float(a.mean()), '->', float(b[..., :3].mean())); b[..., :3] = np.clip(b[..., :3] / RANGE, 0, 1) ** (1 / 2.2); b[..., 3] = 1
q = bpy.data.images.new('out', S, S, alpha=False); q.colorspace_settings.name = 'Non-Color'; q.pixels.foreach_set(b.ravel()); q.filepath_raw = f'{R}/web/lm/{n}.webp'; q.file_format = 'WEBP'; q.save(quality=96); print('@@ MB', os.path.getsize(q.filepath_raw) / 1e6)
os.remove(f'{R}/build/lm_{n}.npy'); i.user_clear(); bpy.data.images.remove(i); os.remove(sc.render.filepath)  # the raw maps are large
