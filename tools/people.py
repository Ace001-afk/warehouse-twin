"""Builds the workers for the web page: real body shapes, simulated work clothes, helmet, gloves and boots.
Bodies, skeleton and weights come from MakeHuman (MPFB2), which its authors released under CC0.
  python people.py <folder with mpfb2 data> <out folder> <character>
Needs: pip install bpy scipy pillow. Coordinates here are those of the page: x right, y up, z forward, metres."""
import bpy, bmesh, gzip, json, math, sys, numpy as np
from pathlib import Path
from mathutils.bvhtree import BVHTree
DATA, OUT, WHO = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
rng = np.random.default_rng(5)
YOUNG, OLD = 'young', 'old'
# body: shares of the shapes that make it. face: small changes on top.
WHOS = {
    'man1': dict(sex='male', old=.12, build=[('averagemuscle-averageweight', 1)], race=dict(caucasian=.45, african=.35, asian=.2), tall=1.78, face={'nose/nose-hump-incr': .3, 'nose/nose-width2-decr': .25, 'chin/chin-width-incr': .2, 'mouth/mouth-scale-vert-decr': .3, 'cheek/*-cheek-bones-incr': .3}, hair='short', beard=0),
    'man2': dict(sex='male', old=.55, build=[('averagemuscle-averageweight', .45), ('averagemuscle-maxweight', .55)], race=dict(caucasian=.55, african=.15, asian=.3), tall=1.74, face={'head/head-square': .55, 'nose/nose-scale-horiz-incr': .35, 'cheek/*-cheek-volume-incr': .5, 'mouth/mouth-scale-vert-decr': .45, 'chin/chin-jaw-drop-incr': .2}, hair='short', beard=1),
    'woman1': dict(sex='female', old=.1, build=[('averagemuscle-averageweight', 1)], race=dict(caucasian=.35, african=.4, asian=.25), tall=1.68, face={'head/head-oval': .6, 'chin/chin-width-decr': .5, 'nose/nose-scale-horiz-decr': .45, 'nose/nose-scale-vert-decr': .2, 'eyes/*-eye-scale-incr': .35, 'eyes/*-eye-height2-incr': .25, 'mouth/mouth-lowerlip-volume-incr': .2}, hair='bun', beard=0),
    'woman2': dict(sex='female', old=.35, build=[('averagemuscle-averageweight', .75), ('averagemuscle-maxweight', .25)], race=dict(caucasian=.4, african=.1, asian=.5), tall=1.64, face={'head/head-round': .6, 'chin/chin-width-decr': .5, 'nose/nose-scale-horiz-decr': .45, 'nose/nose-scale-vert-decr': .2, 'eyes/*-eye-scale-incr': .35, 'eyes/*-eye-height2-incr': .25, 'cheek/*-cheek-volume-incr': .4, 'mouth/mouth-angles-up': .3}, hair='bun', beard=0),
}
C = WHOS[WHO]

# ---- the body
def read_obj():
    v, vt, groups, g = [], [], {}, None
    for l in open(DATA / '3dobjs/base.obj'):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '): g = l[2:].strip()
        elif l.startswith('f '): groups.setdefault(g, []).append([tuple(int(q) - 1 for q in p.split('/')[:2]) for p in l.split()[1:]])
    return np.array(v), np.array(vt), groups
V, VT, G = read_obj()
def target(name, k):
    if not k: return
    for l in gzip.open(DATA / f'targets/{name}.target.gz', 'rt'):
        if l[0] in '#\n': continue
        i, x, y, z = l.split(); V[int(i)] += k * np.array([float(x), float(y), float(z)])
for age, a in ((YOUNG, 1 - C['old']), (OLD, C['old'])):
    for b, k in C['build']: target(f"macrodetails/universal-{C['sex']}-{age}-{b}", a * k)
    for r, k in C['race'].items(): target(f"macrodetails/{r}-{C['sex']}-{age}", a * k)
for n, k in C['face'].items():
    for q in (n.replace('*', 'l'), n.replace('*', 'r')) if '*' in n else (n,): target(q, k)
body = np.unique([i for f in G['body'] for i, _ in f]); floor = V[body, 1].min(); k = C['tall'] / (V[body, 1].max() - floor); V = (V - [0, floor, 0]) * k
rig = json.load(open(DATA / 'rigs/standard/rig.game_engine.json')); wts = json.load(open(DATA / 'rigs/standard/weights.game_engine.json'))['weights']
groups = json.load(open(DATA / 'mesh_metadata/basemesh_vertex_groups.json'))
def end(e):
    if e['strategy'] == 'CUBE': a, b = groups[e['cube_name']][0]; return V[a:b + 1].mean(0)
    if e['strategy'] == 'MEAN': return V[e['vertex_indices']].mean(0)
    return V[e['vertex_index']]
BONES = [b for b in rig if b != 'Root']; HEAD = {b: end(rig[b]['head']) for b in BONES}; TAIL = {b: end(rig[b]['tail']) for b in BONES}; PARENT = {b: rig[b]['parent'] for b in BONES}
W = np.zeros((len(V), len(BONES)))
for j, b in enumerate(BONES):
    for i, w in wts.get(b, []): W[i, j] = w
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

def rot(a, b):  # the shortest turn from one direction to another
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v, c = np.cross(a, b), a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def turn(axis, deg):
    a = np.asarray(axis, float) / np.linalg.norm(axis); t = math.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K
ORDER = []
def visit(p):
    for b in BONES:
        if PARENT[b] == p: ORDER.append(b); visit(b)
visit('Root'); visit('') if not ORDER else None
def pose(t):  # t: 0 as modelled, arms out; 1 standing relaxed. Gives turn and place of every bone.
    R, P = {}, {}
    for b in ORDER:
        p = PARENT[b]; Rp = R.get(p, np.eye(3)); P[b] = P[p] + Rp @ (HEAD[b] - HEAD[p]) if p in P else HEAD[b].copy(); d = TAIL[b] - HEAD[b]; s = 1 if b.endswith('_l') else -1; n, want = b[:-2], None
        if n == 'upperarm': want = [.2 * s, -.98, -.02]
        if n == 'lowerarm': want = [.05 * s, -.97, .24]
        if n == 'thigh': want = [.035 * s, -1, .02]
        if n == 'calf': want = [.02 * s, -1, -.05]
        if want is not None: cur = Rp @ d; R[b] = rot(cur, cur / np.linalg.norm(cur) * (1 - t) + np.array(want) / np.linalg.norm(want) * t) @ Rp
        elif n == 'foot': R[b] = np.eye(3)
        elif n[:-3] in ('index', 'middle', 'ring', 'pinky'): kn = HEAD[f'pinky_01_{b[-1]}'] - HEAD[f'index_01_{b[-1]}']; R[b] = Rp @ turn(kn, s * t * {'01': 24, '02': 34, '03': 22}[n[-2:]])
        else: R[b] = Rp
    return R, P
def posed(X, w, t):
    R, P = pose(t); out = np.zeros_like(X)
    for j, b in enumerate(BONES):
        m = w[:, j] > 0; out[m] += w[m, j:j + 1] * ((X[m] - HEAD[b]) @ R[b].T + P[b])
    return out

# ---- help with Blender
def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)
B = lambda X: np.stack([X[:, 0], -X[:, 2], X[:, 1]], 1)          # page to Blender
A = lambda X: np.stack([X[:, 0], X[:, 2], -X[:, 1]], 1)          # and back
def mesh(name, X, F):
    m = bpy.data.meshes.new(name); m.from_pydata(B(X).tolist(), [], [list(f) for f in F]); m.update(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def data(o): m = o.data; X = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', X); return A(X.reshape(-1, 3)), [tuple(p.vertices) for p in m.polygons]
def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = m; return o
def part(names, keep=None):  # faces of the source with only the points they use
    F = [[i for i, _ in f] for n in names for f in G[n]]; F = [f for f in F if keep is None or keep(V[f].mean(0), f)]; u = np.unique([i for f in F for i in f]); at = {i: k for k, i in enumerate(u)}; return u, [[at[i] for i in f] for f in F]
def edit(o, f): bm = bmesh.new(); bm.from_mesh(o.data); f(bm); bm.to_mesh(o.data); bm.free(); o.data.update(); return o
def cut(bm, co, no, where=None, clear=True):  # cuts along a plane given in page coordinates; clear: throw away the side the normal points to
    co, no = B(np.array([co], float))[0], B(np.array([no], float))[0]; fs = [f for f in bm.faces if where is None or where(A(np.array([f.calc_center_median()]))[0])]; es = {e for f in fs for e in f.edges}; vs = {v for f in fs for v in f.verts}
    bmesh.ops.bisect_plane(bm, geom=list(vs) + list(es) + fs, plane_co=co, plane_no=no, dist=1e-5)
def drop(bm, bad): bmesh.ops.delete(bm, geom=[f for f in bm.faces if bad(A(np.array([f.calc_center_median()]))[0])], context='FACES')
def skin(Xs, near, wn, k=6):  # weights for new points from the nearest points of the body
    from scipy.spatial import cKDTree
    d, i = cKDTree(near).query(Xs, k=k); q = 1 / (d + .004) ** 2; w = (wn[i] * q[..., None]).sum(1); return w / w.sum(1, keepdims=True)
def smooth_w(o, w, n):  # evens weights out over the mesh so cloth bends softly
    E = np.array([e.vertices for e in o.data.edges]); deg = np.bincount(E.ravel(), minlength=len(w))[:, None]
    for _ in range(n): s = np.zeros_like(w); np.add.at(s, E[:, 0], w[E[:, 1]]); np.add.at(s, E[:, 1], w[E[:, 0]]); w = .5 * w + .5 * s / np.maximum(deg, 1)
    return w

# ---- cloth
FR = 26
def sew(name, o, w, solid, loose, frames=52, pins=None, grow=0., stiff=8, thick=.004):
    """Lets the cloth fall on the body while the arms come down. solid: list of (points for each t, faces)."""
    sc = bpy.context.scene; X0, F0 = data(o)
    for k, (f, F) in enumerate(solid):
        c = mesh(f'solid{k}', f(0), F); c.shape_key_add(name='a')
        for s in range(1, 7): key = c.shape_key_add(name=f's{s}'); key.data.foreach_set('co', B(f(s / 6)).ravel())
        for s in range(1, 7):
            key = c.data.shape_keys.key_blocks[f's{s}']
            for q in range(0, 7): key.value = 1. if q == s else 0.; key.keyframe_insert('value', frame=1 + q * FR / 6)
        c.modifiers.new('c', 'COLLISION'); c.collision.thickness_outer = thick; c.collision.cloth_friction = 12; c.collision.damping = .6
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = .25; s.tension_stiffness = 14; s.compression_stiffness = 10; s.shear_stiffness = 6; s.bending_stiffness = stiff; s.air_damping = 2; s.shrink_min = -grow; s.shrink_max = -grow
    if pins is not None:
        g = o.vertex_groups.new(name='pin'); p = np.clip(pins(X0), 0, 1)
        for i in np.nonzero(p > .01)[0]: g.add([int(i)], float(p[i]), 'REPLACE')
        s.vertex_group_mass = 'pin'; o.shape_key_add(name='a')
        for q in range(1, 7): key = o.shape_key_add(name=f's{q}'); key.data.foreach_set('co', B(posed(X0, w, q / 6)).ravel())
        for q in range(1, 7):
            key = o.data.shape_keys.key_blocks[f's{q}']
            for r in range(0, 7): key.value = 1. if q == r else 0.; key.keyframe_insert('value', frame=1 + r * FR / 6)
        # the shape keys must run before the cloth
    cs = m.collision_settings; cs.collision_quality = 4; cs.distance_min = .003; cs.use_self_collision = True; cs.self_distance_min = .002; m.point_cache.frame_end = frames; sc.frame_start = 1; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    apply(o)
    if o.data.shape_keys: o.shape_key_clear()
    for q in [q for q in bpy.data.objects if q.name.startswith('solid')]: bpy.data.objects.remove(q)
    X, _ = data(o); print(name, len(X), 'points, moved', np.abs(X - posed(X0, w, 1)).max().round(3), flush=True); return o

# ---- the clothes: the shape of the body, a size up, left to hang
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def normals(X, F):
    n = np.zeros_like(X)
    for f in F: a = np.cross(X[f[1]] - X[f[0]], X[f[2]] - X[f[0]]); n[list(f)] += a
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def dense(X, F, w, levels=1):  # finer mesh with softly rounded faces; keeps the weights
    o = mesh('d', X, F); m = o.modifiers.new('s', 'SUBSURF'); m.levels = levels; apply(o); Y, H = data(o); return o, skin(Y, X, w)
tu, TF = part(['helper-tights']); TX, TW = V[tu], W[tu]; TX = TX - normals(TX, TF) * .004
solid = [(lambda t: posed(TX, TW, t), TF)]
def hands():  # so that sleeves hang over hands, not over nothing
    F = [[i for i, _ in f] for f in G['body']]; F = [f for f in F if abs(V[f].mean(0)[0]) > HEAD['hand_l'][0] - .05]; u = np.unique(np.concatenate(F)); at = {i: k for k, i in enumerate(u)}; return (lambda t: posed(V[u], W[u], t)), [[at[i] for i in f] for f in F]
hip, waist, neck = HEAD['thigh_l'][1], HEAD['spine_02'][1], HEAD['neck_01'][1]; hand = HEAD['hand_l'][0]
def biggest(F, n):  # the largest connected piece
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    F = np.array(F); a, b = F.ravel(), np.roll(F, 1, 1).ravel(); _, c = connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(n, n)), directed=False); k = np.bincount(c[F[:, 0]]).argmax(); return F[c[F[:, 0]] == k]
def clip(X, F, w, f):  # keeps f > 0 with a clean edge: near points move onto it, the other faces are split
    X, w, d = X.copy(), w.copy(), f(X); T = [t for q in F for t in ([q[0], q[1], q[2]], [q[0], q[2], q[3]])] if len(F[0]) == 4 else [list(t) for t in F]
    E = {tuple(sorted((t[i], t[i - 1]))) for t in T for i in range(3)}; best = {}
    for a, b in E:
        if d[a] * d[b] < 0:
            t = d[a] / (d[a] - d[b])
            for i, j, q in ((a, b, t), (b, a, 1 - t)):
                if q < .4 and q < best.get(i, (9,))[0]: best[i] = (q, j)
    X0, w0 = X.copy(), w.copy()
    for i, (q, j) in best.items(): X[i] = X0[i] + (X0[j] - X0[i]) * q; w[i] = w0[i] + (w0[j] - w0[i]) * q; d[i] = 0
    add, aw, new, out = [], [], {}, []
    def mid(a, b):
        k = tuple(sorted((a, b)))
        if k not in new: t = d[a] / (d[a] - d[b]); new[k] = len(X) + len(add); add.append(X[a] + (X[b] - X[a]) * t); aw.append(w[a] + (w[b] - w[a]) * t)
        return new[k]
    for t in T:
        p = []
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            if d[a] >= 0: p.append(a)
            if d[a] * d[b] < 0: p.append(mid(a, b))
        if len(p) >= 3 and max(d[i] for i in t) > 0: out += [[p[0], p[k], p[k + 1]] for k in range(1, len(p) - 1)]
    X, w = (np.vstack([X, add]), np.vstack([w, aw])) if add else (X, w); out = biggest(out, len(X)); u = np.unique(out); at = np.zeros(len(X), int); at[u] = np.arange(len(u)); return X[u], at[np.array(out)].tolist(), w[u]
def garment(keep, out, levels=1, edges=()):
    F = [f for f in TF if keep(TX[f].mean(0))]; u = np.unique(np.concatenate(F)); at = {i: k for k, i in enumerate(u)}; N = normals(TX, TF)
    o, w = dense(TX[u] + N[u] * out(TX[u])[:, None], [[at[i] for i in f] for f in F], TW[u], levels)
    for f in edges: X, G_ = data(o); X, G_, w = clip(X, G_, w, f); bpy.data.objects.remove(o); o = mesh('d', X, G_)
    return o, w
collar = lambda lift: lambda X: neck + lift - .35 * X[:, 2] - X[:, 1]
REST = {}
def cuff(X): d = HEAD['hand_l'] - HEAD['lowerarm_l']; return (HEAD['hand_l'] - X * [1, 1, 1] * np.where(X[:, :1] < 0, [[-1, 1, 1]], [[1, 1, 1]])) @ (d / np.linalg.norm(d))  # how far a point is from the wrist, along the arm
def shirt():
    o, w = garment(lambda p: p[1] > hip + .02 and p[1] < neck + .09 - .35 * p[2], lambda X: .011 + .012 * ss(.16, .3, abs(X[:, 0])), edges=[collar(.03), lambda X: np.where(abs(X[:, 0]) > hand - .15, cuff(X) + .004, 9.)]); X, _ = data(o); REST['shirt'] = X; w = smooth_w(o, w, 4)
    pins = lambda X: np.maximum.reduce([1 - ss(hip + .05, hip + .12, X[:, 1]), ss(neck - .02, neck + .012, X[:, 1] + .35 * X[:, 2]) * (abs(X[:, 0]) < .13)])
    return sew('shirt', o, w, solid + [hands()], None, pins=pins, grow=.06, stiff=1.2), w
def trousers():
    o, w = garment(lambda p: .02 < p[1] < waist + .02, lambda X: .007 + .016 * (1 - ss(hip - .2, hip + .1, X[:, 1])) + .014 * (1 - ss(.08, .22, X[:, 1])), edges=[lambda X: X[:, 1] - .075]); X, _ = data(o); REST['trousers'] = X; w = smooth_w(o, w, 4)
    return sew('trousers', o, w, solid, None, pins=lambda X: ss(waist - .06, waist - .02, X[:, 1]), grow=.035, stiff=1.6), w
def vest(under):
    arm = HEAD['upperarm_l']; low = hip - .01
    def hole(X):  # the armhole, round at the bottom
        a, y = abs(X[:, 0]), X[:, 1]; bot = arm[1] - .15; r = arm[0] - .005 - .03 * ss(bot + .02, bot + .1, y); return np.where(y > bot, np.minimum(r - a, 9), np.maximum(r + .0 - a, bot - y))
    v = lambda X: np.where(X[:, 2] > 0, neck - .15 + 1.9 * np.abs(X[:, 0]) - X[:, 1], 9.)
    o, w = garment(lambda p: hip - .06 < p[1] < neck + .06 and abs(p[0]) < arm[0] + .12, lambda X: np.full(len(X), .032), edges=[hole, lambda X: np.where(X[:, 1] > neck - .06, np.hypot(X[:, 0], (X[:, 2] - .015) * .9) - .092, 9.), v, lambda X: X[:, 1] - low]); X, F = data(o); REST['vest'] = X
    w = w.copy(); j = {b: k for k, b in enumerate(BONES)}
    for s_ in 'lr':  # an open vest hardly follows the arms; at the hem it goes with the legs, or they would come through
        w[:, j['spine_03']] += w[:, j['upperarm_' + s_]] * .75; w[:, j['upperarm_' + s_]] *= .25; w[:, j['pelvis']] += w[:, j['thigh_' + s_]] * .05; w[:, j['thigh_' + s_]] *= .95
    w = smooth_w(o, w, 8); o.data.vertices.foreach_set('co', B(posed(X, w, 1)).ravel()); o.data.update()
    return sew_still('vest', o, under, lambda X0: ss(neck - .06, neck - .02, X[:, 1]) * .8), w
def sew_still(name, o, solids, pins, frames=45, grow=.012):
    for k, s in enumerate(solids): X, F = s; c = mesh(f'solid{k}', X, F); c.modifiers.new('c', 'COLLISION'); c.collision.thickness_outer = .005; c.collision.cloth_friction = 2
    X0, _ = data(o); m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = .3; s.tension_stiffness = s.compression_stiffness = 14; s.shear_stiffness = 8; s.bending_stiffness = 12; s.air_damping = 3; s.shrink_min = s.shrink_max = -grow
    g = o.vertex_groups.new(name='pin'); p = pins(X0); [g.add([int(i)], float(p[i]), 'REPLACE') for i in np.nonzero(p > .01)[0]]; s.vertex_group_mass = 'pin'; m.collision_settings.collision_quality = 4; m.collision_settings.distance_min = .004; m.point_cache.frame_end = frames
    for f in range(1, frames + 1): bpy.context.scene.frame_set(f)
    apply(o)
    for q in [q for q in bpy.data.objects if q.name.startswith('solid')]: bpy.data.objects.remove(q)
    print(name, 'moved', np.abs(data(o)[0] - X0).max().round(3), flush=True); return o

# ---- hands, head, hair, helmet, boots
def body_part(keep, out=0., levels=0):
    F = [[i for i, _ in f] for f in G['body']]; F = [f for f in F if keep(V[f].mean(0))]; u = np.unique(np.concatenate(F)); at = {i: k for k, i in enumerate(u)}; F = [[at[i] for i in f] for f in F]; X = V[u]; X = X + normals(X, F) * out
    if levels: o, w = dense(X, F, W[u], levels); X, F = data(o); bpy.data.objects.remove(o); return X, F, w
    return X, F, W[u]
EYE = {s: V[groups[f'joint-{s}-eye'][0][0]:groups[f'joint-{s}-eye'][0][1] + 1].mean(0) for s in 'lr'}
HX = V[body]; HX = HX[HX[:, 1] > EYE['l'][1] - .02]; TOP = HX[:, 1].max(); CZ = (HX[:, 2].max() + HX[:, 2].min()) / 2; HW = abs(HX[abs(HX[:, 1] - EYE['l'][1] - .055) < .02][:, 0]).max(); HD = np.ptp(HX[HX[:, 1] > EYE['l'][1] + .03][:, 2]) / 2
BROW = EYE['l'][1] + .034      # height of the front edge of the helmet
def only(b, n): w = np.zeros((n, len(BONES))); w[:, BONES.index(b)] = 1; return w
def helmet():  # shell with a ridge, a rolled edge and a peak; two skins so it has a thickness
    rows, cols = 13, 48; X, F = [], []; h = TOP + .034 - BROW; a, d = HW + .021, HD + .024
    prof = [(math.sin(t * math.pi / 2) ** .92, math.cos(t * math.pi / 2) ** .9) for t in np.linspace(0, 1, rows)]
    def ring(k, r, y, over=0.):
        for c in range(cols):
            t = 2 * math.pi * c / cols; s, q = math.sin(t), math.cos(t); peak = max(0, q) ** 3; ridge = .0045 * math.exp(-(s * a * r / .011) ** 2) + .003 * math.exp(-((abs(s) * a * r - .034) / .007) ** 2); ridge *= max(0, min(1, (r - .02) / .1)) * max(0, min(1, (.97 - r) / .3))
            X.append([s * (a * r + over), BROW + y + ridge - .012 * (1 - q) * (1 - min(1, y / .06)) * .5 - over * .25 * peak, CZ + q * (d * r + over * (1 + 2.6 * peak))])
    ring(0, .0001, h)
    for r, y in prof[1:]: ring(0, r, y * h)
    ring(0, 1., -.004, .010); ring(0, 1., -.010, .0125); ring(0, 1., -.0125, .009); ring(0, .975, -.006); ring(0, .95, .015); ring(0, .84, .05)
    n = len(X) // cols
    for r in range(n - 1):
        for c in range(cols): F.append([r * cols + c, (r + 1) * cols + c, (r + 1) * cols + (c + 1) % cols, r * cols + (c + 1) % cols])
    return np.array(X), F, only('head', len(X))
def hair():  # the scalp a little thicker, with the hairline; hidden by the helmet on top
    e = EYE['l']; line = lambda X: np.where(X[:, 2] > CZ + .035, X[:, 1] - e[1] - .062 + .0 * X[:, 0], np.where(X[:, 2] > CZ - .012, X[:, 1] - e[1] + (.012 if C['hair'] == 'short' else -.01) , X[:, 1] - e[1] + .062 + .0 * X[:, 2]))
    X, F, w = body_part(lambda p: p[1] > e[1] - .11 and p[2] < CZ + .09 and not (abs(p[0]) > HW - .001 and p[2] > CZ - .035 and p[1] < e[1] + .035), 0, 1); X, F, w = clip(X, F, w, lambda X: line(X) - .02 * ss(.0, 1, 0)); X = X + normals(X, F) * (.0045 + .0 * X[:, :1]); parts = [(X, F, only('head', len(X)))]
    if C['hair'] == 'bun':
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1); Y = np.array([v.co[:] for v in bm.verts]); H = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); back = HX[:, 2].min()
        t = np.arctan2(Y[:, 0], Y[:, 1]); Y = Y * [.034, .033, .029] * (1 + .035 * np.sin(5 * t + 9 * Y[:, 2]))[:, None] + [0, e[1] - .022, back - .004]; parts.append((Y, H, only('head', len(Y))))
    return join(parts)
def join(P):
    n, X, F, W_ = 0, [], [], []
    for x, f, w in P: X.append(x); F += [[i + n for i in q] for q in f]; W_.append(w); n += len(x)
    return np.vstack(X), F, np.vstack(W_)
SOLE = .024
def boots():  # safety boots: the foot a size up, a welt and a thick sole with a heel; in the standing pose
    P = []
    for s in 'lr':
        F = [f for f in TF if TX[f].mean(0)[1] < .2 and (TX[f].mean(0)[0] > 0) == (s == 'l')]; u = np.unique(np.concatenate(F)); at = {i: k for k, i in enumerate(u)}; X = posed(TX[u], TW[u], 1); F = [[at[i] for i in f] for f in F]
        N = normals(X, F); X = X + N * (.012 + .007 * ss(.06, .02, X[:, 1]))[:, None]; X[:, 1] = np.maximum(X[:, 1], .002); o = mesh('b', X, F); m = o.modifiers.new('s', 'SUBSURF'); m.levels = 1; apply(o); X, F = data(o); bpy.data.objects.remove(o)
        toe = X[:, 2].max(); X[:, 1] += .012 * ss(toe - .085, toe - .03, X[:, 2]) * ss(.012, .04, X[:, 1]); X[:, 0] += 0
        from scipy.spatial import ConvexHull
        Q = X[X[:, 1] < .05][:, [0, 2]]; H = Q[ConvexHull(Q).vertices]; c = H.mean(0); t = np.linspace(0, 2 * math.pi, 41)[:-1]; D = np.stack([np.cos(t), np.sin(t)], 1); R = np.array([(H - c) @ d for d in D]).max(1)  # reach in every direction
        eq = ConvexHull(Q).equations; S = np.array([c + d * min(-(e[:2] @ c + e[2]) / (e[:2] @ d) for e in eq if e[:2] @ d > 1e-9) for d in D]); mid = c[1] - .012
        rows = [(.014, -.004), (.011, .003), (-.002, .0035), (-.004, .001), (-SOLE + .003, .002), (-SOLE, -.001)]; Y = []; K = len(S)
        for y, g in rows: q = c + (S - c) * (1 + g / np.linalg.norm(S - c, axis=1, keepdims=True)); Y.append(np.stack([q[:, 0], np.full(K, y), q[:, 1]], 1))
        Y = np.vstack(Y + [np.array([[c[0], -SOLE, c[1]]])]); G2 = [[r * K + (i + 1) % K, r * K + i, (r + 1) * K + i, (r + 1) * K + (i + 1) % K][::-1] for r in range(5) for i in range(K)] + [[5 * K + (i + 1) % K, 5 * K + i, 6 * K][::-1] for i in range(K)]
        arch = (abs(Y[:, 2] - mid) < .03) & (Y[:, 1] < -SOLE + .004); Y[arch, 1] += .007
        w = skin(X, posed(TX, TW, 1), TW); P.append((X, F, w)); P.append((Y, G2, only('foot_' + s, len(Y))))
    return P

# ---- put together, thin out, shade, write
from scipy.spatial import cKDTree
IDS = dict(skin=0, eye=1, shirt=2, vest=3, trousers=4, glove=5, boot=6, sole=7, helmet=8, hair=9)
SETS = [('pelvis', None, ['pelvis']), ('spine', 'pelvis', ['spine_01', 'spine_02']), ('chest', 'spine', ['spine_03', 'clavicle_l', 'clavicle_r']), ('neck', 'chest', ['neck_01']), ('head', 'neck', ['head'])]
for s_ in 'lr': SETS += [('arm_' + s_, 'chest', ['upperarm_' + s_]), ('fore_' + s_, 'arm_' + s_, ['lowerarm_' + s_]), ('hand_' + s_, 'fore_' + s_, ['hand_' + s_] + [b for b in BONES if b.endswith('_' + s_) and b.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb')]), ('thigh_' + s_, 'pelvis', ['thigh_' + s_]), ('calf_' + s_, 'thigh_' + s_, ['calf_' + s_]), ('foot_' + s_, 'calf_' + s_, ['foot_' + s_, 'ball_' + s_])]
MAP = np.zeros((len(BONES), len(SETS)))
for k, (_, _, L) in enumerate(SETS):
    for b in L: MAP[BONES.index(b), k] = 1
def tris(F): return np.array([t for f in F for t in ([f[0], f[i], f[i + 1]] for i in range(1, len(f) - 1))])
def thin(X, F, count):
    T = tris(F)
    if len(T) <= count: return X, T
    o = mesh('t', X, T); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = count / len(T); m.use_collapse_triangulate = True; apply(o); Y, H = data(o); bpy.data.objects.remove(o); return Y, tris(H)
def rim(X, F, N, extra, deep=.006):  # turns open edges in, so cloth looks as thick as it is
    E = {}; [E.__setitem__((t[i], t[(i + 1) % 3]), 1) for t in F.tolist() for i in range(3)]; edge = [e for e in E if (e[1], e[0]) not in E]; u = sorted({i for e in edge for i in e}); at = {i: len(X) + k for k, i in enumerate(u)}
    if not u: return X, F, N, extra
    F = np.vstack([F, [[b, a, at[a]] for a, b in edge], [[b, at[a], at[b]] for a, b in edge]]); return np.vstack([X, X[u] - N[u] * deep]), F, np.vstack([N, N[u]]), [np.vstack([e, e[u]]) for e in extra]
def onto(X, D, F, vals):  # carries values over from the fine mesh, exactly at the nearest spot on it
    T = tris(F); tree = BVHTree.FromPolygons(D.tolist(), T.tolist()); out = [np.zeros((len(X), v.shape[1])) for v in vals]
    for i, p in enumerate(X):
        c, _, f, _ = tree.find_nearest(p.tolist()); a, b, d = D[T[f]]; u, v, q = b - a, d - a, np.array(c) - a; uu, uv, vv, qu, qv = u @ u, u @ v, v @ v, q @ u, q @ v; k = max(uu * vv - uv * uv, 1e-18); s, t = np.clip((vv * qu - uv * qv) / k, 0, 1), np.clip((uu * qv - uv * qu) / k, 0, 1)
        for o, w in zip(out, vals): o[i] = w[T[f]].T @ [1 - s - t, s, t]
    return out

def lips():  # how much each body point belongs to the lips, from the mask that comes with the body
    im = bpy.data.images.load(str(DATA / 'textures/mpfb_lips.jpg')); w, h = im.size; px = np.array(im.pixels[:]).reshape(h, w, -1)[..., 0]; out = np.zeros(len(V))
    for f in G['body']:
        for i, t in f: u, v = VT[t] % 1; out[i] = px[min(h - 1, int(v * h)), min(w - 1, int(u * w))]
    return out
def build():
    fresh(); sh, ws = shirt(); tr, wt = trousers(); ve, wv = vest([(data(sh)[0], [f for f in data(sh)[1] if np.abs(REST['shirt'][list(f)][:, 0]).max() < HEAD['upperarm_l'][0] + .035]), data(tr)]); D = {'shirt': (*data(sh), ws, REST['shirt']), 'trousers': (*data(tr), wt, REST['trousers']), 'vest': (*data(ve), wv, REST['vest'])}; fresh(); B4 = boots()
    X, F, w, R = D['shirt']; k = (1 - ss(.02, .11, np.where(abs(R[:, 0]) > hand - .15, cuff(R), 9.)))[:, None]; e = HEAD['lowerarm_l'][0]; k = np.maximum(k, .7 * ss(e - .09, e - .03, abs(R[:, 0]))[:, None]); X[:] = X * (1 - k) + posed(R, w, 1) * k  # neat cuffs, and no tangled cloth inside the elbow
    X, F, w, R = D['trousers']; tree = BVHTree.FromPolygons([p for p in B4[0][0].tolist()] + [p for p in B4[2][0].tolist()], [list(f) for f in B4[0][1]] + [[i + len(B4[0][0]) for i in f] for f in B4[2][1]])
    for i in np.nonzero(X[:, 1] < .2)[0]:  # trouser legs stay outside the boots
        p, n, _, _ = tree.find_nearest(X[i].tolist()); g = (np.array(X[i]) - p) @ np.array(n)
        if g < .006: X[i] = X[i] + np.array(n) * [1, .2, 1] * (.006 - g)
    L = []; eyes = (EYE['l'] + EYE['r']) / 2; lip = lips()
    def add(kind, X, F, w, rest, count, few, move=True, tag=None): X = posed(X, w, 1) if move else X; L.append(dict(kind=kind, X=X, F=F, w=w @ MAP, rest=np.hstack([rest, (np.zeros(len(X)) if tag is None else tag)[:, None]]), hi=count, lo=few))
    F0 = [[i for i, _ in f] for f in G['body']]; F0 = [f for f in F0 if (lambda p: p[1] > neck - .05 and abs(p[0]) < .115)(V[f].mean(0))]; u = np.unique(np.concatenate(F0)); at = {i: k for k, i in enumerate(u)}; add('skin', V[u], [[at[i] for i in f] for f in F0], W[u], V[u] - eyes, 4600, 520, tag=lip[u])
    for s_ in 'lr': u, F = part([f'helper-{s_}-eye']); e = (V[u].max(0) + V[u].min(0)) / 2; r = np.ptp(V[u][:, 0]) / 2; add('eye', V[u], F, only('head', len(u)), (V[u] - e) / r, 200, 24)
    for n, a, b in (('shirt', 3400, 560), ('trousers', 2500, 420), ('vest', 2600, 420)): X, F, w, R = D[n]; add(n, X, F, w, R, a, b, move=False)
    X, F, w = body_part(lambda p: abs(p[0]) > hand - .035, .0022); add('glove', X, F, w, X, 1900, 240)
    for k, (X, F, w) in enumerate(B4): add('sole' if k % 2 else 'boot', X, F, w, X, 420 if k % 2 else 460, 60 if k % 2 else 90, move=False)
    X, F, w = helmet(); add('helmet', X, F, w, X - eyes, 1300, 200); X, F, w = hair(); add('hair', X, F, w, X - eyes, 900, 110)
    # cloth that nobody can see under the vest goes, so it cannot poke through
    vx, vf = D['vest'][0], [list(f) for f in D['vest'][1]]; vt = BVHTree.FromPolygons(vx.tolist(), vf); edges = {}; [edges.__setitem__((f[i], f[(i + 1) % len(f)]), 1) for f in vf for i in range(len(f))]; rimk = cKDTree(vx[sorted({i for e in edges if (e[1], e[0]) not in edges for i in e})])
    for q in L:
        if q['kind'] in ('shirt', 'trousers'):
            N = normals(q['X'], q['F']); hid = np.array([vt.ray_cast((p - n * .01).tolist(), n.tolist(), .12)[0] is not None for p, n in zip(q['X'], N)]) & (rimk.query(q['X'])[0] > .055); q['F'] = [f for f in q['F'] if not all(hid[i] for i in f)]; u = np.unique(np.concatenate(q['F'])); at = {i: k for k, i in enumerate(u)}; q['F'] = [[at[i] for i in f] for f in q['F']]
            for k in ('X', 'w', 'rest'): q[k] = q[k][u]
            if q['kind'] == 'trousers':  # room under the hem of the vest
                n = normals(q['X'], q['F']); top = hip - .01; q['X'] = q['X'] - n * (.012 * ss(top - .05, top + .02, q['rest'][:, 1]))[:, None]
    for q in L: q['X'] = q['X'] + [0, SOLE, 0]; q['N'] = normals(q['X'], q['F'])
    def level(key):
        out = dict(X=[], N=[], R=[], W=[], K=[], F=[]); n = 0
        for q in L:
            X, F = thin(q['X'], q['F'], q[key]); u = np.unique(F); at = np.zeros(len(X), int); at[u] = range(len(u)); X, F = X[u], at[F]; N, w, R = onto(X, q['X'], q['F'], [q['N'], q['w'], q['rest']]); w = np.maximum(w, 0); N /= np.linalg.norm(N, axis=1, keepdims=True)
            if q['kind'] in ('shirt', 'vest', 'trousers'): X, F, N, (w, R) = rim(X, F, N, [w, R])
            for k, v in zip('XNRW', (X, N, R, w)): out[k].append(v)
            out['K'].append(np.full(len(X), IDS[q['kind']])); out['F'].append(F + n); n += len(X)
        return {k: np.concatenate(v) for k, v in out.items()}
    hi, lo = level('hi'), level('lo')
    tree = BVHTree.FromPolygons(hi['X'].tolist(), hi['F'].tolist()); g = (np.arange(56) + .5) / 56; ph = np.arange(56) * 2.39996; S = np.stack([np.sqrt(1 - (1 - 2 * g) ** 2) * np.cos(ph), 1 - 2 * g, np.sqrt(1 - (1 - 2 * g) ** 2) * np.sin(ph)], 1); ao = np.ones(len(hi['X']))
    for i, (p, n) in enumerate(zip(hi['X'], hi['N'])):  # how open each point is
        c = S @ n; a = b = 0.
        for d, q in zip(S[c > .05], c[c > .05]): h = tree.ray_cast((p + n * .004).tolist(), d.tolist(), .3); b += q; a += q * (1 if h[0] is None else .85 * h[3] / .3)
        ao[i] = a / b
    lo_ao = onto(lo['X'], hi['X'], hi['F'], [ao[:, None]])[0][:, 0]; RB, PB = pose(1); bones = [dict(name=n, parent=-1 if p is None else [q[0] for q in SETS].index(p), at=(PB[l[0]] + [0, SOLE, 0]).round(5).tolist()) for n, p, l in SETS]
    head, blob = dict(who=WHO, sex=C['sex'], tall=C['tall'], bones=bones, beard=C['beard'], neck=neck, hip=hip, arm=HEAD['upperarm_l'].tolist(), levels=[]), b''
    for q, a in ((hi, ao), (lo, lo_ao)):
        w = q['W']; o = np.argsort(-w, 1)[:, :4]; v = np.take_along_axis(w, o, 1); v = v / v.sum(1, keepdims=True); v8 = np.floor(v * 255).astype(int); v8[:, 0] += 255 - v8.sum(1); n = len(w); assert n < 65536 and abs(q['X']).max() < 2.04 and abs(q['R']).max() < 2.04
        blob += np.hstack([np.round(q['X'] * 16000), q['K'][:, None]]).astype('<i2').tobytes() + np.round(q['R'] * 16000).astype('<i2').tobytes() + np.hstack([np.round(q['N'] * 127), np.round(a * 127)[:, None]]).astype('i1').tobytes() + o.astype('u1').tobytes() + v8.astype('u1').tobytes(); f = q['F'].astype('<u2').tobytes(); blob += f + b'\0' * (-len(f) % 4); head['levels'].append([n, len(q['F'])])
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4); (OUT / f'person_{WHO}.bin').write_bytes(len(j).to_bytes(4, 'little') + j + blob); print(WHO, head['levels'], len(j) + len(blob), 'bytes', flush=True); return hi, lo
if __name__ == '__main__': build()
