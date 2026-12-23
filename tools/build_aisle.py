"""Builds the hero aisle and saves build/aisle.blend. Run: blender -b --factory-startup -P tools/build_aisle.py"""
import bpy, sys, os, math, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'tools'))
from geo import Geo, rotz, rotx
SRC = os.path.join(ROOT, 'assets_src'); T = os.path.join(SRC, 'textures')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; rng = np.random.default_rng(11)

# ---------- materials ----------
def img(p, data=False):
    i = bpy.data.images.load(p, check_existing=True); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return i
MATS = {}
def mat(name, base=(1, 1, 1), rough=.5, metal=0, maps=None, tint=None, sat=None, nstr=1.0, rmul=1.0, alpha=None, emit=0, alb=None):
    m = bpy.data.materials.new(name); nt = m.node_tree; N, L = nt.nodes, nt.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UV0'
    def tex(p, data): n = N.new('ShaderNodeTexImage'); n.image = img(p, data); L.new(uv.outputs[0], n.inputs[0]); return n
    vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
    A, B, O = mul.inputs[6], mul.inputs[7], mul.outputs[2]; L.new(vc.outputs[0], B); A.default_value = (*base, 1)
    if maps:
        if maps.get('diff'):
            t = tex(maps['diff'], False); out = t.outputs[0]
            if sat is not None:
                h = N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat; h.inputs['Value'].default_value = base[0]; L.new(out, h.inputs['Color']); out = h.outputs[0]
            if tint:
                q = N.new('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = 'MULTIPLY'; q.inputs[0].default_value = 1; L.new(out, q.inputs[6]); q.inputs[7].default_value = (*tint, 1); out = q.outputs[2]
            L.new(out, A)
            if alpha: L.new(t.outputs[1], b.inputs['Alpha'])
        if maps.get('rough'):
            t = tex(maps['rough'], True); q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.use_clamp = True; q.inputs[1].default_value = rmul; L.new(t.outputs[0], q.inputs[0]); L.new(q.outputs[0], b.inputs['Roughness'])
        if maps.get('nor'):
            t = tex(maps['nor'], True); n = N.new('ShaderNodeNormalMap'); n.uv_map = 'UV0'; n.inputs[0].default_value = nstr; L.new(t.outputs[0], n.inputs[1]); L.new(n.outputs[0], b.inputs['Normal'])
    L.new(O, b.inputs['Base Color'])
    if emit: b.inputs['Emission Color'].default_value = (*base, 1); b.inputs['Emission Strength'].default_value = emit
    MATS[name] = m; return m
ph = lambda i: {k: f'{T}/{i}/{k}.jpg' for k in ('diff', 'nor', 'rough')}
cg = lambda i: {'diff': f'{T}/{i}/{i}_4K-JPG_Color.jpg', 'nor': f'{T}/{i}/{i}_4K-JPG_NormalGL.jpg', 'rough': f'{T}/{i}/{i}_4K-JPG_Roughness.jpg'}
paint = {'nor': f'{T}/blue_metal_plate/nor.jpg', 'rough': f'{T}/blue_metal_plate/rough.jpg'}
mat('concrete', (1.35,) * 3, maps=ph('concrete_floor_worn_001'), sat=.6, rmul=.62)
mat('wall', (2.6,) * 3, maps=ph('box_profile_metal_sheet'), sat=.0, rmul=1.2)
mat('plywood', (1.5,) * 3, maps=ph('plywood'), sat=.95)
mat('pallet', (1.35,) * 3, maps=ph('plywood'), sat=.8, rmul=1.15)
mat('cardboard', (.92,) * 3, maps=cg('Cardboard004'), sat=.62, nstr=.6)
mat('rack_blue', (.018, .062, .19), maps=paint, nstr=.25, rmul=1.1)
mat('rack_orange', (.62, .115, .018), maps=paint, nstr=.25, rmul=1.1)
mat('yellow', (.78, .42, .02), maps=paint, nstr=.25, rmul=1.2)
mat('white', (.72, .73, .73), .5); mat('steel', (.55, .56, .57), .38, 1); mat('dark', (.025, .026, .028), .6)
mat('red', (.42, .018, .012), .4); mat('tote', (.02, .09, .32), .42); mat('tape', (.36, .25, .14), .16)
mat('atlas', maps={'diff': f'{SRC}/atlas.png'}, rough=.45); mat('print', maps={'diff': f'{SRC}/atlas.png'}, rough=.8, alpha=True)
mat('line', (.70, .43, .03), .5); mat('joint', (.03, .03, .03), .9)
mat('lamp', (1, .97, .92), emit=14); mat('sky', (.75, .87, 1), emit=5)
def cell(cx, cy, x0=0, y0=0, x1=1, y1=1): return ((cx + x0) / 4, 1 - (cy + y1) / 4, (cx + x1) / 4, 1 - (cy + y0) / 4)

# ---------- dimensions ----------
BAYS, BAY, DEPTH, Y0, LEVELS, AISLE = 8, 2.8, 1.1, 2.0, [0.0, 1.95, 3.75, 5.55], 1.65
YE = Y0 + BAYS * BAY; TOP = 7.2; WX, YN, YS, H = 10.0, 37.0, -5.0, 10.0

# ---------- racks ----------
def rack_row(g, xf, side, detail):
    """xf: x of the aisle face; side: +1 if the row extends towards +x."""
    xb = xf + side * DEPTH
    for i in range(BAYS + 1):
        y = Y0 + i * BAY
        for x in (xf + side * .04, xb - side * .04):
            s = 1 if x == xf + side * .04 else -1  # open C section, web faces outwards
            g.box((x - side * s * .035, y, TOP / 2), (.006, .1, TOP), 'rack_blue', .002)
            for e in (-1, 1): g.box((x + side * s * .004, y + e * .047, TOP / 2), (.075, .006, TOP), 'rack_blue', .002)
            if detail and s == 1:
                g.quad((x - side * .0385, y + side * .05, 0), (0, -side * .1, 0), (0, 0, TOP), 'holes', (0, 0, 1, TOP / .05))
            g.box((x, y, .006), (.16, .15, .012), 'steel', .003)
            for e in (-1, 1): g.tube((x + .055 * e, y + .055, .01), (x + .055 * e, y + .055, .035), .009, 'steel', 6)
        z, k = .25, 0
        while z < TOP - .5:  # frame bracing
            g.box(((xf + xb) / 2, y, z), (DEPTH - .1, .03, .03), 'rack_blue', .002)
            l = math.hypot(DEPTH - .1, .85); a = math.atan2(.85, DEPTH - .1) * (1 if k % 2 else -1)
            c, sn = math.cos(a), math.sin(a); g.box(((xf + xb) / 2, y, z + .44), (l, .028, .028), 'rack_blue', .002, np.array([[c, 0, -sn], [0, 1, 0], [sn, 0, c]])); z += .9; k += 1
        if detail:  # upright guard
            g.box((xf - side * .05, y, .2), (.012, .16, .4), 'yellow', .004)
            for e in (-1, 1): g.box((xf - side * .0, y + e * .08, .2), (.1, .012, .4), 'yellow', .004)
    for z in LEVELS[1:]:
        for i in range(BAYS):
            y = Y0 + (i + .5) * BAY
            for x in (xf + side * .035, xb - side * .035):
                g.box((x, y, z - .065), (.05, BAY - .1, .13), 'rack_orange', .006)
                for e in (-1, 1): g.box((x - side * .0, y + e * (BAY / 2 - .055), z - .075), (.075, .008, .22), 'rack_orange', .002); g.tube((x - side * .038, y + e * (BAY / 2 - .062), z - .02), (x - side * .045, y + e * (BAY / 2 - .062), z - .02), .007, 'steel', 6)
            for q in (-1.05, -.35, .35, 1.05): g.box(((xf + xb) / 2, y + q, z - .02), (DEPTH - .12, .06, .035), 'steel', .004)
            if detail:
                for e in (-.68, .68):
                    k = rng.integers(8); u, v = (k % 2) / 2, (k // 2) / 4
                    p = (xf - side * .0106 + side * .0, y + e + side * .07, z - .1); g.quad((xf + side * .0095, p[1], p[2]), (0, -side * .14, 0), (0, 0, .07), 'atlas', cell(2, 2, u, v, u + .5, v + .25))

# ---------- goods ----------
def pallet(g, x, y, z, a):
    R = rotz(a); w, d = 1.2, .8  # w along y (aisle), d into the rack is 0.8..1.0
    d = 1.0; t = lambda v: 0.86 + .28 * rng.random() * np.array([1, .97, .92]) * v
    def b(c, s, m='pallet'): g.box(R @ np.array(c) + (x, y, z), s, m, .003, R, col=tuple(t(1)))
    for k in range(7): b((-d / 2 + .05 + k * (d - .1) / 6, 0, .133), (.1 if k in (0, 3, 6) else .085, w, .02))
    for q in (-1, 0, 1): b((0, q * (w / 2 - .05), .112), (d, .1, .02))
    for i in (-1, 0, 1):
        for q in (-1, 0, 1): b((i * (d / 2 - .05), q * (w / 2 - .05), .062), (.1, .1, .08))
        b((i * (d / 2 - .05), 0, .011), (.1, w, .021))
    return .144

def carton(g, c, s, side, a, tone, show, brand):
    """c: centre, s: (x, y, z) size. show: whether the aisle face carries tape, print and label."""
    R = rotz(a); c = np.array(c, float); j = 1 + rng.normal(0, .035); col = tuple(np.clip(np.array(tone) * j, 0, 1.2))
    g.box(c, s, 'cardboard', .007, R, col, skip=('-z',)); hx, hy, hz = np.array(s) / 2
    P = lambda *p: R @ np.array(p, float) + c; V = lambda *p: R @ np.array(p, float); f = -side
    w = .024
    g.quad(P(-hx, -w, hz + .0006) if True else 0, V(2 * hx, 0, 0), V(0, 2 * w, 0), 'tape', (0, 0, 1, 1))
    if not show: return
    e = hx + .0007
    def face(yc, zc, wy, wz, m, uv): g.quad(P(f * e, yc - f * wy / 2, zc - wz / 2), V(0, f * wy, 0), V(0, 0, wz), m, uv)
    face(0, hz - .045, 2 * w, .09, 'tape', (0, 0, 1, 1))
    if brand < 4 and min(hy, hz) > .1:
        q = min(hy, hz) * 1.0; face(-hy * .45 if brand != 2 else 0, -hz * .12, q, q, 'print', cell(brand, 1))
    if rng.random() < .55 and hz > .1: q = min(.15, hz * .9); face(hy * .5, hz * rng.uniform(-.25, .2), q, q, 'atlas', cell(rng.integers(4), 0))

TONES = [(1, .97, .93), (.93, .88, .8), (1.06, 1.03, 1.0), (.86, .8, .72)]
def load(g, x, y, z, side, hmax, detail):
    r = rng.random()
    if r < .07: return
    a = rng.normal(0, .012); z += pallet(g, x, y, z, a); hmax -= .16
    R = rotz(a); W, D = 1.16, .96; tone = TONES[rng.integers(4)]; brand = rng.integers(6)
    at = lambda lx, ly, lz: (R @ np.array([lx, ly, 0]) + (x, y, z + lz))
    if r < .20:  # plywood crate with battens
        h = rng.uniform(.75, min(1.25, hmax)); col = (rng.uniform(.9, 1.1),) * 3; g.box(at(0, 0, h / 2), (D - .06, W - .06, h), 'plywood', .003, R, col)
        for q in (-1, 1):
            for zz in (.05, h - .05): g.box(at(q * (D / 2 - .02), 0, zz), (.022, W - .02, .1), 'plywood', .003, R, col)
            for yy in (-1, 0, 1): g.box(at(q * (D / 2 - .02), yy * (W / 2 - .06), h / 2), (.0215, .1, h - .2), 'plywood', .003, R, col)
            for zz in (.05, h - .05): g.box(at(0, q * (W / 2 - .02), zz), (D - .02, .022, .1), 'plywood', .003, R, col)
        if detail: P = at(-side * (D / 2 - .0085), side * -.15, h * .5); g.quad(P, R @ np.array([0, -side * .3, 0]), (0, 0, .3), 'print', cell(rng.integers(2), 1))
    elif r < .29:  # totes
        n = max(1, int(hmax // .33)); n = rng.integers(max(1, n - 1), n + 1)
        for i in range(2):
            for k in range(2):
                for l in range(n):
                    c = at((i - .5) * .47, (k - .5) * .59, .16 + l * .33); g.box(c, (.42, .55, .3), 'tote', .012, R); g.box(c + (0, 0, .135), (.455, .58, .045), 'tote', .008, R)
                    for q in (-.12, .12): g.box(c + (0, q, -.02), (.43, .02, .24), 'tote', .004, R)
                    if detail and i == (0 if side > 0 else 1): g.quad(c + (-side * .2285, side * .05, .117), (0, -side * .1, 0), (0, 0, .036), 'atlas', cell(2, 2, 0, 0, .5, .25))
    else:
        nx, ny, h = [(2, 3, .30), (2, 2, .38), (2, 3, .42), (1, 2, .55), (3, 4, .24), (2, 2, .27)][rng.integers(6)]
        n = max(1, int(hmax // h)); n = rng.integers(max(1, n - 1), n + 1); mixed = rng.random() < .25; sx, sy = D / nx, W / ny
        for l in range(n):
            for i in range(nx):
                front = i == (0 if side > 0 else nx - 1)
                for k in range(ny):
                    if l == n - 1 and l and rng.random() < .13: continue
                    s = (sx - .006 - rng.random() * .006, sy - .006 - rng.random() * .008, h - .002)
                    carton(g, at(-D / 2 + (i + .5) * sx + rng.normal(0, .004), -W / 2 + (k + .5) * sy + rng.normal(0, .004), (l + .5) * h), s, side, a + rng.normal(0, .009), TONES[rng.integers(4)] if mixed else tone, front and detail, brand)

mat('holes', maps={'diff': f'{SRC}/holes.png'}, tint=(.018, .062, .19), rough=.45)
def goods_row(g, xf, side, detail):
    x = xf + side * DEPTH / 2
    for li, z in enumerate(LEVELS):
        for i in range(BAYS):
            for q in (-1, 1): load(g, x + rng.normal(0, .015) - side * .02, Y0 + (i + .5) * BAY + q * .66, z + (.0 if li == 0 else 0), side, 1.62, detail)

R_ = Geo('racks', rng); G_L = Geo('goods_left', rng); G_R = Geo('goods_right', rng); G_O = Geo('goods_outer', rng); R_O = Geo('racks_outer', rng)
rack_row(R_, AISLE, 1, True); rack_row(R_, -AISLE, -1, True); goods_row(G_L, -AISLE, -1, True); goods_row(G_R, AISLE, 1, True)
XO = AISLE + DEPTH + .25
rack_row(R_O, XO, 1, False); rack_row(R_O, -XO, -1, False); goods_row(G_O, XO, 1, False); goods_row(G_O, -XO, -1, False)

# ---------- building ----------
g = Geo('room', rng)
g.quad((-WX, YS, 0), (2 * WX, 0, 0), (0, YN - YS, 0), 'concrete', metres=True)
for y in np.arange(YS + 5, YN, 6.0): g.quad((-WX, y, .0006), (2 * WX, 0, 0), (0, .008, 0), 'joint')
for x in (-5.2, 0.0, 5.2): g.quad((x, YS, .0007), (.008, 0, 0), (0, YN - YS, 0), 'joint')
for sx in (-1, 1): g.quad((sx * (AISLE - .22) - .05, Y0 - .3, .0012), (.1, 0, 0), (0, YE - Y0 + .6, 0), 'line')
g.quad((-WX + 1, YE + 1.6, .0012), (2 * WX - 2, 0, 0), (0, .1, 0), 'line')
DOORS = [-6.2, 0.0, 6.2]; DW, DH = 2.8, 3.1
# side and back walls: insulated panel above a white concrete plinth
for sx in (-1, 1):
    g.quad((sx * WX, YS if sx < 0 else YN, 1.2), (0, (YN - YS) * -sx, 0), (0, 0, H - 1.2), 'wall', metres=True); g.box((sx * (WX - .06), (YS + YN) / 2, .6), (.12, YN - YS, 1.2), 'white', .01)
g.quad((-WX, YS, 0), (0, 0, H), (2 * WX, 0, 0), 'wall', metres=True)
edges = [-WX] + [d + s * DW / 2 for d in DOORS for s in (-1, 1)] + [WX]
for i in range(0, len(edges), 2):
    a, b = edges[i], edges[i + 1]; g.quad((a, YN, 0), (b - a, 0, 0), (0, 0, DH), 'white'); g.quad((a, YN - .001, 1.2), (b - a, 0, 0), (0, 0, DH - 1.2), 'wall', metres=True)
g.quad((-WX, YN, DH), (2 * WX, 0, 0), (0, 0, H - DH), 'wall', metres=True)
for k, d in enumerate(DOORS):
    for s in (-1, 1): g.box((d + s * (DW / 2 + .07), YN - .06, DH / 2), (.14, .14, DH), 'dark', .01); g.box((d + s * (DW / 2 - .02), YN - .16, DH / 2 + .3), (.06, .06, DH + .6), 'steel', .004)
    g.box((d, YN - .06, DH + .08), (DW + .28, .14, .16), 'dark', .01)
    up = 2.35 if k == 1 else 0  # the middle door is open
    n = 5
    for q in range(n):
        z0 = up + q * DH / n
        if z0 + .3 < DH + 2.4: g.box((d, YN - .13, z0 + DH / n / 2), (DW - .06, .045, DH / n - .008), 'white', .008); [g.box((d, YN - .155, z0 + DH / n * f), (DW - .1, .012, .018), 'white', .004) for f in (.3, .7)]
    g.quad((d - 1, YN - .8 - 1.2, .0014), (2, 0, 0), (0, 1.9, 0), 'steel'); [g.quad((d + s * 1.05 - .06, YN - 2.1, .0016), (.12, 0, 0), (0, 2.0, 0), 'atlas', cell(0, 3, 0, 0, .12, 1)) for s in (-1, 1)]
    for s in (-1, 1): g.tube((d + s * (DW / 2 + .32), YN - .42, 0), (d + s * (DW / 2 + .32), YN - .42, 1.05), .07, 'yellow', 20); g.tube((d + s * (DW / 2 + .32), YN - .42, .62), (d + s * (DW / 2 + .32), YN - .42, .76), .0712, 'dark', 20, caps=False)
    g.quad((d - .45, YN - .2, DH + .55), (.9, 0, 0), (0, 0, .9), 'atlas', cell(k + 1, 3)); g.box((d + DW / 2 + .75, YN - .1, 1.45), (.3, .16, .42), 'white', .015)
    for q, c in ((.09, 'red'), (0, 'dark'), (-.09, 'dark')): g.tube((d + DW / 2 + .75, YN - .18, 1.45 + q), (d + DW / 2 + .75, YN - .205, 1.45 + q), .025, c, 12)
# trailer interior behind the open door
g.quad((-1.25, YN, .02), (2.5, 0, 0), (0, 9, 0), 'plywood', metres=True)
for s in (-1, 1): g.quad((s * 1.25, YN + (0 if s > 0 else 9), 0), (0, 9 * s, 0), (0, 0, 2.7), 'white')
g.quad((-1.25, YN, 2.7), (0, 9, 0), (2.5, 0, 0), 'sky'); g.quad((-1.25, YN + 9, 0), (2.5, 0, 0), (0, 0, 2.7), 'white')
# columns, trusses, purlins, roof with skylight openings
for y in np.arange(-2.0, YN, 7.0):
    for sx in (-1, 1):
        x = sx * (WX - .35); g.box((x, y, H / 2), (.012, .28, H), 'white', .002)
        for e in (-1, 1): g.box((x + e * .14, y, H / 2), (.018, .28, H), 'white', .003)
        g.box((x, y, .6), (.34, .34, 1.2), 'yellow', .01); g.quad((x - sx * .1706, y + sx * -.17, 0), (0, sx * .34, 0), (0, 0, 1.2), 'atlas', cell(0, 3, 0, 0, .33, 1)) if sx < 0 else g.quad((x - .1706, y + .17, 0), (0, -.34, 0), (0, 0, 1.2), 'atlas', cell(0, 3, 0, 0, .33, 1))
    for z in (H - 1.15, H - .25): g.box((0, y, z), (2 * WX - .8, .12, .12), 'white', .006)
    n = 20
    for i in range(n):
        x0 = -WX + .4 + i * (2 * WX - .8) / n; x1 = x0 + (2 * WX - .8) / n; g.tube((x0, y, H - (1.15 if i % 2 else .25)), (x1, y, H - (.25 if i % 2 else 1.15)), .028, 'white', 8, caps=False)
SKY = [(-1.1, 1.1), (-7.4, -5.6), (5.6, 7.4)]
xs = [-WX, -7.4, -5.6, -1.1, 1.1, 5.6, 7.4, WX]
for i in range(0, 8, 2): g.quad((xs[i], YS, H), (0, YN - YS, 0), (xs[i + 1] - xs[i], 0, 0), 'wall', metres=True)
for a, b in SKY:
    y = YS
    while y < YN: g.quad((a, y, H), (0, min(3.6, YN - y), 0), (b - a, 0, 0), 'wall', metres=True) if y + 3.6 < YN + 3 else 0; y += 7.0
for x in np.arange(-WX + 1, WX, 1.5): g.box((x, (YS + YN) / 2, H - .1), (.06, YN - YS, .14), 'white', .004)
# sprinkler mains, drops, cable tray, lights
for x in (-3.1, 3.1):
    g.tube((x, YS, 8.45), (x, YN, 8.45), .045, 'red', 14)
    for y in np.arange(YS + 1, YN, 3.0): g.tube((x, y, 8.45), (x, y, 8.2), .013, 'red', 8); g.tube((x, y, 8.2), (x, y, 8.185), .035, 'steel', 10); g.box((x, y, 8.95), (.012, .012, .95), 'steel', .002)
g.box((0.9, (YS + YN) / 2, 8.62), (.3, YN - YS, .012), 'steel', .003); [g.box((0.9 + e * .15, (YS + YN) / 2, 8.65), (.008, YN - YS, .07), 'steel', .002) for e in (-1, 1)]
[g.tube((0.9 + e, YS, 8.645), (0.9 + e, YN, 8.645), .014, 'dark', 8) for e in (-.09, -.05, 0, .06)]
LIGHTS = [(x, y) for x in (0.0, -5.6, 5.6) for y in np.arange(YS + 2.2, YN - 1, 4.2)]
for x, y in LIGHTS:
    g.box((x, y, 8.12), (.2, 1.5, .07), 'white', .01); g.quad((x - .08, y + .7, 8.084), (.16, 0, 0), (0, -1.4, 0), 'lamp')
    for e in (-.6, .6): g.tube((x, y + e, 8.15), (x, y + e, 8.85), .003, 'steel', 5, caps=False)
# aisle sign, load signs, row-end barriers, floor letters
for y, f in ((Y0 - .35, 1), (YE + .35, -1)):
    g.box((0, y, 6.35), (1.1, .03, 1.1), 'white', .006); g.quad((-.52 * f, y - f * .0165, 5.83), (1.04 * f, 0, 0), (0, 0, 1.04), 'atlas', cell(0, 2)); [g.tube((e, y, 6.9), (e, y, 8.85), .004, 'steel', 6) for e in (-.45, .45)]
for s in (-1, 1):
    xc = s * (AISLE + DEPTH / 2)
    for y, f in ((Y0 - .062, 1), (YE + .062, -1)): g.box((xc, y, 2.0), (.42, .01, .42), 'white', .003); g.quad((xc - .2 * f, y - f * .0058, 1.8), (.4 * f, 0, 0), (0, 0, .4), 'atlas', cell(1, 2))
    for y in (Y0 - .42, YE + .42):
        for x in (s * (AISLE - .05), s * (AISLE + 2 * DEPTH + .3)): g.tube((x, y, 0), (x, y, .55), .055, 'yellow', 18); g.box((x, y, .006), (.2, .2, .012), 'yellow', .004)
        for z in (.18, .42): g.tube((s * (AISLE - .05), y, z), (s * (AISLE + 2 * DEPTH + .3), y, z), .042, 'yellow', 18)
# staged pallets near the docks
for x, y, a in ((-4.2, YE + 3.4, 1), (-5.7, YE + 3.5, 1), (4.4, YE + 3.6, -1), (6.0, YE + 3.4, -1), (7.5, YE + 3.5, -1)): load(g, x, y, 0, a, 1.5, True);
for k in range(9): pallet(g, 8.2 + rng.normal(0, .02), YE + 6.4 + rng.normal(0, .02), k * .144, rng.normal(0, .03))

obs = [(g, 4096), (R_, 4096), (G_L, 4096), (G_R, 4096), (G_O, 2048), (R_O, 2048)]
for q, r in obs: q.build(r, MATS)

# ---------- scanned props ----------
def prop(name, loc, rz=0, scale=1):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/models/{name}/m.gltf'); new = [o for o in bpy.data.objects if o not in before]
    e = bpy.data.objects.new('prop_' + name, None); sc.collection.objects.link(e)
    for o in new:
        if o.parent is None: o.parent = e
    e.location = loc; e.rotation_euler.z = rz; e.scale = (scale,) * 3; bpy.context.view_layer.update()
    pts = np.array([o.matrix_world @ v.co for o in new if o.type == 'MESH' for v in o.data.vertices]); print('@@ prop', name, 'min', pts.min(0).round(2), 'max', pts.max(0).round(2)); return e
prop('korean_fire_extinguisher_01', (-2.2, YE + 1.05, 0), .4); prop('WetFloorSign_01', (.95, Y0 + 13.4, 0), .5); prop('hand_truck', (3.3, YE + 1.2, 0), 2.6)
prop('industrial_pastic_container', (-3.0, YE + 1.2, 0), .2); prop('security_camera_01', (1.2, Y0 - .5, 6.9), 3.0); prop('cardboard_box_01', (-4.1, YE + 1.4, 0), .5)

# ---------- light ----------
for x, y in LIGHTS:
    l = bpy.data.lights.new('led', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = .16, 1.4; l.energy = 95; l.color = (1, .95, .87); o = bpy.data.objects.new('led', l); o.location = (x, y, 8.06); sc.collection.objects.link(o)
s = bpy.data.lights.new('sun', 'SUN'); s.energy = 9; s.angle = .012; s.color = (1, .93, .82); o = bpy.data.objects.new('sun', s); o.rotation_euler = (math.radians(24), math.radians(9), 0); sc.collection.objects.link(o)
w = bpy.data.worlds.new('w'); sc.world = w; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.62, .8, 1, 1); bg.inputs[1].default_value = 2.2
os.makedirs(ROOT + '/build', exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=ROOT + '/build/aisle.blend'); print('@@ saved')
