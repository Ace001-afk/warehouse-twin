"""The project's own pallet loads, robot shelves and bulk goods.
blender -b --factory-startup -P tools/models.py -- <unit,unit,...|all> [output folder]
Loads fit a rack slot: about .96 m deep (x), 1.16 m wide (y), up to 1.4 m high. The aisle side is -x."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

def pallet(g, x=.94, y=1.14):
    for i in range(6): w = .125 if i in (0, 5) else .10; g.box((-x / 2 + w / 2 + i * (x - w) / 5, 0, .134), (w, y, .020), 'wood', .003)
    for q in (-1, 0, 1):
        g.box((0, q * (y / 2 - .05), .115), (x, .10, .018), 'wood', .003); g.box((0, q * (y / 2 - .05), .011), (x, .10, .020), 'wood', .003)
        for p in (-1, 0, 1): g.box((p * (x / 2 - .06), q * (y / 2 - .05), .0635), (.12, .10, .085), 'wood', .004)
    g.decal((-x / 2 - .0006, .035, .040), (0, -.07, 0), (0, 0, .045), (2, 1), 'wood', fine=True)
TOP = .145

def carton(g, c, s, turn=0, label=None, mark=None, tint=''):
    """Taped carton: flap seam, tape running over the edge, label and printed marks on the -x face and one end."""
    x, y, z = s; m = 'card' + tint
    with g.at(c[0], c[1], c[2], turn):
        g.box((0, 0, 0), (x - .004, y - .004, z - .003), m, .006); g.tone = g.parts[-1][4]; L = max(x, y); q = (y - .002, .052) if y >= x else (x - .002, .052); al = y >= x; e = z / 2 - .0012
        tape = 'film:#a98350'; g.box((0, 0, e), (.052, y - .003, .0014) if al else (x - .003, .052, .0014), tape, 0); d = (y if al else x) / 2 - .0016
        for k in (-1, 1): g.box((0, k * d, z / 2 - .04) if al else (k * d, 0, z / 2 - .04), (.052, .0014, .08) if al else (.0014, .052, .08), tape, 0, fine=True)
        if label is not None: w = min(.13, y * .4, z * .6); g.decal((-x / 2 + .0008, y * .10, -z * .28), (0, -w, 0), (0, 0, w), ('a', label % 4, 0)); g.decal((x / 2 - .0008, -y * .1, -z * .28), (0, w, 0), (0, 0, w), ('a', (label + 1) % 4, 0), fine=True); g.decal((-x * .1, -y / 2 + .0008, -z * .28), (w, 0, 0), (0, 0, w), ('a', (label + 2) % 4, 0))
        if mark is not None: w = min(.13, y * .36, z * .6); g.decal((-x / 2 + .0008, y * .46, -z * .30), (0, -w, 0), (0, 0, w), ('a', mark % 4, 1), m); g.decal((-x * .46, -y / 2 + .0008, -z * .30), (w, 0, 0), (0, 0, w), ('a', (mark + 1) % 4, 1), m, fine=True); g.decal((x * .46, y / 2 - .0008, -z * .30), (-w, 0, 0), (0, 0, w), ('a', (mark + 2) % 4, 1), m, fine=True)

def strap(g, axis, at, half, z0, z1, mat='plastic:#1c1d20'):
    w = .014; t = .0016
    if axis == 'x':
        for k in (-1, 1): g.box((k * half, at, (z0 + z1) / 2), (t, w, z1 - z0), mat, 0, fine=True)
        g.box((0, at, z1), (half * 2, w, t), mat, 0, fine=True)
    else:
        for k in (-1, 1): g.box((at, k * half, (z0 + z1) / 2), (w, t, z1 - z0), mat, 0, fine=True)
        g.box((at, 0, z1), (w, half * 2, t), mat, 0, fine=True)

def load_boxes(g):
    """Mixed cartons, as they come from several suppliers."""
    pallet(g); r = g.rng; tints = ['', ':#efe0cc', ':#ffeeda', ':#d8c4ac']; n = 0; z = TOP
    rows = [((2, 3), .34), ((2, 2), .30), ((3, 3), .26), ((2, 2), .30)]
    for l, ((nx, ny), h) in enumerate(rows):
        for i in range(nx):
            for j in range(ny):
                n += 1
                if l == 3 and (i, j) in ((1, 1),): r.random(3); continue
                hh = h - (r.random() * .05 if l == 3 else 0); X, Y = .92 / nx, 1.12 / ny; carton(g, ((i + .5) * X - .46 + (r.random() - .5) * .008, (j + .5) * Y - .56 + (r.random() - .5) * .008, z + hh / 2), (X - .006, Y - .006, hh - .002), (r.random() - .5) * 2.4, n if r.random() < .7 else None, n if r.random() < .6 else None, tints[int(r.integers(4))])
        z += h

def load_tower(g):
    """Forty equal cartons in turned layers under stretch film, with corner boards."""
    pallet(g); z = TOP; h = .235
    for l in range(5):
        a = l % 2
        for i in range(2):
            for j in range(4):
                X, Y = .46, .28; carton(g, ((i + .5) * X - .46, (j + .5) * Y - .56, z + h / 2), (X - .003, Y - .003, h - .001), 180 if (i + a) % 2 else 0, i + j + l, i + j if (i + j + l) % 2 else None, ':#f6ead8')
        z += h
    for sx in (-1, 1):
        for sy in (-1, 1): g.box((sx * .466, sy * .545, (TOP + z) / 2), (.005, .05, z - TOP), 'card:#e6dccb', .001); g.box((sx * .445, sy * .5665, (TOP + z) / 2), (.05, .005, z - TOP), 'card:#e6dccb', .001)
    for q in (.33, .72):
        for k in (-1, 1): g.box((k * .4695, 0, TOP + (z - TOP) * q), (.0016, 1.14, .15), 'film:#a9927a', 0); g.box((0, k * .570, TOP + (z - TOP) * q), (.94, .0016, .15), 'film:#a9927a', 0)
    g.box((0, 0, z + .002), (.93, 1.13, .004), 'card:#e6dccb', .001); strap(g, 'x', -.28, .4715, .13, z + .005); strap(g, 'x', .28, .4715, .13, z + .005)

def load_wrapped(g):
    """Flat-pack furniture, boarded and wound in film."""
    pallet(g); z = TOP
    for i, h in enumerate((.10, .10, .13, .10, .13, .10, .13)): x = .90 - (i % 3) * .012; carton(g, (0, (i % 2 - .5) * .012, z + h / 2), (x, 1.10 - (i % 2) * .016, h - .002), 0, i if i % 2 else None, None if i % 2 else i, ':#eadbc6'); z += h
    H = z - TOP
    a, b, c = .4665, .5675, .03; O = [(sx * (a - c) + c * math.cos(q), sy * (b - c) + c * math.sin(q)) for sx, sy, q0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for q in (math.radians(q0 + e) for e in (0, 30, 60, 90))]
    for i in range(5): j = 1 + .0016 * (i % 2); g.prism([(x * j, y * j) for x, y in O], H * .21, 'film:#8f9ea6', (0, 0, TOP + H * (.13 + i * .185)), 'xy', .004)
    for sx in (-1, 1):
        for sy in (-1, 1): g.box((sx * .448, sy * .549, TOP + H / 2), (.030, .030, H), 'card:#e6dccb', .010)
    g.box((0, 0, z + .009), (.90, 1.10, .018), 'wood', .003)
    for q in (-.36, 0, .36): strap(g, 'x', q, .470, .13, z + .0195, 'plastic:#e9e6dc')
    strap(g, 'y', 0, .571, .13, z + .021, 'plastic:#e9e6dc'); g.decal((-.4712, .11, TOP + H * .40), (0, -.22, 0), (0, 0, .22), (2, 3))

def crate(g, c, col, top, mark):
    X, Y, H = .455, .375, .272; t = .016
    with g.at(*c):
        m = 'plastic:' + col
        for k in (-1, 1):
            g.box((k * (X / 2 - t / 2), 0, .055), (t, Y, .11), m, .004, seg=1); g.box((k * (X / 2 - t / 2), 0, H - .021), (t, Y, .042), m, .006, seg=1); g.box((0, k * (Y / 2 - t / 2), .055), (X, t, .11), m, .004, seg=1); g.box((0, k * (Y / 2 - t / 2), H - .021), (X, t, .042), m, .006, seg=1)
            g.box((k * (X / 2 - t * .75), 0, .17), (t * .6, Y * .60, .13), m, .002, seg=1); g.box((0, k * (Y / 2 - t * .75), .17), (X * .66, t * .6, .13), m, .002, seg=1)
            for q in (-1, 1): g.box((k * (X / 2 - .016), q * (Y / 2 - .016), H / 2), (.034, .034, H - .002), m, .010, seg=1); g.box((k * (X / 2 - t / 2), q * Y * .31, .17), (t, .012, .13), m, 0, fine=True); g.box((q * X * .34, k * (Y / 2 - t / 2), .17), (.012, t, .13), m, 0, fine=True)
        if mark: g.decal((-X / 2 + .0032, .085, .108), (0, -.17, 0), (0, 0, .125), (0, 1), m, (0, .2, 1, .8)); g.decal((-.085, -Y / 2 + .0032, .108), (.17, 0, 0), (0, 0, .125), (0, 1), m, (0, .2, 1, .8))
        g.box((0, 0, .20 if not top else .10), (X - .03, Y - .03, .006), 'dark', 0)
        if top:
            for i in range(5):
                for j in range(4):
                    p = ((i - 2) * .082, (j - 1.5) * .083, .10)
                    if g.lo:
                        if (i + j) % 2 == 0: g.cyl((p[0], p[1], .10), (p[0], p[1], .268), .024, 'plastic:#d8dcd8', 12)
                        else: g.rng.random(3)
                        continue
                    g.lathe([(.033, .070), (.028, .108), (.013, .146)], 'plastic:#2c5a48', p, n=8); g.lathe([(.0165, .145), (.0165, .167), (0, .169)], 'plastic:#e4e2d8', p, n=8)

def load_crates(g):
    pallet(g); g.box((0, 0, .150), (.93, 1.13, .008), 'card:#d9c8b0', .001)
    for l in range(4):
        for i in range(2):
            for j in range(3): r = g.rng.random(3); crate(g, ((i - .5) * .466 + (r[0] - .5) * .005, (j - 1) * .381 + (r[1] - .5) * .005, .155 + l * .274), '#1c5b46' if l != 2 else '#c98a12', l == 3, True)
    for z in (.62, 1.08): strap(g, 'x', 0, .468, z, z, 'plastic:#1c1d20')

def drum(g, x, y, z, col, turn, k=1.0):
    R, H = .234 * k, .70 * k; P = [(0, .012), (R - .022, .012), (R - .012, 0), (R, .004), (R, .022), (R - .008, .030)]
    for h in (.30, .64): P += [(R - .008, H * h - .022), (R + .001, H * h - .008), (R + .001, H * h + .008), (R - .008, H * h + .022)]
    P += [(R - .008, H - .03), (R, H - .022), (R, H - .004), (R - .008, H), (R - .016, H - .004), (R - .020, H - .018), (0, H - .018)]
    with g.at(x, y, z, turn):
        g.lathe(P, 'paint:' + col, n=48); g.lathe([(R - .010, H - .012), (R + .005, H - .010), (R + .007, H - .002), (R + .002, H + .005), (R - .012, H + .003)], 'galv', n=48, fine=True)
        g.cyl((-R + .07, 0, H - .018), (-R + .07, 0, H - .004), .030, 'galv', 20); g.cyl((-R + .07, 0, H - .006), (-R + .07, 0, H + .004), .018, 'dark', 12, fine=True); g.cyl((R - .06, 0, H - .018), (R - .06, 0, H - .006), .016, 'galv', 14, fine=True)
        g.decal((-R + .0055, 0, H * .355), (.21 * k, 0, 0), (0, 0, .175 * k), (0, 0), bend=R - .0062); a = 2.36; g.decal(((R - .006) * math.cos(a), (R - .006) * math.sin(a), H * .36), (.13 * k, 0, 0), (0, 0, .13 * k), (1, 0), 'paint:' + col, bend=R - .0058)

def load_drums(g):
    pallet(g); c = ['#1b4e8f', '#1b4e8f', '#c9cbc8', '#1b4e8f']
    for i in range(4): drum(g, (i % 2 - .5) * .474, (i // 2 - .5) * .56, TOP, c[i], (-18, 14, 20, -9)[i])
    z = TOP + .53; e = .235; S = [(-e - .237 + .06, -.28 - .20, z), (-.475, -.28, z), (-.475, .28, z), (-.42, .47, z), (-.237, .518, z), (.237, .518, z), (.42, .47, z), (.475, .28, z), (.475, -.28, z), (.42, -.47, z), (.237, -.518, z), (-.237, -.518, z), (-.42, -.47, z)]
    g.pipe(S[1:], .004, 'plastic:#e39a18', .08, 6, True, fine=True); g.box((0, 0, TOP + .702), (.60, .74, .012), 'wood', .003)

def load_sacks(g):
    pallet(g); h = .152; z = TOP; r = g.rng
    for l in range(6):
        a = l % 2; L = [(-.235, -.375, 0), (-.235, 0, 0), (-.235, .375, 0), (.235, -.28, 90), (.235, .28, 90)] if not a else [(.235, -.375, 0), (.235, 0, 0), (.235, .375, 0), (-.235, -.28, 90), (-.235, .28, 90)]
        for x, y, t in L:
            j = (r.random(4) - .5); W, D = (.485, .392) if not t else (.56, .485); X, Y = (W, D) if not t else (.485, .575)
            with g.at(x + j[0] * .014, y + j[1] * .014, z + h * .5, j[2] * 4):
                g.blob((0, 0, 0), (X, Y, h * 1.24), 'weave:#d9d1bb' if (l + int(x > 0)) % 3 else 'weave:#cfc4a6', .30, 24, 10, .035); g.tone = g.parts[-1][4]
                if l == 5: g.drape((-.15, -.15, h * .62), (.30, 0, 0), (0, .30, 0), (2, 0) if x < 0 else (3, 0), g.parts[-1][3])
                elif t: s = -1 if x < 0 else 1; g.drape((s * X * .5, -s * .17 if s > 0 else .17, -.050), (0, s * .34, 0), (0, 0, .10), (2, 0), g.parts[-1][3], (0, .50, 1, .88))
                if not t:
                    f = -1 if x < 0 else 1; g.pipe([(f * X * .504, -Y * .38, 0), (f * X * .504, Y * .38, 0)], .0022, 'plastic:#b5322a', 0, 5, fine=True)
        z += h * .985

def load_tank(g):
    """Bulk liquid container in a tube cage on a steel pallet."""
    X, Y, Z0, H = .93, 1.13, .17, .98
    for y in (-1, 0, 1): g.box((0, y * (Y / 2 - .06), .05), (X, .10, .10), 'galv' if y else 'dark', .012);
    g.box((0, 0, .125), (X, Y, .035), 'galv', .012); g.box((0, 0, .148), (X - .04, Y - .04, .02), 'galv', .006)
    t = 'plastic:#dfe5e4'; g.box((0, 0, Z0 + H / 2), (X - .05, Y - .05, H), t, .085, seg=5)
    for y in (-.32, .32): g.box((0, y, Z0 + H / 2), (X - .042, .035, H - .22), t, .012, fine=True)
    z = Z0 + H; g.lathe([(.155, -.02), (.150, .016), (.125, .022), (.125, .012)], t, (0, 0, z), n=36); g.lathe([(.122, 0), (.122, .040), (.112, .048), (.05, .050), (.045, .060), (0, .060)], 'plastic:#b3261e', (0, 0, z), n=30)
    for i in range(12): a = i * math.pi / 6; g.box((.122 * math.cos(a), .122 * math.sin(a), z + .022), (.012, .016, .036), 'plastic:#b3261e', .003, (0, 0, math.degrees(a)), fine=True)
    r = .0085; hx, hy = X / 2 - .010, Y / 2 - .010
    for k in range(6): q = .20 + k * .182; g.pipe([(-hx, -hy, q), (hx, -hy, q), (hx, hy, q), (-hx, hy, q)], r, 'galv', .06, 8, True)
    for k in range(6):
        y = -hy + .10 + k * (2 * hy - .20) / 5
        for s in (-1, 1): g.pipe([(s * (hx - .012), y, .14), (s * (hx - .012), y, 1.12)], r, 'galv', .05, 8)
    for k in range(5):
        x = -hx + .10 + k * (2 * hx - .20) / 4
        for s in (-1, 1): g.pipe([(x, s * (hy - .012), .14), (x, s * (hy - .012), 1.12)], r, 'galv', .05, 8)
    for y in (-.22, .22): g.pipe([(-hx + .01, y, 1.12), (-hx + .03, y, z + .012), (hx - .03, y, z + .012), (hx - .01, y, 1.12)], r, 'galv', .03, 8)
    g.box((-X / 2 - .002, 0, .235), (.05, .16, .12), 'dark', .010); g.cyl((-X / 2 - .02, 0, .225), (-X / 2 - .06, 0, .225), .034, 'plastic:#b3261e', 20); g.box((-X / 2 - .03, 0, .280), (.022, .10, .016), 'plastic:#b3261e', .005, (0, 0, 20), fine=True)
    g.box((-hx - .010, .18, .72), (.004, .34, .34), 'galv', .002); g.decal((-hx - .0125, .335, .565), (0, -.31, 0), (0, 0, .31), (1, 1)); g.box((-hx - .010, -.24, .62), (.004, .17, .17), 'galv', .002, fine=True); g.decal((-hx - .0125, -.165, .545), (0, -.15, 0), (0, 0, .15), (1, 0), 'plastic:#f4f4f0')

def barrel(g, x, y, z, turn=0, k=1.0, lying=False):
    """Oak barrel: separate staves, riveted hoops, planked head."""
    R, r, H = .234 * k, .192 * k, .76 * k; n = 22; rad = lambda h: r + (R - r) * (1 - (2 * h / H - 1) ** 2); zs = [0, .10, .24, .38, .5, .62, .76, .90, 1] if not g.lo else [0, .35, .65, 1]; n = 10 if g.lo else n
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ (Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, -H / 2)) if lying else Matrix()); g.stack.append(g.stack[-1] @ M)
    for i in range(n):
        a0, a1 = (i + .02) * 2 * math.pi / n, (i + .98) * 2 * math.pi / n; V, F, UV = [], [], []; j = (g.rng.random() - .5) * .003; am = (a0 + a1) / 2
        for q in zs:
            h = q * H; p = rad(h) + j; V += [((p - .004) * math.cos(a0), (p - .004) * math.sin(a0), h), (p * math.cos(a0 * .85 + a1 * .15), p * math.sin(a0 * .85 + a1 * .15), h), (p * math.cos(a0 * .15 + a1 * .85), p * math.sin(a0 * .15 + a1 * .85), h), ((p - .004) * math.cos(a1), (p - .004) * math.sin(a1), h)]
        for c in range(len(zs) - 1):
            for e in range(3): F.append([c * 4 + e, c * 4 + e + 1, c * 4 + e + 5, c * 4 + e + 4]); w = 2 * math.pi * R / n / 3; UV += [(zs[c] * H, e * w), (zs[c] * H, (e + 1) * w), (zs[c + 1] * H, (e + 1) * w), (zs[c + 1] * H, e * w)]
        g.add(V, F, UV, 'wood:#80552f')
    g.lathe([(r * .99, 0), (r * .99, H * .999)], 'dark', n=24, fine=True)
    for h, w in ((.012, .036), (.145, .034), (.30, .034)):
        for up in (0, 1): a = (h if not up else 1 - h) * H; b = a + (w * k if not up else -w * k); a, b = min(a, b), max(a, b); g.lathe([(rad(a) + .001, a), (rad(a) + .0045, a + .001), (rad(b) + .0045, b - .001), (rad(b) + .001, b)], 'galv' if g.lo else 'steel', n=44)
    for e in (.022 * k, H - .022 * k):
        for i in range(5):
            w = r * 2 / 5; q = r * .985; y0 = max(-q, -r + i * w + .0006); y1 = min(q, -r + (i + 1) * w - .0006); A = [y0 + (y1 - y0) * u / 5 for u in range(6)]; R_ = [(math.sqrt(max(0, q * q - y * y)), y) for y in A]; O = [p for p in R_] + [(-x, y) for x, y in R_[::-1]]; O = [p for j, p in enumerate(O) if math.dist(p, O[j - 1]) > 1e-4]; g.prism(O, .016, 'wood:#8d6238', (0, 0, e), 'xy', .0008)
    g.lathe([(r - .016, H - .001), (r, H), (r - .002, H - .012)], 'wood:#6b4526', n=30, fine=True); g.cyl((R * .985, 0, H / 2), (R * 1.03, 0, H / 2), .020 * k, 'wood:#4a3018', 14, fine=True); g.stack.pop()

def load_barrels(g):
    pallet(g)
    for i in range(4): barrel(g, (i % 2 - .5) * .475, (i // 2 - .5) * .55, TOP, (20, 75, 130, 200)[i])

def product(g, x, y, z, w, d, h, kind, t):
    """One thing on a shelf, front towards -y of its local frame."""
    if kind == 0: g.box((x, y, z + h / 2), (w, d, h), 'plastic:' + ['#c9302c', '#1f5fa8', '#2e8b57', '#e0a100', '#e8e4da', '#7a3e9d', '#16a0a0', '#d9622b'][t % 8], .003); g.decal((x - w / 2 + .003, y - d / 2 - .0008, z + .003), (w - .006, 0, 0), (0, 0, h - .006), (t % 4, 2), None, ((t // 4 % 2) * .5, (t // 8 % 2) * .5, (t // 4 % 2) * .5 + .5, (t // 8 % 2) * .5 + .5))
    elif kind == 1: r = min(w, d) / 2; g.lathe([(0, 0), (r * .94, 0), (r, .006), (r, h * .66), (r * .5, h * .84), (r * .42, h * .85), (r * .42, h), (0, h)], 'plastic:' + ['#e8e4da', '#2e8b57', '#d9622b', '#1f5fa8'][t % 4], (x, y, z), n=14)
    elif kind == 2:
        k = max(2, int(w / .03))
        for i in range(k): q = h * (.78 + .22 * g.rng.random()); g.box((x - w / 2 + (i + .5) * w / k, y, z + q / 2), (w / k - .0015, d, q), 'plastic:' + ['#8a2c2a', '#24446b', '#d9d2c0', '#2d5b45', '#c08a1e', '#3a3d42'][(t + i * 5) % 6], .002)
    else: g.box((x, y, z + h * .42), (w, d, h * .84), 'card', .004); g.decal((x - w * .3, y - d / 2 - .0008, z + h * .12), (min(w * .6, h * .6), 0, 0), (0, 0, min(w * .6, h * .6)), ('a', t % 4, 0), fine=True)

def pod0(g):
    """Robot shelf: aluminium frame, grey cloth bins open on both long sides."""
    X, Y, Z0, Z1 = .72, .92, .32, 2.16; r = g.rng; tiers = [.36, .74, 1.06, 1.36, 1.64, 1.90]
    for sx in (-1, 1):
        for sy in (-1, 1): g.box((sx * (X / 2 - .014), sy * (Y / 2 - .014), Z1 / 2), (.028, .028, Z1), 'galv', .004); g.box((sx * (X / 2 - .014), sy * (Y / 2 - .014), .012), (.05, .05, .024), 'dark', .005)
    g.box((0, 0, .315), (X - .02, Y - .02, .035), 'steel', .004); g.box((0, 0, .285), (.46, .46, .03), 'dark', .006); g.box((0, 0, Z1 + .004), (X, Y, .022), 'plastic:#1f6f8f', .006)
    g.box((0, 0, (Z0 + Z1) / 2), (.012, Y - .05, Z1 - Z0), 'plastic:#6c7a80', .001)
    for sy in (-1, 1): g.box((0, sy * (Y / 2 - .018), (Z0 + Z1) / 2 + .01), (X - .055, .010, Z1 - Z0 - .03), 'weave:#33809f', .001); g.decal((-sy * -.13 if sy < 0 else .13, sy * (Y / 2 - .0122), 1.18), (.26 * (1 if sy < 0 else -1), 0, 0), (0, 0, .26), (3, 3)); g.box((0, sy * (Y / 2 - .012), .80), (X - .05, .012, .03), 'galv', .002, fine=True); g.box((0, sy * (Y / 2 - .012), 1.70), (X - .05, .012, .03), 'galv', .002, fine=True)
    for i, z in enumerate(tiers):
        g.box((0, 0, z - .008), (X - .012, Y - .055, .014), 'plastic:#aeb8bb', .003); top = (tiers + [2.14])[i + 1] - z - .03
        for s in (-1, 1):
            g.box((s * (X / 2 - .008), 0, z + .010), (.010, Y - .058, .040), 'plastic:#1f6f8f', .003); nb = 3 if i % 2 else 4; w = (Y - .06) / nb
            for b in range(nb):
                y = -Y / 2 + .03 + (b + .5) * w
                if b: g.box((s * .185, y - w / 2, z + top * .40), (.32, .006, top * .8), 'plastic:#6c7a80', .001)
                g.decal((s * (X / 2 - .0024), y + s * -.028, z - .004), (0, s * .056, 0), (0, 0, .028), ('a', 2, 2), None, ((b % 2) * .5, (i % 4) * .25, (b % 2) * .5 + .5, (i % 4) * .25 + .25), fine=True)
                kind = int(r.choice([0, 0, 0, 1, 2, 3])); t = int(r.integers(32)); full = r.random()
                if full < .10: continue
                with g.at(s * .235, y, z, 90 if s > 0 else -90):
                    if kind in (0, 1):
                        m = int(r.integers(1, 4)) if not g.lo else 1; pw = (w - .03) / m; hh = top * (.5 + .42 * r.random())
                        if g.lo: r.random(2)
                        for q in range(m): product(g, -w / 2 + .015 + (q + .5) * pw, 0, 0, pw - .006, min(.20, pw * 1.6), hh * (.9 + .1 * r.random()), kind, t + (q * 3 if r.random() < .4 else 0))
                    else: product(g, 0, 0, 0, w - .03, .20, top * .85, kind, t)

def podbot(g):
    """Low lifting robot that drives under a shelf."""
    X, Y, H = .56, .78, .20; body = 'paint:#e6e8e8'; c = .11; O = [(-X / 2 + c, -Y / 2), (X / 2 - c, -Y / 2), (X / 2, -Y / 2 + c), (X / 2, Y / 2 - c), (X / 2 - c, Y / 2), (-X / 2 + c, Y / 2), (-X / 2, Y / 2 - c), (-X / 2, -Y / 2 + c)]; sc = lambda k: [(x * k, y * k) for x, y in O]
    g.prism(sc(.985), .050, 'rubber', (0, 0, .055), 'xy', .010); g.prism(O, .095, body, (0, 0, .128), 'xy', .018); g.prism(sc(1.004), .010, 'glow:#35c6ff', (0, 0, .092), 'xy', .002); g.prism(sc(.93), .012, 'dark', (0, 0, .180), 'xy', .004)
    g.lathe([(.205, .186), (.205, .200), (.198, .206), (.06, .206), (.055, .202), (0, .202)], 'steel', n=44); g.lathe([(.190, .2065), (.190, .213), (.120, .213), (.120, .2065)], 'rubber', n=44)
    for i in range(8): a = i * math.pi / 4; g.cyl((.092 * math.cos(a), .092 * math.sin(a), .206), (.092 * math.cos(a), .092 * math.sin(a), .210), .008, 'dark', 8, fine=True)
    for s in (-1, 1):
        g.box((0, s * (Y / 2 - .002), .135), (.24, .012, .040), 'glass', .004); g.box((0, s * (Y / 2 + .002), .068), (X - 2 * c, .016, .030), 'plastic:#e39a18', .006); g.cyl((s * (X / 2 - .035), 0, .058), (s * (X / 2 + .006), 0, .058), .058, 'rubber', 28); g.cyl((s * (X / 2 + .004), 0, .058), (s * (X / 2 + .010), 0, .058), .026, 'steel', 16)
        for q in (-1, 1): g.cyl((q * .15 - .02, s * .28, .032), (q * .15 + .02, s * .28, .032), .032, 'rubber', 16); g.box((q * .20, s * (Y / 2 - .050), .150), (.05, .012, .016), 'glow:#ffb43a' if s > 0 else 'glow:#ff4a3a', .003, (0, 0, -s * q * 45), fine=True)
    g.cyl((.20, -.29, .184), (.20, -.29, .196), .018, 'plastic:#c81e1e', 16); g.decal((-.215, .165, .1868), (.10, 0, 0), (0, .10, 0), (3, 3))

def prop_drums(g):
    g.coarse = True
    c = ['#1b4e8f', '#1b4e8f', '#c9cbc8', '#1f6b3a', '#1b4e8f', '#c81e1e']; k = 0
    for i in range(3):
        with g.at((i - 1) * 1.62, -.62, 0, (2, -3, 1)[i]):
            pallet(g)
            for q in range(4): k += 1; drum(g, (q % 2 - .5) * .474, (q // 2 - .5) * .56, TOP, c[i * 2 % 6], q * 37)
    for i in range(2):
        with g.at((i - .5) * 1.75, .92, 0, 88 + i * 5):
            pallet(g)
            for q in range(4 if i else 3): drum(g, (q % 2 - .5) * .474, (q // 2 - .5) * .56, TOP, c[3 - i], q * 51)
def prop_tanks(g):
    for s in (-1, 1):
        with g.at(s * .56, 0, 0, 90 + s * 2): load_tank(g)
def prop_barrels(g):
    """Two-tier barrel rack."""
    for y in (-.92, 0, .92):
        for x in (-.50, .50): g.box((x, y, .74), (.05, .05, 1.48), 'paint:#23272b', .005)
        for z in (.12, 1.0): g.box((0, y, z), (1.0, .05, .06), 'paint:#23272b', .005)
    for z in (.17, 1.05):
        for x in (-.44, -.10, .10, .44): g.box((x, 0, z), (.05, 1.92, .05), 'wood', .005)
        for y in (-.46, .46):
            for x in (-.27, .27): barrel(g, x, y, z + .25, 0, .98, True)
def prop_pallets(g):
    g.coarse = True
    for i, (x, n, t) in enumerate(((-1.95, 9, 0), (-.68, 5, 2), (.60, 11, -1), (1.88, 7, 1))):
        for k in range(n):
            j = g.rng.random(3) - .5
            with g.at(x + j[0] * .03, j[1] * .03, k * .146, t + j[2] * 2.5): pallet(g)
def prop_timbercrates(g):
    def one(X, Y, H):
        for z in (.05,):
            for y in (-1, 0, 1): g.box((0, y * (Y / 2 - .06), z), (X, .09, .10), 'wood', .005)
        [g.box((0, 0, .10 + (i + .5) * H / 6), (X - .05, Y - .05, H / 6 - .003), 'wood', .003) for i in range(6)]
        for s in (-1, 1):
            for a, L, o in (('x', Y, X), ('y', X, Y)):
                P = lambda u, z: (s * (o / 2 - .014), u, z) if a == 'x' else (u, s * (o / 2 - .014), z); S = lambda u, z: (.024, u, z) if a == 'x' else (u, .024, z)
                g.box(P(0, .145), S(L, .09), 'wood', .003); g.box(P(0, .055 + H), S(L, .09), 'wood', .003); g.box(P(-L / 2 + .045, .10 + H / 2), S(.09, H - .18), 'wood', .003); g.box(P(L / 2 - .045, .10 + H / 2), S(.09, H - .18), 'wood', .003); w = L - .18; h = H - .18; q = math.degrees(math.atan2(h, w)); g.box(P(0, .10 + H / 2), S(math.hypot(w, h) * .96, .08), 'wood', .003, (q, 0, 0) if a == 'x' else (0, -q, 0))
                for u in (-1, 1):
                    for z in (.145, .055 + H): c = P(u * (L / 2 - .045), z); d = (s * .013, 0, 0) if a == 'x' else (0, s * .013, 0); g.cyl(c, [c[i] + d[i] for i in range(3)], .007, 'steel', 8, fine=True)
        for i in range(5): g.box((0, -Y / 2 + (i + .5) * Y / 5, .112 + H), (X, Y / 5 - .006, .022), 'wood', .003)
        m = min(.30, H * .4); g.decal((-X / 2 + .1, -Y / 2 + .0255 - .0014, .10 + H * .53), (m, 0, 0), (0, 0, m), (2, 1), 'wood')
    with g.at(-.62, 0, 0, 2): one(1.12, .92, .82)
    with g.at(.66, .03, 0, -4): one(1.0, .90, .58)
    with g.at(.62, 0, .705, 5): one(.78, .66, .42)
UNITS = {k: (globals()[k], *a) for k, a in dict(load_boxes=(2048, 512, 3), load_tower=(2048, 512, 4), load_wrapped=(2048, 512, 5), load_crates=(2048, 512, 6), load_drums=(2048, 512, 7), load_sacks=(2048, 512, 8), load_tank=(2048, 512, 9), load_barrels=(2048, 512, 10), pod0=(2048, 1024, 11), podbot=(1024, 0, 12), prop_drums=(2048, 0, 13), prop_tanks=(2048, 0, 14), prop_barrels=(2048, 0, 15), prop_pallets=(2048, 0, 16), prop_timbercrates=(2048, 0, 17)).items()}
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; out = a[1] if len(a) > 1 else ROOT + '/web/models'; os.makedirs(out, exist_ok=True)
    for u in (UNITS if a[0] == 'all' else a[0].split(',')): f, r, far, seed = UNITS[u]; produce(u, f, out, r, far, seed)
