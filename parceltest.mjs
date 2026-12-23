// Drives the belts for a while and reports every pair of parcels that overlap, as drawn. Usage: node parceltest.mjs [seed] [minutes] [plan as JSON]
import fs from 'node:fs'; import { Sim, LINES, DOCKS } from './src/sim.js';
const DIMS = JSON.parse(fs.readFileSync('web/full/loads.json')).parcels, seed = +(process.argv[2] ?? 7), min = +(process.argv[3] ?? 40), s = new Sim(seed, JSON.parse(process.argv[4] ?? '{}')), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), jig = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x) - .5; };
const kind = p => p.type === 'Tote' ? 3 : p.type === 'Mailer' ? 4 : +p.id.slice(-1) % 3, seen = new Set(), by = {}, ex = {}, dt = 1 / 30; let frames = 0, bad = 0, most = 0;
function pose(p) { const d = DIMS[kind(p)], k = clamp(p.w / .6, .85, 1.18), a = jig(+p.id.slice(3)) * .16; return { p, x: p.x, z: p.z, c: Math.cos(a), s: Math.sin(a), w: d[0] * k / 2, d: d[1] * k / 2 }; }
// Depth of overlap of two turned rectangles (0: apart).
function depth(a, b) { const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 1.5) return 0; let m = 9; for (const [ux, uz] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]]) { const r = q => q.w * Math.abs(q.c * ux - q.s * uz) + q.d * Math.abs(q.s * ux + q.c * uz), g = r(a) + r(b) - Math.abs(dx * ux + dz * uz); if (g <= 0) return 0; m = Math.min(m, g); } return m; }
for (let i = 0; i < min * 1800; i++) {
  if (i === 9000) s.setSurge(true); if (i === 27000) s.setSurge(false); if (i % 12000 === 6000) s.setJam(true); if (i % 12000 === 7800) s.setJam(false); if (i % 3000 === 0) s.relabel(); s.step(dt);
  const Q = [...s.parcels.values()].filter(p => p.state === 'belt').map(pose).sort((a, b) => a.x - b.x); let any = 0; frames++;
  for (let n = 0; n < Q.length; n++) for (let m = n + 1; m < Q.length && Q[m].x - Q[n].x < 1.25; m++) { const g = depth(Q[n], Q[m]); if (g < .005) continue; any++; most = Math.max(most, g); const k = Q[n].p.id + Q[m].p.id; if (seen.has(k)) continue; seen.add(k); const w = [Q[n].p.line, Q[m].p.line].sort().join(' + ').replace(/d\d/g, 'dock'); by[w] = (by[w] || 0) + 1; ex[w] ??= `${s.t.toFixed(1)}s at ${Q[n].x.toFixed(1)}, ${Q[n].z.toFixed(1)}`; }
  if (any) bad++;
}
const q = s.stats(); console.log(`seed ${seed}, ${min} min: ${seen.size} pairs overlapped, deepest ${(most * 100).toFixed(0)} cm, in ${(bad / frames * 100).toFixed(1)}% of frames; shipped ${s.shipped}, on time ${(q.onTime * 100).toFixed(0)}%, label checks waiting ${s.lines.qa.length}, belt ${q.belt}`); for (const k in by) console.log(`  ${by[k]} x ${k}, first ${ex[k]}`); if (seen.size) process.exitCode = 1;
