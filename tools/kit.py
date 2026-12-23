"""Modelling kit for the warehouse models: build parts in metres, then bake one texture sheet per model.

A model is a function f(g) that calls the part methods of Kit `g`. Units are metres, z is up, the origin is on the floor under the centre.
Parts:
  g.box(c, size, mat, bev=.004, rot=(0,0,0))            bevelled box; c is the centre, rot in degrees (applied x, y, z)
  g.lathe(profile, mat, at=(0,0,0), axis='z', n=40)     profile = [(radius, height), ...] turned around the axis
  g.cyl(p0, p1, r, mat, n=24, bev=.002)                 solid cylinder between two points
  g.pipe(points, r, mat, fillet=.05, n=10, closed=False)bent tube through points
  g.prism(outline, depth, mat, at, plane='xz', bev=.003)extruded 2D outline (counter-clockwise), centred on its depth
  g.blob(c, size, mat, power=.35, nu=16, nv=10, rough=0, rot)  pillow or rounded lump; rough is the wrinkle depth
  g.decal(p, U, V, cell, base=None, sub=None)           flat sticker: corner p, edge vectors U and V (normal is U x V)
                                                        cell=(col,row) in assets_src/decals.png, or ('a',col,row) in atlas.png
  with g.at(x, y, z, turn=0): ...                       move/turn everything inside (turn in degrees about z)
Any part accepts fine=True: it is left out of the far version. g.lo is True while the far version is being built.
Materials are text: 'wood', 'wood:#6b4a2c', 'card', 'paint:#c3281e', 'plastic:#1d4f9a', 'steel', 'galv', 'rubber', 'film:#b89a70', 'weave:#d8d2c0', 'glass', 'dark', 'chrome', 'glow:#40c8ff'
"""
import bpy, bmesh, math, os, time, contextlib, numpy as np
from mathutils import Matrix, Vector, Euler
from mathutils.bvhtree import BVHTree
ROOT = os.environ.get('TWIN_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = ROOT + '/assets_src/'
TEXTURES = {'ply': ('textures/plywood/{}.jpg', 'diff', 'nor', 'rough'), 'card': ('textures/Cardboard004/Cardboard004_4K-JPG_{}.jpg', 'Color', 'NormalGL', 'Roughness'), 'metal': ('textures/PaintedMetal004/PaintedMetal004_4K-JPG_{}.jpg', 'Color', 'NormalGL', 'Roughness')}

class Kit:
    def __init__(s, seed=1, lo=False): s.rng = np.random.default_rng(seed); s.lo = lo; s.parts = []; s.stack = [Matrix()]; s.tone = None; s.coarse = False  # coarse: fewer segments, for large groups
    @contextlib.contextmanager
    def at(s, x=0, y=0, z=0, turn=0):
        s.stack.append(s.stack[-1] @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z'))
        try: yield s
        finally: s.stack.pop()
    def add(s, V, F, UV, mat, M=None, D=None):
        """V: local points, F: index lists, UV: per-corner metres, D: per-corner sheet position for decals."""
        T = s.stack[-1] @ (M or Matrix()); R = np.array(T); V = np.asarray(V, float) @ R[:3, :3].T + R[:3, 3]
        r = s.rng.random(3); s.parts.append((V, F, UV, mat, s.tone if s.tone is not None and mat.startswith('decal') else r, D))
    def _bm(s, bm, mat, M, long=None):
        bm.normal_update(); V = [v.co[:] for v in bm.verts]; bm.verts.index_update(); F, UV = [], []
        for f in bm.faces:
            a = max(range(3), key=lambda i: abs(f.normal[i])); u, v = [(1, 2), (0, 2), (0, 1)][a]
            if v == long: u, v = v, u
            F.append([q.index for q in f.verts]); UV += [(q.co[u], q.co[v]) for q in f.verts]
        bm.free(); s.add(V, F, UV, mat, M)
    def box(s, c, size, mat, bev=.004, rot=(0, 0, 0), fine=False, seg=2):
        if fine and s.lo: s.rng.random(3); return
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=size); b = min(bev, min(size) * .45)
        if b > 0 and not s.lo: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=1 if s.coarse else seg, profile=.5, affect='EDGES', clamp_overlap=True)
        s._bm(bm, mat, Matrix.Translation(c) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4(), int(np.argmax(size)))
    def lathe(s, prof, mat, at=(0, 0, 0), axis='z', n=40, fine=False, rot=(0, 0, 0)):
        if fine and s.lo: s.rng.random(3); return
        if s.coarse: n = max(12, int(n * .6))
        if s.lo: n = max(8, n // 3); prof = [p for i, p in enumerate(prof) if i in (0, len(prof) - 1) or i % 2 == 0 or abs(p[0] - prof[i - 1][0]) > .02]
        P = np.array(prof, float); a = np.arange(n) * 2 * math.pi / n; V = []; idx = []
        for r, z in P:
            if r < 1e-5: idx.append([len(V)] * n); V.append((0, 0, z))
            else: idx.append(list(range(len(V), len(V) + n))); V += [(r * math.cos(t), r * math.sin(t), z) for t in a]
        F, UV = [], []; L = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; rm = P[:, 0].max()
        for i in range(len(P) - 1):
            flat = abs(P[i + 1, 1] - P[i, 1]) < abs(P[i + 1, 0] - P[i, 0]) * .6
            for k in range(n):
                j = (k + 1) % n; q = [(idx[i][k], k, i), (idx[i][j], k + 1, i), (idx[i + 1][j], k + 1, i + 1), (idx[i + 1][k], k, i + 1)]; seen, f = set(), []
                for e in q:
                    if e[0] not in seen: seen.add(e[0]); f.append(e)
                if len(f) < 3: continue
                F.append([e[0] for e in f]); UV += [(V[e[0]][0], V[e[0]][1]) if flat else (e[1] * 2 * math.pi / n * rm, L[e[2]]) for e in f]
        s.add(V, F, UV, mat, Matrix.Translation(at) @ Euler([math.radians(q) for q in rot]).to_matrix().to_4x4() @ {'z': Matrix(), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'y': Matrix.Rotation(-math.pi / 2, 4, 'X')}[axis])
    def cyl(s, p0, p1, r, mat, n=24, bev=.002, fine=False):
        if fine and s.lo: s.rng.random(3); return
        p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; l = d.length; b = min(bev, r * .4, l * .4); prof = [(0, 0), (r - b, 0), (r, b), (r, l - b), (r - b, l), (0, l)] if not s.lo else [(0, 0), (r, 0), (r, l), (0, l)]
        n = max(6, n // 3) if s.lo else n; lo, s.lo = s.lo, False; T = Matrix.Translation(p0) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); s.stack.append(s.stack[-1] @ T); s.lathe(prof, mat, n=n); s.stack.pop(); s.lo = lo
    def pipe(s, pts, r, mat, fillet=.05, n=10, closed=False, fine=False):
        if fine and s.lo: s.rng.random(3); return
        P = [Vector(p) for p in pts]; path = []; m = len(P); n = 4 if s.lo else n; steps = 1 if s.lo else 5
        for i, p in enumerate(P):
            if not closed and i in (0, m - 1): path.append(p); continue
            a, b = P[i - 1] - p, P[(i + 1) % m] - p; f = min(fillet, a.length * .49, b.length * .49)
            if a.length < 1e-6 or b.length < 1e-6 or abs(a.normalized().dot(b.normalized())) > .9995 or f < 1e-4: path.append(p); continue
            q0, q1 = p + a.normalized() * f, p + b.normalized() * f
            path += [(1 - t) ** 2 * q0 + 2 * t * (1 - t) * p + t * t * q1 for t in (k / steps for k in range(steps + 1))]
        m = len(path); tan = []
        for i in range(m):
            a = path[i - 1] if i or closed else path[i]; b = path[(i + 1) % m] if i < m - 1 or closed else path[i]; tan.append((b - a).normalized())
        N = tan[0].orthogonal().normalized(); V = []; L = [0]
        for i, p in enumerate(path):
            N = (N - tan[i] * N.dot(tan[i])).normalized(); B = tan[i].cross(N); V += [(p + (N * math.cos(2 * math.pi * k / n) + B * math.sin(2 * math.pi * k / n)) * r)[:] for k in range(n)]; L.append(L[-1] + (path[(i + 1) % m] - p).length)
        F, UV = [], []; w = 2 * math.pi * r / n
        for i in range(m if closed else m - 1):
            for k in range(n): j = (k + 1) % n; h = (i + 1) % m; F.append([i * n + k, i * n + j, h * n + j, h * n + k]); UV += [(L[i], k * w), (L[i], (k + 1) * w), (L[i + 1], (k + 1) * w), (L[i + 1], k * w)]
        if not closed:
            for o in (list(range(n))[::-1], list(range((m - 1) * n, m * n))): F.append(o); UV += [(r * math.cos(2 * math.pi * (k % n) / n), r * math.sin(2 * math.pi * (k % n) / n)) for k in o]
        s.add(V, F, UV, mat)
    def prism(s, outline, depth, mat, at=(0, 0, 0), plane='xz', bev=.003, rot=(0, 0, 0), fine=False):
        if fine and s.lo: s.rng.random(3); return
        bm = bmesh.new(); ax = {'xz': (0, 2, 1), 'yz': (1, 2, 0), 'xy': (0, 1, 2)}[plane]; rings = []
        for sg in (-.5, .5):
            ring = []
            for u, v in outline: p = [0, 0, 0]; p[ax[0]], p[ax[1]], p[ax[2]] = u, v, sg * depth; ring.append(bm.verts.new(p))
            rings.append(ring)
        n = len(outline); bm.faces.new(rings[0]); bm.faces.new(rings[1][::-1])
        for i in range(n): j = (i + 1) % n; bm.faces.new([rings[0][i], rings[0][j], rings[1][j], rings[1][i]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bev and not s.lo: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > .5], offset=bev, segments=2, profile=.5, affect='EDGES', clamp_overlap=True)
        s._bm(bm, mat, Matrix.Translation(at) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4())
    def blob(s, c, size, mat, power=.35, nu=16, nv=10, rough=0, rot=(0, 0, 0), fine=False):
        if fine and s.lo: s.rng.random(3); return
        if s.lo: nu, nv = max(8, nu // 3), max(4, nv // 3)
        ph = s.rng.random(6) * 9; sg = lambda a, p: math.copysign(abs(a) ** p, a); V, F, UV = [], [], []; h = np.array(size) / 2
        for i in range(nv + 1):
            t = -math.pi / 2 + math.pi * i / nv
            for k in range(nu):
                a = 2 * math.pi * k / nu; q = np.array([sg(math.cos(t), power * 1.6) * sg(math.cos(a), power), sg(math.cos(t), power * 1.6) * sg(math.sin(a), power), sg(math.sin(t), .8)])
                w = rough * (math.sin(q[0] * 7 + ph[0]) * math.sin(q[1] * 6 + ph[1]) + .6 * math.sin(q[1] * 15 + ph[2] + q[0] * 4) * math.sin(q[2] * 5 + ph[3])); V.append(q * h * (1 + w))
        for i in range(nv):
            for k in range(nu):
                j = (k + 1) % nu; f = [i * nu + k, i * nu + j, (i + 1) * nu + j, (i + 1) * nu + k]; f = f[2:] if i == 0 and False else f; F.append(f); n = np.cross(np.subtract(V[f[2]], V[f[0]]), np.subtract(V[f[3]], V[f[1]])); ax = int(np.argmax(np.abs(n))); u, v = [(1, 2), (0, 2), (0, 1)][ax]; UV += [(V[q][u], V[q][v]) for q in f]
        s.add(V, F, UV, mat, Matrix.Translation(c) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4())
    def decal(s, p, U, V, cell, base=None, sub=None, fine=False, bend=0):
        """bend: radius of a vertical cylinder to wrap around (p is then the middle, on the surface)."""
        if fine and s.lo: s.rng.random(3); return
        sheet, cx, cy = cell if len(cell) == 3 else ('d', *cell); e = .02 if base and sheet == 'a' else .004; x0, y0, x1, y1 = sub or (0, 0, 1, 1); q = lambda u, v: ((cx + e + (x0 + (x1 - x0) * u) * (1 - 2 * e)) / 4, 1 - (cy + 1 - e - (y0 + (y1 - y0) * v) * (1 - 2 * e)) / 4)
        p, U, V = (np.asarray(a, float) for a in (p, U, V)); lu, lv = np.linalg.norm(U), np.linalg.norm(V); mat = f'decal:{sheet}:{base or ""}'
        if not bend: s.add([p, p + U, p + U + V, p + V], [[0, 1, 2, 3]], [(0, 0), (lu, 0), (lu, lv), (0, lv)], mat, D=[q(0, 0), q(1, 0), q(1, 1), q(0, 1)]); return
        k = 2 if s.lo else 8; c = p - np.array([p[0], p[1], 0]) ; a0 = math.atan2(p[1], p[0]); X, F, T, D = [], [], [], []
        for i in range(k + 1): a = a0 + (i / k - .5) * lu / bend; X += [(bend * math.cos(a), bend * math.sin(a), p[2]), (bend * math.cos(a), bend * math.sin(a), p[2] + lv)]
        for i in range(k): F.append([2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1]); T += [(lu * i / k, 0), (lu * (i + 1) / k, 0), (lu * (i + 1) / k, lv), (lu * i / k, lv)]; D += [q(i / k, 0), q((i + 1) / k, 0), q((i + 1) / k, 1), q(i / k, 1)]
        s.add(X, F, T, mat, D=D)
    def drape(s, p, U, V, cell, base=None, sub=None, n=9, fine=False, off=.0012):
        """Like decal, but laid onto the surface of the part added just before it."""
        if fine and s.lo: s.rng.random(3); return
        n = 4 if s.lo else n; b = s.parts[-1]; tree = BVHTree.FromPolygons(b[0].tolist(), b[1]); T = s.stack[-1]; p, U, V = (Vector(a) for a in (p, U, V)); nr = U.cross(V).normalized(); R = T.to_3x3(); I = T.inverted(); hold = s.parts; s.parts = []; s.decal(p, U, V, cell, base, sub); q = s.parts[0]; s.parts = hold; D0 = q[5]; X, F, UV, D = [], [], [], []
        for i in range(n + 1):
            for j in range(n + 1):
                w = p + U * (i / n) + V * (j / n); h = tree.ray_cast(T @ (w + nr * .2), -(R @ nr), .5)[0]; X.append(((I @ h) + nr * off)[:] if h else w[:])
        at = lambda i, j: tuple(D0[0][k] + (D0[1][k] - D0[0][k]) * i / n + (D0[3][k] - D0[0][k]) * j / n for k in (0, 1))
        for i in range(n):
            for j in range(n): c = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]; F.append([a * (n + 1) + e for a, e in c]); UV += [(U.length * a / n, V.length * e / n) for a, e in c]; D += [at(a, e) for a, e in c]
        s.add(X, F, UV, q[3], D=D)

# ---------- materials: every one yields colour, roughness, metal and normal, which are baked ----------
hexc = lambda h: [((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 3295 for i in (1, 3, 5)]
class Nodes:
    def __init__(s, nt): s.nt = nt; nt.nodes.clear()
    def n(s, kind, *ins, **props):
        x = s.nt.nodes.new('ShaderNode' + kind); named = props.pop('ins', {})
        for k, v in props.items(): setattr(x, k, v)
        for i, v in list(enumerate(ins)) + list(named.items()):
            if v is None: continue
            t = x.inputs[i]
            if isinstance(v, bpy.types.NodeSocket): s.nt.links.new(v, t)
            else: t.default_value = v
        return x
    def math(s, op, a, b=None, c=None, clamp=False): return s.n('Math', a, b, c, operation=op, use_clamp=clamp).outputs[0]
    def ramp(s, v, a, b, x=0, y=1): return s.n('MapRange', v, a, b, x, y, interpolation_type='SMOOTHSTEP').outputs[0]
    def col(s, c): x = s.n('RGB'); x.outputs[0].default_value = (*c, 1); return x.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        x = s.nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket): s.nt.links.new(v, x.inputs[i])
            else: x.inputs[i].default_value = (*v, 1) if isinstance(v, (tuple, list)) and len(v) == 3 else v
        return x.outputs[2]
    def noise(s, vec, scale, detail=4, dist=0): return s.n('TexNoise', vec, None, scale, detail, .55, ins={'Distortion': dist}, noise_dimensions='3D').outputs[0]
IMG = {}
def image(path, srgb=False):
    if path not in IMG or IMG[path] not in list(bpy.data.images): IMG[path] = bpy.data.images.load(SRC + path); IMG[path].colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    return IMG[path]
def material(spec):
    m = bpy.data.materials.new(spec); s = Nodes(m.node_tree); kind, *rest = spec.split(':'); sheet = None
    if kind == 'decal': sheet = rest[0]; kind, *rest = ':'.join(rest[1:]).split(':') if rest[1] else ['label']
    tint = hexc(rest[0]) if rest and rest[0].startswith('#') else None
    rnd = s.n('Attribute', attribute_name='rnd').outputs[0]; r3 = s.n('SeparateColor', rnd); T = s.n('UVMap', uv_map='T').outputs[0]; off = s.n('VectorMath', rnd, (7, 7, 7), operation='MULTIPLY').outputs[0]; uv = s.n('VectorMath', T, off).outputs[0]; pos = s.n('NewGeometry').outputs[0]
    def tex(name, tile):
        f, d, n, r = TEXTURES[name]; v = s.n('Mapping', uv, ins={'Scale': (1 / tile,) * 3}).outputs[0]; t = lambda k, c: s.n('TexImage', v, image=image(f.format(k), c)).outputs[0]
        return t(d, True), t(n, False), t(r, False)
    nmap = lambda t, k: s.n('NormalMap', k, t, uv_map='T').outputs[0]; bump = lambda h, dist, base=None, k=1: s.n('Bump', k, dist, ins={'Height': h, **({'Normal': base} if base else {})}).outputs[0]
    ao = s.n('AmbientOcclusion', ins={'Distance': .30}, samples=16).outputs[1]; var = s.math('MULTIPLY_ADD', r3.outputs[0], .30, .85); metal = 0.0; nor = None; n1 = s.noise(pos, 5); n2 = s.noise(pos, 38, 5); grime = (.055, .045, .036); dirt = .5
    if kind in ('paint', 'steel', 'galv', 'chrome', 'plastic', 'dark'):
        rv = s.n('Bevel', .007, samples=6).outputs[0]; gn = s.n('NewGeometry').outputs[1]; edge = s.ramp(s.n('VectorMath', rv, gn, operation='DOT_PRODUCT').outputs[1], .992, .90)
    if kind == 'wood':
        d, n, r = tex('ply', .75); grey = s.n('RGBToBW', d).outputs[0]; c = s.mix(.55, d, s.mix(1, s.mix(0, d, d), (1.12, .98, .80), 'MULTIPLY'))
        if tint: c = s.mix(s.ramp(grey, .12, .55), [q * .42 for q in tint], [min(1, q * 1.45) for q in tint])
        else: c = s.mix(.42, s.mix(1, c, (1.30, 1.27, 1.22), 'MULTIPLY'), s.n('CombineColor', s.math('MULTIPLY', grey, 1.32), s.math('MULTIPLY', grey, 1.22), s.math('MULTIPLY', grey, 1.08)).outputs[0])
        c = s.mix(s.math('MULTIPLY', s.ramp(n1, .5, .8), .35), c, (.16, .13, .10)); rough = s.math('MULTIPLY_ADD', r, .5, .42); nor = nmap(n, 1.1)
    elif kind == 'card':
        d, n, r = tex('card', .8); c = s.mix(1, d, tint or (1.0, .97, .93), 'MULTIPLY'); g_ = s.n('RGBToBW', c).outputs[0]; c = s.mix(.34, c, s.n('CombineColor', s.math('MULTIPLY', g_, 1.10), s.math('MULTIPLY', g_, 1.04), g_).outputs[0]); rough = s.math('MULTIPLY_ADD', r, .4, .5); nor = bump(s.noise(T, 9, 2), .004, nmap(n, .7), .35); dirt = .3
    elif kind == 'paint':
        d, n, r = tex('metal', .7); chip = s.math('MULTIPLY', edge, s.ramp(n2, .52, .62)); scr = s.ramp(s.noise(s.n('Mapping', uv, ins={'Scale': (3, 60, 1)}).outputs[0], 3, 2), .70, .76); wear = s.math('MAXIMUM', chip, s.math('MULTIPLY', scr, .35))
        c = s.mix(s.math('MULTIPLY', s.ramp(n1, .45, .75), .22), tint, [q * .55 + .02 for q in tint]); c = s.mix(wear, c, (.30, .29, .28)); metal = s.math('MULTIPLY', wear, .8); rough = s.math('ADD', s.math('MULTIPLY_ADD', r, .25, .26), s.math('MULTIPLY', n1, .16)); nor = bump(n1, .003, nmap(n, .25), .25)
    elif kind in ('steel', 'galv', 'chrome'):
        base = {'steel': (.42, .42, .42), 'galv': (.50, .52, .53), 'chrome': (.62, .62, .62)}[kind]; sp = s.n('TexVoronoi', uv, ins={'Scale': 45}).outputs[1] if kind == 'galv' else rnd
        c = s.mix(.10 if kind == 'galv' else 0.0, base, sp, 'OVERLAY'); c = s.mix(s.math('MULTIPLY', s.ramp(n1, .5, .8), .4 if kind != 'chrome' else .1), c, (.20, .19, .18)); metal = .85; rough = s.math('MULTIPLY_ADD', n2, .35, {'steel': .24, 'galv': .30, 'chrome': .02}[kind]); nor = bump(n2, .0006, None, .3)
    elif kind == 'plastic':
        scuff = s.math('MAXIMUM', s.math('MULTIPLY', edge, s.ramp(n2, .45, .65)), s.math('MULTIPLY', s.ramp(s.noise(s.n('Mapping', uv, ins={'Scale': (4, 45, 1)}).outputs[0], 3, 3), .66, .76), .5)); c = s.mix(s.math('MULTIPLY', scuff, .28), tint, [q * .6 + .25 for q in tint]); rough = s.math('MULTIPLY_ADD', n1, .22, .30); nor = bump(s.noise(pos, 300, 2), .0004, None, .25)
    elif kind == 'rubber': c = s.mix(n2, (.018, .018, .019), (.045, .044, .042)); rough = .82; nor = bump(n2, .001, None, .4)
    elif kind == 'dark': c = s.mix(s.math('MULTIPLY', edge, n2), (.022, .023, .025), (.09, .09, .09)); rough = s.math('MULTIPLY_ADD', n1, .25, .38); nor = bump(s.noise(pos, 260, 2), .0004, None, .3)
    elif kind == 'film':
        v = s.n('Mapping', uv, ins={'Scale': (1.6, 9, 1), 'Rotation': (0, 0, .12)}).outputs[0]; w = s.noise(v, 3.2, 6, 1.6); w2 = s.noise(uv, 14, 4, 2.5); st = s.ramp(w, .50, .70); c = s.mix(s.math('MULTIPLY_ADD', st, .40, .10), tint or (.75, .76, .77), (.80, .82, .84)); rough = s.math('MULTIPLY_ADD', w2, .35, .08); nor = bump(s.math('ADD', w, s.math('MULTIPLY', w2, .5)), .010, None, .55); dirt = .15
    elif kind == 'weave':
        wv = s.math('MULTIPLY', s.n('TexWave', s.n('Mapping', uv, ins={'Scale': (110, 1, 1)}).outputs[0], 1, bands_direction='X').outputs[1], s.n('TexWave', s.n('Mapping', uv, ins={'Scale': (1, 110, 1)}).outputs[0], 1, bands_direction='Y').outputs[1]); c = s.mix(s.math('MULTIPLY', n1, .30), tint, [q * .72 for q in tint]); rough = s.math('MULTIPLY_ADD', n1, .2, .55); nor = bump(s.noise(T, 7, 4, 1.2), .018, bump(wv, .0008, None, .4), .55); dirt = .35
    elif kind == 'glass': c = s.col((.012, .016, .020)); rough = .07; dirt = 0
    elif kind == 'glow': c = s.col(tint); rough = .4; dirt = 0; ao = 1.0
    else: c = s.col((.86, .85, .82)); rough = .42; dirt = .15
    if kind not in ('glow', 'glass'): c = s.mix(1, c, s.n('CombineColor', var, var, var).outputs[0], 'MULTIPLY')
    if sheet:
        i = s.n('TexImage', s.n('UVMap', uv_map='D').outputs[0], image=image('decals.png' if sheet == 'd' else 'atlas.png', True)); a = i.outputs[1]; ink = i.outputs[0]; c = s.mix(a, c, ink) if rest or kind != 'label' else ink; nor = None if kind == 'label' else nor
    if dirt: c = s.mix(s.math('MULTIPLY', s.math('SUBTRACT', 1.0, ao), s.math('MULTIPLY', s.ramp(n1, .3, .7), dirt)), c, grime)
    if not isinstance(ao, float): k = s.math('MULTIPLY_ADD', s.math('POWER', ao, 1.25), .72, .28); c = s.mix(1, c, s.n('CombineColor', k, k, k).outputs[0], 'MULTIPLY')
    em = s.n('Emission'); out = s.n('OutputMaterial'); b = s.n('BsdfDiffuse', ins={'Normal': nor} if False else {}); orm = s.n('CombineColor', 1.0, rough, metal).outputs[0]
    if nor: s.nt.links.new(nor, b.inputs[2])
    target = s.nt.nodes.new('ShaderNodeTexImage'); s.nt.nodes.active = target; return m, (s.nt, em, out, b, c, orm, target)

def make(g, name, floor=True):
    """Joins the parts, drops faces nobody can see, and lays out one texture sheet."""
    V, F, T, D, MI, R, mats = [], [], [], [], [], [], []; n = 0
    for v, f, uv, m, r, d in g.parts:
        if m not in mats: mats.append(m)
        V.append(v); F += [[i + n for i in q] for q in f]; n += len(v); T += list(uv); D += list(d or [(0, 0)] * len(uv)); MI += [mats.index(m)] * len(f); R += [r] * len(uv)
    V = np.concatenate(V); tree = BVHTree.FromPolygons(V.tolist(), [q for q, i in zip(F, MI) if not mats[i].startswith('decal')]); rng = np.random.default_rng(3); keep = []
    for q in F:
        P = V[q]; c = P.mean(0); nr = np.cross(P[2] - P[0], (P[3] if len(q) > 3 else P[1]) - P[1] if len(q) > 3 else P[1] - P[0]); l = np.linalg.norm(nr)
        if l < 1e-12: keep.append(False); continue
        if len(q) == 3: nr = -nr
        nr /= l; ok = False
        spots = [c] + [c + (x - c) * .86 for x in P[:: max(1, len(P) // 4)]]; more = int(min(60, l / .006)); k = rng.integers(len(P), size=more); a = rng.random(more) ** .5 * .97; b = rng.random(more); spots += [c + (P[i] - c) * u * (1 - w) + (P[(i + 1) % len(P)] - c) * u * w for i, u, w in zip(k, a, b)]
        for p in spots:
            for _ in range(9):
                d = rng.normal(size=3); d /= np.linalg.norm(d); d = d + nr * 1.02; d /= np.linalg.norm(d)
                if tree.ray_cast(Vector(p + nr * 6e-4), Vector(d), 3)[0] is None: ok = True; break
            if ok: break
        keep.append(ok)
    st = np.r_[0, np.cumsum([len(q) for q in F])]; ck = np.repeat(keep, np.diff(st)); T, D, R = np.array(T)[ck], np.array(D)[ck], np.array(R)[ck]; MI = np.array(MI)[keep]; F2 = [q for q, k in zip(F, keep) if k]; total = len(F)
    me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], F2); me.polygons.foreach_set('material_index', MI)
    for k, a in (('T', T), ('D', D), ('A', T)): me.uv_layers.new(name=k).data.foreach_set('uv', a.astype(np.float32).ravel())
    me.attributes.new('rnd', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', np.c_[R, np.ones(len(R))].astype(np.float32).ravel())
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(me); bm.free(); info = []
    for m in mats: a, b = material(m); me.materials.append(a); info.append(b)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(40)); w = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 80; bpy.ops.object.modifier_apply(modifier='w')
    me.uv_layers.active = me.uv_layers['A']; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.context.scene.tool_settings.use_uv_select_sync = True; bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0016 if not g.lo else .004, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
    me.calc_loop_triangles(); return ob, info, (total, len(F2), len(me.loop_triangles))

def bake(ob, info, res, out):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'; sc.cycles.use_denoising = False; sc.render.bake.margin = 8; imgs = {}; ob.data.uv_layers.active = ob.data.uv_layers['A']; ob.data.uv_layers['A'].active_render = True
    for k, srgb, spp in (('c', True, 32), ('o', False, 16), ('n', False, 24)):
        i = imgs[k] = bpy.data.images.new(f'{ob.name}_{k}', res, res, alpha=False); i.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; sc.cycles.samples = spp
        for nt, em, o, b, c, orm, t in info: t.image = i; nt.nodes.active = t; k != 'n' and nt.links.new(c if k == 'c' else orm, em.inputs[0]); nt.links.new((b if k == 'n' else em).outputs[0], o.inputs[0])
        bpy.ops.object.bake(type='NORMAL' if k == 'n' else 'EMIT', use_clear=True, margin=8); i.filepath_raw = f'{bpy.app.tempdir}{ob.name}_{k}.png'; i.file_format = 'PNG'; i.save(); i.pack()
    mt = bpy.data.materials.new(ob.name); nt = mt.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); t = {}
    for k in imgs: t[k] = nt.nodes.new('ShaderNodeTexImage'); t[k].image = imgs[k]
    nt.links.new(t['c'].outputs[0], b.inputs['Base Color']); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t['o'].outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], b.inputs['Roughness']); nt.links.new(sp.outputs[2], b.inputs['Metallic']); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t['n'].outputs[0], nm.inputs[1]); nt.links.new(nm.outputs[0], b.inputs['Normal']); return mt

def produce(unit, f, out, res=2048, far=512, seed=1):
    t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); IMG.clear(); obs = []; rep = []
    for tag, r in (('hi', res), ('lo', far)):
        if not r: continue
        g = Kit(seed, tag == 'lo'); f(g); ob, info, n = make(g, f'{unit}_{tag}'); others = [o for o in obs]
        for o in others: o.hide_render = True
        mt = bake(ob, info, r, out)
        for o in others: o.hide_render = False
        me = ob.data; me.materials.clear(); me.materials.append(mt); me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), np.int32)); [me.uv_layers.remove(me.uv_layers[k]) for k in ('T', 'D')]; me.attributes.remove(me.attributes['rnd']); ob.select_set(False); obs.append(ob); rep.append(n)
    for o in obs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{out}/{unit}.glb', use_selection=True, export_image_format='WEBP', export_image_quality=86, export_draco_mesh_compression_enable=True, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=14)
    v = np.array([o for o in obs[0].bound_box]); print('@@', unit, 'faces built/kept, triangles', rep, 'min', v.min(0).round(2).tolist(), 'max', v.max(0).round(2).tolist(), f'{os.path.getsize(f"{out}/{unit}.glb") / 1e6:.2f} MB {time.time() - t0:.0f}s', flush=True)
