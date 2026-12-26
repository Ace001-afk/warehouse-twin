// Drives the fleet for a while and reports every overlap between vehicles, and between vehicles and the building. Usage: node collisiontest.mjs [seed] [minutes] [plan as JSON] [layout as JSON]
import { Sim, ROWS_Z, RACK_X, RACK_END, HALL, DISPLAY, BAYS, PASS, setLayout } from './src/sim.js'; import { DIM, overlap } from './src/traffic.js'; import { BASE } from './src/layout.js';
if (process.argv[5]) setLayout({ ...BASE, ...JSON.parse(process.argv[5]) });
const seed = +(process.argv[2] ?? 7), min = +(process.argv[3] ?? 60), s = new Sim(seed, JSON.parse(process.argv[4] ?? '{}')), V = s.ground, seen = new Set(), wait = V.map(() => 0), log = []; let hits = 0, wall = 0, air = 0, worst = 0, turnFixed = 0, near = 9;
const fix = [...ROWS_Z.flatMap((z, i) => (PASS && i ? [[RACK_X, PASS.x - 1.35], [PASS.x + 1.35, RACK_END]] : [[RACK_X, RACK_END]]).map(([a, b]) => ['rack ' + z, (a + b) / 2, z, (b - a) / 2 + .1, 1.17])), ...[-14, 3, 20, 37, 54].map(x => ['column', x, .95, .2, .2]), ['belt', -31.7, 2, 4.3, .5], ['belt', -27, 4.5, .5, 3], ['belt', -20, 5.6, .5, 2], ['belt', 0, 8, 58, .5], ['wall', HALL.x0 - 1, -17, 1, 45], ['chargers', -35.6, (BAYS[0].z + BAYS.at(-1).z) / 2, .2, (BAYS[0].z - BAYS.at(-1).z) / 2 + .6]];
const ref = v => { const d = DIM[v.kind].axle; return { x: v.x + Math.sin(v.h) * d, z: v.z + Math.cos(v.h) * d, h: v.h }; }, say = (k, t) => { if (!seen.has(k)) { seen.add(k); if (log.length < 8) log.push(`${s.t.toFixed(1)}s ${t}`); return 1; } return 0; };
for (let i = 0; i < min * 1800; i++) {
  if (i === 9000) s.setSurge(true); if (i % 9000 === 4000) s.misplace(); for (const q of s.slots) if (i % 90 === 0 && q.found) s.fixPallet(q.i);
  s.step(1 / 30); if (i % 3) continue; const R = V.map(ref), now = new Set();
  V.forEach((a, n) => {
    const A = DIM[a.kind]; for (let m = n + 1; m < V.length; m++) { const B = DIM[V[m].kind]; if (overlap(R[n], A.f, A.r, A.w, R[m], B.f, B.r, B.w)) { const k = n + '-' + m; now.add(k); hits += say(k, `${a.id} and ${V[m].id} at ${a.x.toFixed(1)}, ${a.z.toFixed(1)}`); } }
    const inRack = a.kind === 'Forklift' && Math.abs(Math.cos(a.h)) > .999, f = inRack ? .55 : A.f - (a.kind === 'Forklift' ? .06 : 0); for (const [t, x, z, w, d] of fix) { const k = n + t + x + z; if (overlap(R[n], f, A.r, A.w - .03, { x, z, h: 0 }, d, d, w)) { now.add(k); wall += say(k, `${a.id} hits ${t} at ${a.x.toFixed(1)}, ${a.z.toFixed(1)}`); } }
    wait[n] = !a.act && a.u < .05 ? wait[n] + .1 : 0; if (wait[n] > worst) worst = wait[n];
    if (a.lift > .8) for (const o of s.fleet) if (o.kind === 'Drone' && o.route.length && Math.hypot(o.x - a.x, o.z - a.z) < 2) air += say('d' + n, `${o.id} at ${a.id}`);
  });
  const [p, q] = s.fleet.slice(-2); if (p.route.length || q.route.length) near = Math.min(near, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z));
  for (const k of [...seen]) if (!now.has(k) && k[0] !== 'd') seen.delete(k);
}
const stuck = V.filter((_, n) => wait[n] > 60).map(v => `${v.id} at ${v.x.toFixed(1)},${v.z.toFixed(1)} behind ${v.by?.id}`), q = s.stats();
console.log(`seed ${seed}, ${min} min (${min * DISPLAY / 60} h shown): vehicle overlaps ${hits}, building overlaps ${wall}, drone near raised mast ${air}, closest drones ${near.toFixed(1)} m, longest wait ${worst.toFixed(0)} s, stuck ${stuck.join('; ') || 'none'}, picks ${s.made.picks}, trips ${s.fleet.reduce((a, v) => a + v.trips, 0)}, storage ${(q.fill * 100).toFixed(1)}%`); for (const l of log) console.log('  ' + l);
if (hits || wall || air || stuck.length) process.exitCode = 1;
