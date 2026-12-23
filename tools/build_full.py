"""Full warehouse on the layout in src/sim.js. Blender x = sim x, Blender y = -(sim z). Saves build/full.blend."""
import os, sys, math, numpy as np, bpy
HERE = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(HERE, 'build_aisle.py'); src = open(P, encoding='utf-8').read(); __file__ = P
src = src[:src.index("R_ = Geo('racks'")]
a, b = src.index("            if detail:\n                for e in (-.68, .68):"), src.index('# ---------- goods'); src = src[:a] + '\n' + src[b:]  # location labels are drawn live by the viewer
exec(compile(src, P, 'exec'))
X0, X1, ZN, ZS = -36.0, 60.0, -56.2, 22.0; WX, WZ = X1 - X0, ZS - ZN; CZ = (ZN + ZS) / 2
BAYS, BAY, Y0, LEVELS, TOP = 24, 2.7, 0.0, [0.0, 1.75, 3.5, 5.25], 6.7; H = 10.0; YARD = -1.1
ROWS = [-49.8 + 6.4 * i for i in range(8)]; AISLES = [r + 3.2 for r in ROWS[:-1]]; RX = -24.0; REND = RX + BAYS * BAY; DOCKX = [i * 6.0 for i in range(10)]; COLX = (-14, 3, 20, 37, 54); LAMPX = (-46, -20, 6, 32, 58); INZ = [2.0, 8.0, 14.0]
mat('asphalt', (1.0,) * 3, maps=ph('asphalt_04'), sat=.5); mat('belt', (.030, .031, .033), .62); mat('glow', (.12, .5, 1), emit=4); mat('glass', (.05, .07, .08), .08); mat('foam', (.02, .02, .021), .9); mat('proxy', (.36, .25, .15), .8); mat('grass', (.07, .10, .03), .95)
import geo; geo.TILE['asphalt'] = 5.0; geo.WEIGHT.update(asphalt=1.0)

class G2(Geo):
    """Geo that can be placed: world = M @ local + T, set per batch with at()."""
    def __init__(s, *k): super().__init__(*k); s.mark = 0
    def at(s, M, T):
        for i in range(s.mark, len(s.v)): s.v[i] = s.v[i] @ M.T + T
        n = s.nm if hasattr(s, 'nm') else 0; s.n[n:] = [M @ q for q in s.n[n:]]; s.mark, s.nm = len(s.v), len(s.n)
    def keep(s): s.mark, s.nm = len(s.v), len(s.n)
def z(y): return -y  # sim z -> Blender y
OUT = {}
# ---------- racks: built along y, then laid along x ----------
RM = np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1.0]])
for name, rows in (('racks_a', ROWS[4:6]), ('racks_b', ROWS[6:])):
    g = G2(name, rng)
    for rz in rows:
        rack_row(g, 1.17, -1, True); rack_row(g, -1.17, 1, True)
        for yy, f in ((-.42, 1), (BAYS * BAY + .42, -1)):
            for x in (-1.15, 1.15): g.tube((x, yy, 0), (x, yy, .55), .055, 'yellow', 16); g.box((x, yy, .006), (.2, .2, .012), 'yellow', .004)
            for h in (.18, .42): g.tube((-1.15, yy, h), (1.15, yy, h), .042, 'yellow', 16)
        g.box((.62, BAYS * BAY + .06, 2.0), (.42, .01, .42), 'white', .003); g.quad((.82, BAYS * BAY + .0665, 1.8), (-.4, 0, 0), (0, 0, .4), 'atlas', cell(1, 2))
        g.at(RM, np.array([RX, z(rz), 0]))
    OUT[name] = (g, 4096)
# ---------- floor ----------
g = G2('floor', rng); g.quad((X0, -ZS, 0), (WX, 0, 0), (0, WZ, 0), 'concrete', metres=True)
for x in np.arange(-30, X1, 6.0): g.quad((x, -ZS, .0006), (.008, 0, 0), (0, WZ, 0), 'joint')
for y in np.arange(-16.5, -ZN, 5.5): g.quad((X0, y, .0007), (WX, 0, 0), (0, .008, 0), 'joint')
def line(x0, z0, x1, z1, w=.1):
    if x0 == x1: g.quad((x0 - w / 2, z(max(z0, z1)), .0012), (w, 0, 0), (0, abs(z1 - z0), 0), 'line')
    else: g.quad((min(x0, x1), z(z0) - w / 2, .0012), (abs(x1 - x0), 0, 0), (0, w, 0), 'line')
for q in AISLES:
    for e in (-1.8, 1.8): line(-24.4, q + e, REND + .4, q + e)
for q in (-3.35, .1): line(-29, q, 45.0, q)
for x in (-29, -25.9, 41.6, 44.6): line(x, -51.6, x, -3.4)
for a, b, c, d in ((45.6, -42.4, 59.2, -42.4), (45.6, -13.0, 59.2, -13.0), (45.6, -42.4, 45.6, -13.0), (59.2, -42.4, 59.2, -13.0)): line(a, b, c, d)
for x in DOCKX:
    for e in (-1.9, 1.9): line(x + e, 12.4, x + e, 21.2)
for q in [-7.5 - 2.4 * i for i in range(6)]: [line(-35.2, q + e, -33.0, q + e) for e in (-.95, .95)]; line(-33.0, q - .95, -33.0, q + .95)
OUT['floor'] = (g, 4096)
# ---------- shell: walls face inwards only, so the viewer can look in from outside ----------
g = G2('shell', rng); s_ = z(ZS); n_ = z(ZN)
def wall_run(p0, d, L, holes, dh):  # wall from p0 along unit d; holes = [(centre, width)]
    p0, d = np.array(p0, float), np.array(d, float); e = [0] + [c + s * w / 2 for c, w in holes for s in (-1, 1)] + [L]
    for i in range(0, len(e), 2): g.quad(p0 + d * e[i], d * (e[i + 1] - e[i]), (0, 0, 1.2), 'white'); g.quad(p0 + d * e[i] + (0, 0, 1.2), d * (e[i + 1] - e[i]), (0, 0, dh - 1.2), 'wall', metres=True)
    g.quad(p0 + (0, 0, dh), d * L, (0, 0, H - dh), 'wall', metres=True)
DH, DW = 3.1, 2.7
wall_run((X1, s_, 0), (-1, 0, 0), WX, [(X1 - x, DW) for x in DOCKX[::-1]], DH); wall_run((X0, n_, 0), (1, 0, 0), WX, [], DH)
wall_run((X0, s_, 0), (0, 1, 0), WZ, [(ZS - q, DW) for q in INZ[::-1]], DH); wall_run((X1, n_, 0), (0, -1, 0), WZ, [], DH)
def dock(R, T, k, sign):
    g.keep()
    for s in (-1, 1): g.box((s * (DW / 2 + .07), .06, DH / 2), (.14, .14, DH), 'dark', .01); g.box((s * (DW / 2 + .02), .18, DH / 2 + 1.2), (.06, .06, DH + 2.4), 'steel', .004); g.box((s * (DW / 2 + .22), -.32, 1.45), (.44, .62, 3.5), 'foam', .05)
    g.box((0, .06, DH + .08), (DW + .28, .14, .16), 'dark', .01); g.box((0, -.32, 3.35), (DW + .9, .62, .5), 'foam', .05); g.box((0, -.2, -.35), (DW, .3, .6), 'dark', .02)
    for q in range(5): g.box((0, .15, DH - .3 + (q + .5) * DH / 5), (DW - .06, .045, DH / 5 - .008), 'white', .008); [g.box((0, .176, DH - .3 + (q + f) * DH / 5), (DW - .1, .012, .018), 'white', .004) for f in (.3, .7)]
    g.quad((-1.15, -.62, .004), (2.3, 0, 0), (0, 2.3, 0), 'steel')
    for s in (-1, 1): g.quad((s * 1.22 - .06, .3, .002), (.12, 0, 0), (0, 1.9, 0), 'atlas', cell(0, 3, 0, 0, .12, 1)); g.tube((s * (DW / 2 + .34), .45, 0), (s * (DW / 2 + .34), .45, 1.05), .07, 'yellow', 18); g.tube((s * (DW / 2 + .34), .45, .62), (s * (DW / 2 + .34), .45, .76), .0712, 'dark', 18, caps=False)
    if sign: g.quad((.45 + 1.95, .08, 3.4), (-.9, 0, 0), (0, 0, .9), 'atlas', sign)
    g.box((-DW / 2 - .8, .1, 1.45), (.3, .16, .42), 'white', .015); [g.tube((-DW / 2 - .8, .18, 1.45 + q), (-DW / 2 - .8, .205, 1.45 + q), .025, c, 10) for q, c in ((.09, 'red'), (0, 'dark'), (-.09, 'dark'))]
    g.at(R, np.array(T))
I3 = np.eye(3)
for k, x in enumerate(DOCKX): dock(I3, (x, s_, 0), k, cell(k + 1, 3) if k < 3 else None)
for q in INZ: dock(rotz(-math.pi / 2), (-36, z(q), 0), 0, None)
for x in np.arange(-33, X1, 6.6):
    for y, f in ((s_ + .3, 1), (n_ - .3, -1)):
        if f == 1 and any(abs(x - d) < 2.2 for d in DOCKX): continue
        g.box((x, y, H / 2), (.28, .012, H), 'white', .002); [g.box((x, y + e * .14, H / 2), (.28, .018, H), 'white', .003) for e in (-1, 1)]; g.box((x, y, .6), (.34, .34, 1.2), 'yellow', .01)
for x in COLX:
    for s in (-1, 1): g.box((x, z(.95) + s * .15, H / 2), (.3, .02, H), 'white', .003)
    g.box((x, z(.95), H / 2), (.014, .3, H), 'white', .002); g.box((x, z(.95), .6), (.4, .4, 1.2), 'yellow', .012)
    for s in (-1, 1): g.quad((x - s * .2, z(.95) - s * .2006, 0), (s * .4, 0, 0), (0, 0, 1.2), 'atlas', cell(0, 3, 0, 0, .33, 1))
# office block, north-east corner
ox, oz = X1 - 5.4, ZN + 6.8; OW = ox - 5.2
for h0 in (0, 3.1): g.box((ox, z(oz), h0 + 3.0), (10.4, 13.2, .16), 'white', .01)
for h0 in (0, 3.1):
    for i in range(6): g.box((OW, z(oz) - 6.5 + i * 2.6, h0 + 1.5), (.12, .12, 2.95), 'dark', .006)
    g.box((OW + .02, z(oz), h0 + .5), (.08, 13.0, .95), 'white', .006); g.box((OW + .02, z(oz), h0 + 1.93), (.03, 13.0, 1.9), 'glass', .002)
    for i in range(5): g.box((OW + .4 + i * 2.5, z(oz) - 6.55, h0 + 1.5), (.12, .12, 2.95), 'dark', .006)
    g.box((ox, z(oz) - 6.55, h0 + .5), (10.3, .08, .95), 'white', .006); g.box((ox, z(oz) - 6.55, h0 + 1.93), (10.3, .03, 1.9), 'glass', .002)
for i in range(18): g.box((OW - .8, z(oz) + 4.0 - i * .28, 3.18 - (i + .5) * .175), (1.1, .29, .04), 'steel', .004)
OUT['shell'] = (g, 4096)
# ---------- roof structure (hidden when the camera rises above it) ----------
g = G2('roof', rng); NX, NZ = 32, 27; cw, cd = 3.0, WZ / 27; opens = lambda i, j: i % 3 == 1 and j % 3 == 1 and 1 < j < 26
for j in range(NZ):
    i = 0
    while i < NX:
        if opens(i, j): i += 1; continue
        k = i
        while k < NX and not opens(k, j): k += 1
        g.quad((X0 + i * cw, n_ - j * cd - cd, H), (0, cd, 0), ((k - i) * cw, 0, 0), 'wall', metres=True); i = k
for x in np.arange(-33, X1, 6.6):
    for h in (H - 1.25, H - .25): g.box((x, z(CZ), h), (.12, WZ - .4, .12), 'white', .006)
    n = 48
    for i in range(n): y0 = -ZS + .2 + i * (WZ - .4) / n; g.tube((x, y0, H - (1.25 if i % 2 else .25)), (x, y0 + (WZ - .4) / n, H - (.25 if i % 2 else 1.25)), .028, 'white', 6, caps=False)
for y in np.arange(-21, -ZN, 2.93): g.box(((X0 + X1) / 2, y, H - .1), (WX, .06, .14), 'white', .004)
LZ = [-53.1, *AISLES, -1.6, 4.6, 11.0, 17.2]; LIGHTS = [(x, z(q)) for q in LZ for x in np.arange(-33, X1 - 1, 5.5)]
for x, y in LIGHTS:
    g.box((x, y, 8.32), (1.5, .2, .07), 'white', .01); g.quad((x - .7, y + .08, 8.284), (0, -.16, 0), (1.4, 0, 0), 'lamp') if False else g.quad((x - .7, y - .08, 8.284), (0, .16, 0), (1.4, 0, 0), 'lamp')
    for e in (-.6, .6): g.tube((x + e, y, 8.35), (x + e, y, 9.0), .003, 'steel', 4, caps=False)
for q in (-43.4, -30.6, -17.8, -5.0, 3.0, 13.5):
    g.tube((X0, z(q), 8.65), (X1, z(q), 8.65), .045, 'red', 12)
    for x in np.arange(-34.5, X1, 3.0): g.tube((x, z(q), 8.65), (x, z(q), 8.4), .013, 'red', 6); g.tube((x, z(q), 8.4), (x, z(q), 8.385), .035, 'steel', 8)
for q in (-37.0, -11.4, 8.8): g.box((12, z(q), 8.72), (WX, .3, .012), 'steel', .003); [g.box((12, z(q) + e * .15, 8.75), (WX, .008, .07), 'steel', .002) for e in (-1, 1)]; [g.tube((X0, z(q) + e, 8.745), (X1, z(q) + e, 8.745), .014, 'dark', 6) for e in (-.08, 0, .06)]
for q in (6.2,): g.tube((-34, z(q), 9.15), (58, z(q), 9.15), .32, 'steel', 24); [g.tube((x, z(q), 9.15), (x + .02, z(q), 9.15), .335, 'white', 24) for x in np.arange(-32, 58, 2.4)]
OUT['roof'] = (g, 2048)
# ---------- sorting line ----------
g = G2('line', rng); BY = 1.0
def conveyor(x0, z0, x1, z1, w=.84, motor=True):
    p, q = np.array([x0, z(z0)]), np.array([x1, z(z1)]); L = np.linalg.norm(q - p); a = math.atan2(q[1] - p[1], q[0] - p[0]); g.keep()
    g.quad((0, -w / 2, BY - .003), (L, 0, 0), (0, w, 0), 'belt', (0, 0, L, 1)); g.box((L / 2, 0, BY - .05), (L - .02, w - .01, .085), 'belt', .02)
    for s in (-1, 1):
        g.box((L / 2, s * (w / 2 + .03), BY - .07), (L, .05, .17), 'steel', .006); g.box((L / 2, s * (w / 2 + .058), BY - .07), (L, .006, .05), 'rack_blue', .002)
        for x in np.arange(.35, L, 2.0):
            g.box((x, s * (w / 2 + .02), (BY - .15) / 2), (.06, .05, BY - .15), 'steel', .005); g.box((x, s * (w / 2 + .02), .008), (.14, .12, .016), 'dark', .004)
        for x in np.arange(1.2, L, 3.0): g.box((x, s * (w / 2 + .075), BY + .06), (.05, .03, .11), 'dark', .005)
    for x in np.arange(.35, L, 2.0): g.box((x, 0, .34), (.04, w, .04), 'steel', .004)
    for x in (.05, L - .05): g.tube((x, -w / 2, BY - .055), (x, w / 2, BY - .055), .052, 'steel', 16)
    if motor:
        for x in np.arange(2.4, L, 9.0): g.box((x, -w / 2 - .17, BY - .2), (.34, .2, .2), 'rack_blue', .02); g.tube((x + .17, -w / 2 - .17, BY - .2), (x + .42, -w / 2 - .17, BY - .2), .075, 'dark', 16)
    g.at(rotz(a), np.array([p[0], p[1], 0]))
conveyor(-36, 8, 58.45, 8); conveyor(-36, 2, -27.45, 2); conveyor(-27, 1.55, -27, 7.5, motor=False); conveyor(-36, 14, -24.45, 14); conveyor(-24, 14.45, -24, 8.5, motor=False); conveyor(-20, 3.6, -20, 7.5, motor=False); conveyor(58, 7.55, 58, -3.5)
for x in DOCKX: conveyor(x, 8.5, x, 21.8)
for x in DOCKX + [58]:  # diverter decks and control posts
    g.box((x, z(8), BY + .002), (.8, .8, .006), 'dark', .002); [g.tube((x - .34 + i * .17, z(8) - .36, BY - .004), (x - .34 + i * .17, z(8) + .36, BY - .004), .014, 'steel', 8) for i in range(5)]
    g.box((x + .72, z(7.2), .75), (.06, .06, 1.5), 'steel', .004); g.box((x + .72, z(7.2), 1.6), (.3, .12, .4), 'white', .012); g.quad((x + .60, z(7.2) - .0606, 1.52), (.24, 0, 0), (0, 0, .2), 'glow')
sx = -10.0  # scan tunnel
for e in (-1, 1):
    for f in (-1, 1): g.box((sx + e * .7, z(8) + f * .72, 1.15), (.09, .09, 2.3), 'dark', .008)
    g.box((sx, z(8) + e * .72, 1.72), (1.5, .07, .95), 'white', .015); g.box((sx, z(8) + e * .682, 1.7), (1.2, .012, .03), 'glow', .002)
g.box((sx, z(8), 2.32), (1.7, 1.6, .16), 'white', .03); g.box((sx, z(8), 2.5), (.7, .6, .22), 'dark', .02); [g.box((sx + e, z(8), 2.2), (.12, 1.1, .08), 'dark', .01) for e in (-.45, 0, .45)]; g.box((sx, z(8), 2.236), (1.1, .9, .008), 'glow', .001)
def desk(x, q, a):
    g.keep(); g.box((0, 0, .92), (1.8, .8, .04), 'white', .008); [g.box((e * .82, f * .33, .45), (.05, .05, .9), 'steel', .004) for e in (-1, 1) for f in (-1, 1)]; g.box((0, .33, 1.42), (1.8, .03, .9), 'steel', .004)
    g.box((-.35, .26, 1.4), (.56, .035, .34), 'dark', .008); g.quad((-.61, .2415, 1.25), (.52, 0, 0), (0, 0, .3), 'glow'); g.box((-.35, -.08, .95), (.44, .15, .02), 'dark', .006); g.box((.45, .1, 1.02), (.26, .3, .18), 'dark', .02)
    for i in range(3): g.box((.1 + i * .33, .15, 1.95), (.28, .3, .2), 'tote', .01)
    g.at(rotz(a), np.array([x, z(q), 0]))
desk(56.6, 2.4, math.pi / 2); desk(56.6, -.8, math.pi / 2); desk(-18.4, 5.2, -math.pi / 2)
for q in (-7.6, -10.0):  # drone pads
    g.box((46, z(q), .55), (1.0, 1.0, .06), 'white', .01); g.box((46, z(q), .583), (.9, .9, .006), 'dark', .002); g.tube((46, z(q), .586), (46, z(q), .59), .32, 'glow', 40); g.tube((46, z(q), .59), (46, z(q), .592), .28, 'dark', 40); [g.box((46 + a * .44, z(q) + b * .44, .27), (.05, .05, .54), 'steel', .004) for a in (-1, 1) for b in (-1, 1)]
for q in [-7.5 - 2.4 * i for i in range(6)]: g.box((-35.6, z(q), .7), (.35, .6, 1.4), 'white', .03); g.quad((-35.42, z(q) - .12, .95), (0, .24, 0), (0, 0, .16), 'glow'); g.box((-35.3, z(q), .14), (.3, .5, .1), 'dark', .02)
for x, q, a_ in ((-30.6, 17.5, 1), (-29.2, 17.6, 1), (-27.8, 17.4, 1), (-30.4, 19.3, 1), (-28.9, 19.2, 1), (-12.5, 14.2, 1), (-11.0, 14.3, 1), (-12.4, 16.2, 1), (-9.4, 14.1, 1), (-10.9, 16.0, 1)): load(g, x, z(q), 0, a_, 1.5, True)
for c in ((-7.5, 18.6), (-7.4, 20.0)): [pallet(g, c[0] + rng.normal(0, .02), z(c[1]) + rng.normal(0, .02), k * .144, rng.normal(0, .03)) for k in range(9)]
OUT['line'] = (g, 4096)
# ---------- yard ----------
g = G2('yard', rng); g.quad((-52, z(72), YARD), (124, 0, 0), (0, 50, 0), 'asphalt', metres=True); g.quad((-52, z(22), YARD), (16, 0, 0), (0, WZ, 0), 'asphalt', metres=True)
g.quad((-36, z(22) - .001, YARD), (108, 0, 0), (0, 0, -YARD), 'white'); g.quad((-36.001, z(ZN), YARD), (0, -WZ, 0), (0, 0, -YARD), 'white')
for x in np.arange(-3, 58, 6): g.quad((x - .06, z(40), YARD + .003), (.12, 0, 0), (0, 17, 0), 'line')
for x in np.arange(-50, 70, 6): g.quad((x, z(65.6), YARD + .003), (3, 0, 0), (0, .15, 0), 'white')
for q in (54.4, 71.2): g.quad((-52, z(q), YARD + .003), (124, 0, 0), (0, .15, 0), 'white')
for x in DOCKX: [g.tube((x + s * 1.75, z(23.2), YARD), (x + s * 1.75, z(23.2), YARD + .9), .09, 'yellow', 16) for s in (-1, 1)]
for x in LAMPX: g.tube((x, z(52), YARD), (x, z(52), 7.4), .09, 'steel', 14); g.box((x, z(52.6), 7.4), (.35, 1.2, .1), 'dark', .02)
g.box((10, z(72.3), YARD - .5), (124, .6, 1.2), 'white', .02); g.box((72.3, z(37), YARD - .5), (.6, 30, 1.2), 'white', .02)
OUT['yard'] = (g, 2048)
for q, r in OUT.values(): q.build(r, MATS)
for k, d in enumerate((12.8, 25.6)):  # the other rows reuse racks_a; the viewer does the same
    o = bpy.data.objects.new(f'racks_a{k}', bpy.data.objects['racks_a'].data); o.location.y = d; sc.collection.objects.link(o)

# ---------- light receivers for things that move ----------
def raw(name, V, F, U, m, res):
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.uv_layers.new(name='UV0'); me.uv_layers.new(name='UV1').data.foreach_set('uv', np.array(U, np.float32).ravel()); me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', np.ones(len(U) * 4, np.float32)); me.materials.append(MATS[m]); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
V, F, U = [], [], []; n = 0; hw, hd, hh = .58, .48, 1.4
for f in range(16):
    cz = ROWS[f >> 1] + (.62 if f % 2 else -.62); s = -1 if f % 2 else 1
    for p in range(48):
        for l in range(4):  # 64 x 48 cells: front, top / back, sides
            u0, v0 = (n % 64) / 64, (n // 64) / 48; n += 1; cx = RX + 1.35 * (p + .5); h0 = LEVELS[l] + .01; w = lambda lx, ly, h: (cx + s * ly, z(cz + s * lx), h0 + h)
            uv = lambda qx, qy, a, b, sx=.5: (u0 + (qx + sx * (.04 + .92 * a)) / 64, v0 + (qy + .5 * (.03 + .94 * b)) / 48)
            for pts, q in (([(-hd, -hw, 0), (-hd, hw, 0), (-hd, hw, hh), (-hd, -hw, hh)], [uv(0, 0, 0, 0), uv(0, 0, 1, 0), uv(0, 0, 1, 1), uv(0, 0, 0, 1)]), ([(hd, -hw, 0), (hd, -hw, hh), (hd, hw, hh), (hd, hw, 0)], [uv(.5, 0, 0, 0), uv(.5, 0, 0, 1), uv(.5, 0, 1, 1), uv(.5, 0, 1, 0)]),
                           ([(-hd, -hw, hh), (-hd, hw, hh), (hd, hw, hh), (hd, -hw, hh)], [uv(0, .5, 0, 0), uv(0, .5, 1, 0), uv(0, .5, 1, 1), uv(0, .5, 0, 1)]), ([(-hd, -hw, 0), (-hd, -hw, hh), (hd, -hw, hh), (hd, -hw, 0)], [uv(.5, .5, 0, 0, .25), uv(.5, .5, 0, 1, .25), uv(.5, .5, 1, 1, .25), uv(.5, .5, 1, 0, .25)]),
                           ([(-hd, hw, 0), (hd, hw, 0), (hd, hw, hh), (-hd, hw, hh)], [uv(.75, .5, 0, 0, .25), uv(.75, .5, 1, 0, .25), uv(.75, .5, 1, 1, .25), uv(.75, .5, 0, 1, .25)])):
                k = len(V); pw = [w(*c) for c in pts]; q = list(q); nn = np.cross(np.subtract(pw[1], pw[0]), np.subtract(pw[2], pw[0])); mid = np.mean(pw, 0) - np.array([cx, z(cz), h0 + hh / 2])
                if nn @ mid < 0: pw, q = pw[::-1], q[::-1]
                V += pw; F.append((k, k + 1, k + 2, k + 3)); U += q
raw('slots', V, F, U, 'proxy', 4096)
pr = raw('probe', [(X0, -ZS, 1.25), (X1, -ZS, 1.25), (X1, -ZN, 1.25), (X0, -ZN, 1.25)], [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'white', 512)
for k in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'): setattr(pr, k, False)
src2 = open(P, encoding='utf-8').read(); exec(compile(src2[src2.index('def prop('):src2.index("prop('korean")], P, 'exec'))
for a_ in (('korean_fire_extinguisher_01', (-14, z(1.6), 0), 0), ('korean_fire_extinguisher_01', (3, z(1.6), 0), 0), ('korean_fire_extinguisher_01', (20, z(1.6), 0), 0), ('korean_fire_extinguisher_01', (37, z(1.6), 0), 0), ('hand_truck', (-13.6, z(18.4), 0), 2.6), ('hand_truck', (-32.8, z(18.6), 0), .5), ('industrial_pastic_container', (55.0, z(1.0), 0), .2), ('cardboard_box_01', (56.4, z(4.4), 0), .5), ('WetFloorSign_01', (-16.5, z(11.2), 0), .5)): prop(*a_)
# ---------- lights ----------
for x, y in LIGHTS:
    l = bpy.data.lights.new('led', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = 1.4, .16; l.energy = 190; l.color = (1, .95, .87); o = bpy.data.objects.new('led', l); o.location = (x, y, 8.25); sc.collection.objects.link(o)
for x in LAMPX: l = bpy.data.lights.new('led', 'AREA'); l.size = .5; l.energy = 900; l.color = (1, .9, .75); o = bpy.data.objects.new('led', l); o.location = (x, z(52.6), 7.3); sc.collection.objects.link(o)
s = bpy.data.lights.new('sun', 'SUN'); s.energy = 9; s.angle = .012; s.color = (1, .93, .82); o = bpy.data.objects.new('sun', s); o.rotation_euler = (math.radians(36), math.radians(14), 0); sc.collection.objects.link(o)
w = bpy.data.worlds.new('w'); sc.world = w; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.62, .8, 1, 1); bg.inputs[1].default_value = 2.2
bpy.ops.wm.save_as_mainfile(filepath=ROOT + '/build/full.blend'); print('@@ saved full')
