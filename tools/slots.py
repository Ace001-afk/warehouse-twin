"""Replays the seeded goods generator and records what stands in each location, so the data matches the picture."""
import os, json, bpy
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_aisle.py'); s = open(P, encoding='utf-8').read(); __file__ = P; REC = []
s = s[:s.index('# ---------- building')]; s = s.replace("    r = rng.random()\n    if r < .07: return", "    r = rng.random(); e = dict(x=round(float(x), 2), y=round(float(y), 2), z=round(float(z), 2), kind='empty' if r < .07 else 'crate' if r < .20 else 'tote' if r < .29 else 'carton', n0=len(g.v), n=0); REC.append(e)\n    if r < .07: return", 1)
s = s.replace("def carton(g,", "def count(): REC[-1]['n'] += 1\ndef carton(g,", 1).replace('    R = rotz(a); c = np.array(c, float); j =', '    count(); R = rotz(a); c = np.array(c, float); j =', 1).replace("c = at((i - .5) * .47", "count(); c = at((i - .5) * .47", 1)
exec(compile(s, P, 'exec'))
out = [[('D' if e['x'] > 0 else 'C'), int((e['y'] - Y0) / BAY) * 2 + (1 if (e['y'] - Y0) % BAY > BAY / 2 else 0), LEVELS.index(min(LEVELS, key=lambda l: abs(l - e['z']))), e['kind'], 1 if e['kind'] == 'crate' else e['n']] for e in REC if abs(e['x']) < 2.6]
json.dump(out, open(ROOT + '/web/slots.json', 'w')); print('@@ slots', len(out), {k: sum(o[3] == k for o in out) for k in ('empty', 'crate', 'tote', 'carton')})
