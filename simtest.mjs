// 30 simulated minutes with a belt stop, a peak and pallet moves. Usage: node simtest.mjs [seed]
import { Sim, ROWS_Z, POS, LEVELS } from './src/sim.js';
const seed = +(process.argv[2] ?? 7), s = new Sim(seed), bad = []; let low = 0, charged = 0, found = 0, fixed = 0, seen = 0, wasWrong = new Set();
for (let m = 0; m < 30; m++) {
  if (m === 8) s.setJam(true); if (m === 9) s.setJam(false); if (m === 12) s.setSurge(true); if (m === 17) s.setSurge(false); if (m === 5 || m === 20) s.misplace();
  const f0 = s.fleet.map(v => v.trips), p0 = s.fleet.map(v => [v.x, v.z]);
  for (let i = 0; i < 1800; i++) {
    s.step(1 / 30);
    if (i % 30) continue;
    for (const q of s.slots) { if (q.found && !wasWrong.has(q.i)) { wasWrong.add(q.i); found++; s.fixPallet(q.i); } if (wasWrong.has(q.i) && q.wrong === undefined) { wasWrong.delete(q.i); fixed++; } }
    const V = s.fleet.filter(v => v.kind !== 'Drone' && v.act !== 'charge'); for (const a of V) for (const b of V) if (a.i < b.i && Math.hypot(a.x - b.x, a.z - b.z) < 1.0) low++;
  }
  const still = s.fleet.filter((v, i) => v.kind !== 'Drone' && v.act !== 'charge' && Math.hypot(v.x - p0[i][0], v.z - p0[i][1]) < .05).map(v => v.id); if (still.length > 3) bad.push(`min ${m}: stuck ${still}`);
  for (const v of s.fleet) if (v.battery > 95 && v.kind !== 'Drone') charged++;
  const q = s.stats(); if (m % 3 === 2) console.log(m, JSON.stringify({ ...q, onTime: +q.onTime.toFixed(2), fill: +q.fill.toFixed(3) }), 'out', s.trucksOut, 'trips', s.fleet.reduce((a, v, i) => a + v.trips - f0[i], 0), 'bat', Math.round(Math.min(...s.fleet.map(v => v.battery))), s.trucks.map(k => k.state[0] + k.load).join());
}
console.log('seed', seed, 'slots', s.slots.length, ROWS_Z.length * 2 * POS * LEVELS, 'close passes', low, 'misplaced found', found, 'fixed', fixed, 'stuck', bad.length ? bad.join('; ') : 'none');
