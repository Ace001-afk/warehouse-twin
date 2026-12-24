// Lets things go wrong for a while and checks that vehicles, people, boxes and racks never touch, that traffic goes around, and that every incident
// ends. Also checks that a copy fed the same steps and actions stays identical. Usage: node incidenttest.mjs [seed] [minutes] [plan as JSON]
import { Sim, LINES, ROWS_Z, RACK_X, RACK_END, AISLES } from './src/sim.js'; import { DIM, overlap } from './src/traffic.js'; import { makeMirror } from './src/ahead.js';
const seed = +(process.argv[2] ?? 7), min = +(process.argv[3] ?? 20), plan = JSON.parse(process.argv[4] ?? '{}'), s = new Sim(seed, plan), V = s.ground, seen = new Set(), log = [], count = { vehicles: 0, racks: 0, people: 0, boxes: 0 }, wait = V.map(() => 0); let worst = 0, turned = 0, longest = 0;
const ref = v => { const d = DIM[v.kind].axle; return { x: v.x + Math.sin(v.h) * d, z: v.z + Math.cos(v.h) * d, h: v.h }; }, say = (kind, k, t) => { if (seen.has(kind + k)) return; seen.add(kind + k); count[kind]++; if (log.length < 10) log.push(`${s.t.toFixed(1)}s ${kind}: ${t}`); };
const kinds = ['boxes', 'robot', 'boxes', 'belt', 'robot'], twin = Object.keys(plan).length ? null : makeMirror(seed), acts = [], steps = []; let at = 0, k = 0; const act = (f, ...a) => { acts.push({ at, k: f, a }); return s[f](...a); };
for (let i = 0; i < min * 1800; i++) {
  if (i % 1100 === 900) { act('incident', kinds[k % 5]); if (k % 4 === 2) act('incident', 'boxes'); k++; } if (i % 9000 === 4000) act('misplace'); if (i === 9000) act('setSurge', true);
  if (i % 300 === 0) { for (const q of [...s.incidents]) if (!q.asked && q.n % 3) act('send', q.n); for (const q of s.slots) if (q.found && !q.fixing) act('fixPallet', q.i); }
  s.step(1 / 30); steps.push(1 / 30); at++; if (i % 3) continue; const R = V.map(ref), shut = new Set(s.closed());
  V.forEach((a, n) => {
    const A = DIM[a.kind]; for (let m = n + 1; m < V.length; m++) { const B = DIM[V[m].kind]; if (overlap(R[n], A.f, A.r, A.w, R[m], B.f, B.r, B.w)) say('vehicles', n + '-' + m, `${a.id} and ${V[m].id} at ${a.x.toFixed(1)}, ${a.z.toFixed(1)}`); }
    const f = a.kind === 'Forklift' && Math.abs(Math.cos(a.h)) > .999 ? .55 : A.f - (a.kind === 'Forklift' ? .06 : 0); for (const z of ROWS_Z) if (overlap(R[n], f, A.r, A.w - .03, { x: (RACK_X + RACK_END) / 2, z, h: 0 }, 1.17, 1.17, (RACK_END - RACK_X) / 2 + .1)) say('racks', n + '|' + z, `${a.id} at ${a.x.toFixed(1)}, ${a.z.toFixed(1)}`);
    for (const c of s.crew) if (overlap(R[n], A.f, A.r, A.w, { x: c.x, z: c.z, h: 0 }, .22, .22, .22)) say('people', n + c.id, `${a.id} and ${c.id} at ${c.x.toFixed(1)}, ${c.z.toFixed(1)}`);
    for (const q of s.incidents) if (q.kind === 'boxes' && overlap(R[n], A.f, A.r, A.w, { x: q.x, z: q.z, h: 0 }, 1.5, 1.5, 1.5)) say('boxes', n + '|' + q.n, `${a.id} at ${a.x.toFixed(1)}, ${a.z.toFixed(1)}`);
    wait[n] = !a.act && !a.down && a.u < .05 && !s.closed().some(q => Math.abs(a.z - AISLES[q]) < 2.1) ? wait[n] + .1 : 0; worst = Math.max(worst, wait[n]);
  });
  for (const c of s.crew) for (const z of ROWS_Z) if (Math.abs(c.z - z) < 1.17 + .2 && c.x > RACK_X && c.x < RACK_END) say('people', c.id + z, `${c.id} in a rack`);
  if (i % 9 === 0) s.people.forEach((p, n) => { // nobody walks through each other, the belts, desks or goods on the floor
    for (let m = n + 1; m < 20; m++) { const o = s.people[m], [ax, az] = s.aside(p), [bx, bz] = s.aside(o); if (Math.hypot(o.x + bx - p.x - ax, o.z + bz - p.z - az) < .42) say('people', p.id + o.id, `${p.id} and ${o.id} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`); }
    if (p.role) { for (const k in LINES) for (let j = 1; j < LINES[k].pts.length; j++) { const [ax, az] = LINES[k].pts[j - 1], [bx, bz] = LINES[k].pts[j]; if (p.x > Math.min(ax, bx) - .62 && p.x < Math.max(ax, bx) + .62 && p.z > Math.min(az, bz) - .62 && p.z < Math.max(az, bz) + .62) say('people', p.id + k, `${p.id} in belt ${k} at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`); }
      for (const [x, z] of [[-30.6, 17.5], [-29.2, 17.6], [-27.8, 17.4], [-30.4, 19.3], [-28.9, 19.2], [-12.5, 14.2], [-11, 14.3], [-12.4, 16.2], [-9.4, 14.1], [-10.9, 16], [-18.1, 2.4]]) if (Math.abs(p.x - x) < .75 && Math.abs(p.z - z) < .75) say('people', p.id + x, `${p.id} in a pallet at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
      V.forEach((a, m) => { const A = DIM[a.kind]; if (overlap(R[m], A.f, A.r, A.w, { x: p.x, z: p.z, h: 0 }, .22, .22, .22)) say('people', m + p.id, `${a.id} and ${p.id} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`); }); }
  });
  for (const q of s.incidents) longest = Math.max(longest, s.t - q.t);
}
turned = s.solved.reduce((a, q) => a + (q.rerouted || 0), 0); const drift = s.slots.filter(q => q.busy).length, claimed = new Set([...V.flatMap(v => [...v.plan.map(q => q.i), ...(v.path ?? []).filter(p => p.slot).map(p => p.slot.i)]), ...s.slots.filter(q => q.wrong !== undefined).flatMap(q => [q.i, q.wrong])]), lost = s.slots.filter(q => q.busy && !claimed.has(q.i)).length, stuck = V.filter((_, n) => wait[n] > 90).map(v => `${v.id} at ${v.x.toFixed(1)},${v.z.toFixed(1)} behind ${v.by?.id}`);
let same = 'not checked'; if (twin) { twin.take({ steps, acts }); const f = q => JSON.stringify([q.t, q.r, q.ir, q.made, q.fleet.map(v => [v.x, v.z, v.battery]), q.people.map(c => [c.x, c.z, c.n]), q.solved]); same = f(twin.sim) === f(s) ? 'identical' : 'DIFFERENT'; }
console.log(`seed ${seed}, ${min} min: ${s.incN} incidents, ${s.solved.length} solved, longest ${longest.toFixed(0)} s, ${turned} vehicles sent around, ${s.solved.reduce((a, q) => a + q.lost, 0).toFixed(0)} s lost. Overlaps: ${JSON.stringify(count)}. Longest wait ${worst.toFixed(0)} s, stuck ${stuck.join('; ') || 'none'}, places left reserved ${lost}, picks ${s.made.picks}, copy ${same}`); for (const l of log) console.log('  ' + l);
console.log('  staff: ' + s.staff.map(p => `${p.id} ${p.n}`).join(', ') + `; loaded ${s.made.loaded}`);
if (Object.values(count).some(Boolean) || stuck.length || lost || same === 'DIFFERENT' || longest > 400) process.exitCode = 1;
