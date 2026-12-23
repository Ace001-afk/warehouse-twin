"""Pallet loads (two detail levels) and parcels for instancing. Saves web/full/loads.glb and loads.json.
Local axes: -x is the aisle face, y runs along the aisle, origin on the floor under the pallet centre."""
import os, sys, json, bpy
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_aisle.py'); src = open(P, encoding='utf-8').read(); __file__ = P
exec(compile(src[:src.index("R_ = Geo('racks'")], P, 'exec'))
class Low(Geo):  # same arrangement, plain boxes, labels only
    def box(s, c, size, mat, bev=0, R=None, col=(1, 1, 1), skip=()):
        s.rng.random((3, 2)); h = np.asarray(size, float) / 2; c = np.asarray(c, float); R = np.eye(3) if R is None else R
        if mat == 'pallet' and size[2] < .03 and c[2] < .05: return
        for a in range(3):
            u, v = [(1, 2), (2, 0), (0, 1)][a]
            for sg in (-1, 1):
                if (a == 2 and sg < 0): continue
                n = np.zeros(3); n[a] = sg * h[a]; U = np.zeros(3); V = np.zeros(3); U[u] = 2 * h[u]; V[v] = 2 * h[v]; o = n.copy(); o[u] = -h[u]; o[v] = -h[v]
                if sg < 0: o, U = o + U, -U
                t = 1.2; Geo.quad(s, R @ o + c, R @ U, R @ V, mat, (0, 0, 2 * h[u] / t, 2 * h[v] / t), col)
    def quad(s, p, U, V, mat, *a, **k):
        if mat == 'atlas': super().quad(p, U, V, mat, *a, **k)
count = [0]; carton0 = carton
def carton(*a, **k): count[0] += 1; carton0(*a, **k)
meta, seed, want = [], 0, {'carton': 13, 'crate': 3, 'tote': 2}
def make(cls, name, seed):
    global rng
    rng = np.random.default_rng(seed); count[0] = 0; g = cls(name, rng); load(g, 0, 0, 0, 1, 1.44, True); return g
while sum(want.values()):
    seed += 1; g = make(Geo, 'x', seed)
    if not g.v: continue
    kind = 'crate' if 'plywood' in g.mats else 'tote' if 'tote' in g.mats else 'carton'; top = max(v[:, 2].max() for v in g.v)
    if not want[kind] or (kind == 'carton' and (top < .95 and want[kind] % 5 or count[0] < 4)): continue
    want[kind] -= 1; i = len(meta); n = count[0] if kind == 'carton' else 1 if kind == 'crate' else sum(1 for v in g.v if abs(np.ptp(v[:, 2]) - .3) < .001 and np.ptp(v[:, 0]) > .3)
    meta.append({'kind': kind, 'n': int(n), 'h': round(float(top), 2)}); g.name = f'load{i}_hi'; g.build(1024, MATS); make(Low, f'load{i}_lo', seed).build(1024, MATS)
rng = np.random.default_rng(5); PAR = []
for i, (sx, sy, h) in enumerate(((.42, .56, .40), (.38, .48, .32), (.50, .62, .46))):  # x is the travel direction on belts
    g = Geo(f'parcel{i}', rng); carton0(g, (0, 0, h / 2), (sx, sy, h), 1, 0, TONES[i], True, i); q = .15; g.quad((-.1, -.02, h + .0012), (q, 0, 0), (0, q, 0), 'atlas', cell(i, 0)); g.build(1024, MATS); PAR.append((sx, sy, h))
g = Geo('parcel3', rng); g.box((0, 0, .15), (.42, .55, .3), 'tote', .012); g.box((0, 0, .285), (.455, .58, .045), 'tote', .008); [g.box((0, q, .14), (.43, .02, .24), 'tote', .004) for q in (-.12, .12)]; g.quad((-.05, -.05, .3085), (.1, 0, 0), (0, .1, 0), 'atlas', cell(0, 0)); g.build(1024, MATS); PAR.append((.455, .58, .31))
g = Geo('parcel4', rng); g.box((0, 0, .06), (.36, .46, .12), 'white', .045); g.quad((-.08, -.02, .1206), (.15, 0, 0), (0, .15, 0), 'atlas', cell(2, 0)); g.build(1024, MATS); PAR.append((.36, .46, .12))
for o in sc.objects: o.data.uv_layers.remove(o.data.uv_layers['UV1']); o.select_set(True)
for m in MATS.values(): m.node_tree.nodes.clear()
W = ROOT + '/web/full/'; os.makedirs(W, exist_ok=True); bpy.ops.export_scene.gltf(filepath=W + 'loads.glb', use_selection=True, export_image_format='NONE', export_vertex_color='ACTIVE', export_draco_mesh_compression_enable=True, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=14)
json.dump({'loads': meta, 'parcels': PAR}, open(W + 'loads.json', 'w')); print('@@', meta); print('@@ KB', os.path.getsize(W + 'loads.glb') // 1000)
