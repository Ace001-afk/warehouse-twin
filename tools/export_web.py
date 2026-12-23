"""Web assets from build/aisle.blend: geometry (Draco), reflection panoramas and colour-matched texture maps.
blender -b build/aisle.blend --factory-startup -P tools/export_web.py -- <geo|env|tex>"""
import bpy, sys, os, numpy as np
job = sys.argv[sys.argv.index('--') + 1]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W = ROOT + '/web'; sc = bpy.context.scene; T = ROOT + '/assets_src/textures'
os.makedirs(W + '/tex', exist_ok=True)
kb = lambda p: print('@@', os.path.relpath(p, W), round(os.path.getsize(p) / 1e6, 2), 'MB')
STATIC = ['room', 'racks', 'goods_left', 'goods_right', 'goods_outer', 'racks_outer']
if job == 'geo':
    for m in bpy.data.materials:  # names only: the viewer owns the materials
        if m.name in ('concrete', 'wall', 'plywood', 'pallet', 'cardboard', 'print', 'atlas', 'holes', 'rack_blue', 'rack_orange', 'yellow'): m.node_tree.nodes.clear()
    props = [o for o in bpy.data.objects if o.name.startswith('prop_')]
    def sel(obs):
        for o in bpy.context.selected_objects: o.select_set(False)
        for o in obs: o.select_set(True); bpy.context.view_layer.objects.active = o
    draco = dict(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=15, export_draco_normal_quantization=10, export_draco_texcoord_quantization=15, export_draco_color_quantization=8)
    sel([bpy.data.objects[n] for n in STATIC]); bpy.ops.export_scene.gltf(filepath=W + '/aisle.glb', use_selection=True, export_image_format='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False, **draco); kb(W + '/aisle.glb')
    for i in bpy.data.images:
        if i.size[0] == 4096 and '/models/' in bpy.path.abspath(i.filepath).replace('\\', '/'): i.scale(2048, 2048) if 'diff' in i.name or True else 0; i.pack()
    sel([c for p in props for c in [p] + list(p.children_recursive)]); bpy.ops.export_scene.gltf(filepath=W + '/props.glb', use_selection=True, export_image_format='WEBP', export_image_quality=88, **draco); kb(W + '/props.glb')
if job == 'full':
    for m in bpy.data.materials:
        if m.name in ('concrete', 'wall', 'plywood', 'pallet', 'cardboard', 'print', 'atlas', 'holes', 'rack_blue', 'rack_orange', 'yellow', 'asphalt'): m.node_tree.nodes.clear()
    def sel(obs):
        for o in bpy.context.selected_objects: o.select_set(False)
        for o in obs: o.select_set(True); bpy.context.view_layer.objects.active = o
    draco = dict(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=16, export_draco_normal_quantization=10, export_draco_texcoord_quantization=15, export_draco_color_quantization=8); os.makedirs(W + '/full', exist_ok=True)
    sel([bpy.data.objects[n] for n in ('racks_a', 'racks_b', 'floor', 'shell', 'roof', 'line', 'yard')]); bpy.ops.export_scene.gltf(filepath=W + '/full/site.glb', use_selection=True, export_image_format='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False, **draco); kb(W + '/full/site.glb')
    for i in bpy.data.images:
        if i.size[0] == 4096 and '/models/' in bpy.path.abspath(i.filepath).replace('\\', '/'): i.scale(1024, 1024); i.pack()
    sel([c for p in bpy.data.objects if p.name.startswith('prop_') for c in [p] + list(p.children_recursive)]); bpy.ops.export_scene.gltf(filepath=W + '/full/props.glb', use_selection=True, export_image_format='WEBP', export_image_quality=88, **draco); kb(W + '/full/props.glb')
if job == 'env':
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'GPU'; c.samples = 256; c.use_denoising = True; c.denoiser = 'OPTIX'; sc.render.resolution_x, sc.render.resolution_y = 2048, 1024; sc.view_settings.view_transform = 'Raw'
    cam = bpy.data.objects.new('pano', bpy.data.cameras.new('pano')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'PANO'; cam.data.panorama_type = 'EQUIRECTANGULAR'; cam.rotation_euler = (np.pi / 2, 0, 0)
    sc.render.image_settings.file_format = 'HDR'
    for n, l in (('aisle', (0, 13, 1.8)), ('dock', (0, 30.5, 2.0))): cam.location = l; sc.render.filepath = f'{W}/env_{n}.hdr'; bpy.ops.render.render(write_still=True); kb(sc.render.filepath)
if job == 'tex':
    def load(p): i = bpy.data.images.load(p); i.colorspace_settings.name = 'Non-Color'; a = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(a); return a.reshape(i.size[1], i.size[0], 4)
    def save(a, n, size, q=88):
        while a.shape[0] > size: a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
        i = bpy.data.images.new(n, a.shape[1], a.shape[0], alpha=bool(a[..., 3].min() < 1)); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(a.astype(np.float32).ravel()); i.filepath_raw = f'{W}/tex/{n}.webp'; i.file_format = 'WEBP'; i.save(quality=q); kb(i.filepath_raw)
    ph = lambda i: {k: f'{T}/{i}/{k}.jpg' for k in ('diff', 'nor', 'rough')}; cb = f'{T}/Cardboard004/Cardboard004_4K-JPG_'
    SETS = {'concrete': (ph('concrete_floor_worn_001'), .6, 4096), 'wall': (ph('box_profile_metal_sheet'), 0, 2048), 'plywood': (ph('plywood'), .95, 2048), 'cardboard': ({'diff': cb + 'Color.jpg', 'nor': cb + 'NormalGL.jpg', 'rough': cb + 'Roughness.jpg'}, .62, 4096), 'asphalt': (ph('asphalt_04'), .5, 2048), 'paint': (dict(ph('blue_metal_plate'), diff=None), 1, 2048)}
    only = sys.argv[-1]
    for n, (m, sat, size) in SETS.items():
        if n != only: continue
        if m['diff']:
            a = load(m['diff']); l = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)[..., :3]; v = l.max(-1, keepdims=True); l = v - (v - l) * sat; a[..., :3] = np.where(l <= .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055); save(a, n + '_diff', size)
        save(load(m['nor']), n + '_nor', size, 92); save(load(m['rough']), n + '_rough', 2048, 85)
    for n in ('atlas', 'holes') if only == 'paint' else (): save(load(f'{ROOT}/assets_src/{n}.png'), n, 2048, 95)
