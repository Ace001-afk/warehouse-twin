// Returns: nothing gets lost or doubled, the pallets reach the right racks, vehicles never touch, a rewind gives the same result, and more checkers help.
import { Sim, setLayout, SHIFT } from './src/sim.js';
import { BASE, tidy } from './src/layout.js';
import { SPOT } from './src/returns.js';
import { makeHistory } from './src/history.js';
import { overlap, DIM } from './src/traffic.js';
const seed = +(process.argv[2] ?? 7), DT = 1 / 15; let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };
const foot = v => { const D = DIM[v.kind]; return [{ x: v.x + Math.sin(v.h) * D.axle, z: v.z + Math.cos(v.h) * D.axle, h: v.h }, D.f, D.r, D.w]; };
function shift(o = {}) {
  const s = new Sim(seed); s.setRisk(!!o.risk, true); if (o.checkers) s.setCheckers(o.checkers); if (o.rush) s.setRush(true); let hits = 0, most = 0, lost = 0, stand = 0, wrong = 0; const was = s.returnStored; s.returnStored = function (v, q) { if (!q.full || q.load !== v.cargo) wrong++; was.call(this, v, q); };
  for (let i = 0; i < (o.time ?? SHIFT) / DT; i++) {
    s.step(DT); if (i % 15) continue; const B = s.back, S = B.sum, G = s.ground; most = Math.max(most, s.returnsWaiting()); for (const v of G) if (v.act === 'fetch') stand = Math.max(stand, v.ph ? 0 : 1);
    const hand = s.staff.filter(p => p.role === 'back' && p.on).length, pal = (B.pallet?.items.length ?? 0) + (B.out?.items.length ?? 0) + G.reduce((a, v) => a + (v.bring?.length ?? 0), 0); if (S.in !== B.belt.length + hand + pal + S.shelf + S.maker + S.recycle) lost++;
    if (i % 60 === 0) for (let a = 0; a < G.length; a++) for (let b = a + 1; b < G.length; b++) if (overlap(...foot(G[a]), ...foot(G[b]))) hits++;
  }
  return { s, S: s.back.sum, hits, most, lost, wrong };
}
const part = process.argv[3];
if (!part || part === 'flow') { const a = shift({ risk: true }), S = a.S; ok(S.in > 120 && S.checked > S.in - 25, `${S.in} came back, ${S.checked} checked`); ok(!a.lost, 'every item is in exactly one place'); ok(!a.wrong && a.s.back.pallets > 8, `${a.s.back.pallets} pallets back in the racks with the right goods`); ok(!a.hits, 'vehicles never touch'); ok(S.why.reduce((x, y) => x + y, 0) === S.in, 'every item has a reason'); ok(S.home / S.stored / 10 < 90, `back on the shelf after ${Math.round(S.home / S.stored / 10)} min`); }
if (!part || part === 'rush') { const one = shift({ rush: true, checkers: 1 }), two = shift({ rush: true, checkers: 2 }), three = shift({ rush: true, checkers: 3 }), w = q => q.S.wait / q.S.checked / 10; console.log([one, two, three].map((q, i) => `${i + 1}: ${q.S.checked} checked, ${w(q).toFixed(0)} min on the belt, most waiting ${q.most}`).join('\n')); ok(two.S.checked > one.S.checked && three.S.checked > two.S.checked, 'in a rush, each extra checker gets more done'); ok(![one, two, three].some(q => q.lost || q.hits), 'nothing lost and nothing touched'); const s = new Sim(seed); s.setCheckers(1); s.setRush(true); let f = null; for (let i = 0; i < 1500 / DT && !f; i++) { s.step(DT); f = s.faults().find(q => q.act === 'back'); } ok(!!f, `one checker in a rush: "${f?.text}"`); }
if (!part || part === 'rest') {
  const s = new Sim(seed), past = makeHistory(s), pic = () => JSON.stringify([s.back, s.staff, s.ground.map(v => [v.x, v.z, v.task, v.bring])]); for (let i = 0; i < 700 / DT; i++) { s.step(DT); if (i === 3000) s.setCheckers(3); if (i === 5000) s.setRush(true); } const end = pic(); past.seek(300); ok(s.back.checkers === 3 && !s.back.rush, 'a rewind also rewinds the returns'); past.goLive(); ok(pic() === end, 'and live is exactly as it was');
  const A = tidy({ ...BASE, rows: BASE.rows.map((z, i) => i === 5 ? z - .9 : z), pass: 12 }); setLayout(A); const b = shift({ risk: true }); ok(!b.hits && !b.lost && b.s.back.pallets > 8, `another layout with a passage: ${b.s.back.pallets} pallets, pick-up at ${SPOT.z}`); setLayout(BASE); ok(SPOT.z === -17.8, 'and back to the usual spot'); ok(!new Sim(seed, { returns: false }).back && !new Sim(seed, { robots: 0, forklifts: 0 }).back, 'off where nobody could take the pallets away');
}
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
