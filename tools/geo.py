"""Geometry builder: bevelled boxes, tubes and quads with tiling UVs (UV0, metres / tile) and packed lightmap UVs (UV1)."""
import bpy, numpy as np, math

TILE = {'concrete': 4.0, 'wall': 2.0, 'plywood': 1.4, 'pallet': 1.1, 'cardboard': 1.0}
WEIGHT = {'concrete': 2.0, 'wall': .55}  # lightmap density: the floor carries the visible shadows
AX = np.eye(3)

def rotz(a):
    c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])
def rotx(a):
    c, s = math.cos(a), math.sin(a); return np.array([[1.0, 0, 0], [0, c, -s], [0, s, c]])

class Geo:
    def __init__(s, name, rng):
        s.name, s.rng = name, rng
        s.v, s.n, s.faces, s.uv0, s.uv1, s.isl, s.mat, s.col, s.islands, s.mats = [], [], [], [], [], [], [], [], [], []
        s.nv = 0
    def m(s, mat):
        if mat not in s.mats: s.mats.append(mat)
        return s.mats.index(mat)
    def _face(s, idx, uv0, uv1, isl, mat, col):
        s.faces.append(idx); s.uv0 += uv0; s.uv1 += uv1; s.isl += [isl] * len(idx); s.mat.append(mat); s.col += [col] * len(idx)

    def box(s, c, size, mat, bev=.004, R=None, col=(1, 1, 1), skip=()):
        """Bevelled box with face-aligned normals, so bevels shade as smooth rounded edges. skip: faces like '-z'."""
        c, h = np.asarray(c, float), np.asarray(size, float) / 2; b = min(bev, h.min() * .45); mi = s.m(mat); t = TILE.get(mat, 1.0)
        off = s.rng.random((3, 2)) * 5; L = int(np.argmax(h)); base = s.nv; vid = {}; loc = []
        for a in range(3):
            for i in range(8):
                sg = np.array([1 if i >> k & 1 else -1 for k in range(3)], float); p = sg * (h - b); p[a] = sg[a] * h[a]
                vid[a, i] = len(loc); loc.append(p); s.n.append((R @ (AX[a] * sg[a])) if R is not None else AX[a] * sg[a])
        P = np.array(loc); W = (P @ R.T if R is not None else P) + c; s.v.append(W); s.nv += 24
        ax2 = [(1, 2), (0, 2), (0, 1)]
        def tang(a):  # grain (U) follows the longest side
            u, v = ax2[a]; return (v, u) if v == L else (u, v)
        isl = {}
        for a in range(3):
            for sg in (0, 1):
                if '-+'[sg] + 'xyz'[a] in skip: continue
                u, v = ax2[a]; isl[a, sg] = len(s.islands); s.islands.append((2 * h[u], 2 * h[v]))
        def put(ids, a, sg):
            if (a, sg) not in isl: return
            n = AX[a] * (1 if sg else -1); q = [P[i] for i in ids]
            nn = np.cross(q[1] - q[0], q[2] - q[0]); ref = sum((P[i] for i in ids)) / len(ids)
            if nn @ ref < 0: ids = ids[::-1]
            U, V = tang(a); u, v = ax2[a]
            s._face([base + i for i in ids], [((P[i][U] + off[a][0]) / t, (P[i][V] + off[a][1]) / t) for i in ids],
                    [(P[i][u] + h[u], P[i][v] + h[v]) for i in ids], isl[a, sg], mi, col)
        for a in range(3):
            u, v = ax2[a]
            for sg in (0, 1):
                k = lambda x, y: vid[a, (sg << a) | (x << u) | (y << v)]
                put([k(0, 0), k(1, 0), k(1, 1), k(0, 1)], a, sg)
        for a in range(3):  # edges running along axis a, between faces u and v
            u, v = ax2[a]
            for x in (0, 1):
                for y in (0, 1):
                    i0 = (x << u) | (y << v); i1 = i0 | (1 << a); own = (u, x) if (u, x) in isl else (v, y)
                    put([vid[u, i0], vid[u, i1], vid[v, i1], vid[v, i0]], *own)
        for i in range(8):
            own = next(((a, i >> a & 1) for a in (2, 0, 1) if (a, i >> a & 1) in isl), None)
            if own: put([vid[0, i], vid[1, i], vid[2, i]], *own)

    def quad(s, p, U, V, mat, uv=(0, 0, 1, 1), col=(1, 1, 1), metres=False):
        p, U, V = (np.asarray(q, float) for q in (p, U, V)); n = np.cross(U, V); n /= np.linalg.norm(n); lu, lv = np.linalg.norm(U), np.linalg.norm(V)
        s.v.append(np.array([p, p + U, p + U + V, p + V])); s.n += [n] * 4; i = s.nv; s.nv += 4
        if metres: t = TILE.get(mat, 1.0); uv = (0, 0, lu / t, lv / t)
        k = len(s.islands); s.islands.append((lu, lv))
        s._face([i, i + 1, i + 2, i + 3], [(uv[0], uv[1]), (uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3])], [(0, 0), (lu, 0), (lu, lv), (0, lv)], k, s.m(mat), col)

    def tube(s, p0, p1, r, mat, n=12, col=(1, 1, 1), caps=True):
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float); d = p1 - p0; l = np.linalg.norm(d); d /= l
        a = np.cross(d, [0, 0, 1.0] if abs(d[2]) < .9 else [1.0, 0, 0]); a /= np.linalg.norm(a); b = np.cross(d, a); mi = s.m(mat); i = s.nv
        ring = [a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n) for k in range(n)]
        s.v.append(np.array([p0 + q * r for q in ring] + [p1 + q * r for q in ring])); s.n += ring * 2; s.nv += 2 * n
        k0 = len(s.islands); w = 2 * math.pi * r; s.islands.append((w, l)); t = TILE.get(mat, 1.0)
        for k in range(n):
            j = (k + 1) % n; u0, u1 = w * k / n, w * (k + 1) / n
            s._face([i + k, i + j, i + n + j, i + n + k], [(u0 / t, 0), (u1 / t, 0), (u1 / t, l / t), (u0 / t, l / t)], [(u0, 0), (u1, 0), (u1, l), (u0, l)], k0, mi, col)
        if caps:
            for e, p in ((-1, p0), (1, p1)):
                k1 = len(s.islands); s.islands.append((2 * r, 2 * r)); i = s.nv
                s.v.append(np.array([p + q * r for q in ring])); s.n += [d * e] * n; s.nv += n
                q = [(r + r * math.cos(2 * math.pi * k / n), r + r * math.sin(2 * math.pi * k / n)) for k in range(n)]; o = list(range(n))[::e]
                s._face([i + k for k in o], [q[k] for k in o], [q[k] for k in o], k1, mi, col)

    def pack(s, res, pad=2):
        """Shelf-pack every island; the largest texel density that fits is found by bisection."""
        isl0 = np.array(s.isl); wt = np.ones(len(s.islands)); fm = np.repeat(np.array(s.mat), [len(f) for f in s.faces]); wt[isl0] = np.array([WEIGHT.get(m, .8) if s.name == 'room' else 1 for m in s.mats])[fm]
        R = np.array(s.islands) * wt[:, None]; flip = R[:, 1] > R[:, 0]; R[flip] = R[flip][:, ::-1]
        order = np.argsort(-R[:, 1]); wide = R[order]
        def attempt(d):
            W = np.minimum(np.ceil(wide * d), res - 2 * pad - 2) + 2 * pad + 1; pos = np.zeros((len(W), 2)); x = y = 0; sh = 0
            for i, (w, h) in enumerate(W.tolist()):
                if x + w > res: x = 0; y += sh; sh = 0
                if sh == 0: sh = h
                if y + h > res: return None
                pos[i] = x, y; x += w
            return pos
        lo, hi, best = 1.0, 400.0, None
        for _ in range(13):
            mid = (lo + hi) / 2; p = attempt(mid)
            if p is None: hi = mid
            else: lo, best = mid, p
        assert best is not None, 'lightmap atlas too small'
        P = np.zeros_like(best); P[order] = best; isl = np.array(s.isl); uv = np.array(s.uv1) * wt[isl][:, None]; f = flip[isl]; uv[f] = uv[f][:, ::-1]
        lim = np.where(R * lo > res - 2 * pad - 2, (res - 2 * pad - 2) / np.maximum(R, 1e-9), lo)
        return (uv * lim[isl] + P[isl] + pad + .5) / res, lo

    def build(s, res, materials):
        me = bpy.data.meshes.new(s.name); V = np.concatenate(s.v); me.from_pydata(V.tolist(), [], s.faces)
        me.polygons.foreach_set('material_index', s.mat); me.polygons.foreach_set('use_smooth', [True] * len(s.faces))
        me.uv_layers.new(name='UV0').data.foreach_set('uv', np.array(s.uv0, dtype=np.float32).ravel())
        uv1, d = s.pack(res); me.uv_layers.new(name='UV1').data.foreach_set('uv', uv1.astype(np.float32).ravel())
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.c_[np.array(s.col), np.ones(len(s.col))].astype(np.float32).ravel())
        me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
        me.normals_split_custom_set_from_vertices(np.array(s.n).tolist())
        for m in s.mats: me.materials.append(materials[m])
        ob = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(ob); me.uv_layers.active_index = 0; me.uv_layers[0].active_render = True
        me.calc_loop_triangles(); print('@@', s.name, 'tris', len(me.loop_triangles), 'texels/m', round(d)); return ob
