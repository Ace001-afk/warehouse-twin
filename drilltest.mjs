// The fire drill: everyone gets out, nobody walks through anything or anyone, the shift goes on exactly where it stopped, and a rewind gives the same drill.
import { Sim, setLayout } from './src/sim.js';
import { BASE, tidy } from './src/layout.js';
import { openDrill, walk, trial, free, done, mmss, EXITS } from './src/drill.js';
import { makeHistory } from './src/history.js';
let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; }, DT = 1 / 30, at = (seed, sec) => { const s = new Sim(seed); s.setRisk(true, true); for (let i = 0; i < sec / DT; i++) s.step(DT); return s; }, part = process.argv[2];
function watch(scene, o) {
  const D = openDrill(...scene, o); let inside = 0, touch = 0, fast = 0; while (!D.over && D.t < 600) { walk(D, .05); const A = D.A.filter(a => a && !a.hid && a.state === 'go' && !a.via); A.forEach((a, i) => { if (!free(D, a.x, a.z)) inside++; if (Math.hypot(a.x - a.px, a.z - a.pz) > a.v0 * .05 + .001) fast++; for (let k = i + 1; k < A.length; k++) if (Math.abs(a.y - A[k].y) < .9 && Math.hypot(a.x - A[k].x, a.z - A[k].z) < .33) touch++; }); } return { D, inside, touch, fast };
}
if (!part || part === 'walk') for (const [seed, sec] of [[7, 90], [23, 700], [5, 1500]]) {
  const scene = at(seed, sec).drillScene(); let all = true, clean = true, slow = 0; for (const o of [{ size: 0 }, { size: 1 }, { size: 2 }, { size: 2, guide: true }, ...EXITS.map((_, i) => ({ size: 1, shut: [i] })), ...EXITS.map((_, i) => ({ size: 2, shut: EXITS.map((_, k) => k).filter(k => k !== i) }))]) { const r = watch(scene, o); if (!r.D.over || r.D.n.reduce((a, b) => a + b) !== r.D.people || r.D.shut.some(i => r.D.n[i])) { all = false; console.log(JSON.stringify(o), r.D.out, 'of', r.D.people); } if (r.inside || r.touch || r.fast) { clean = false; console.log(JSON.stringify(o), r.inside, r.touch, r.fast); } slow = Math.max(slow, r.D.t); }
  ok(all, `shift ${seed}: everyone gets out in 16 different drills, the slowest in ${mmss(slow)}`); ok(clean, 'nobody walks through things or people');
}
if (!part || part === 'shift') {
  const s = at(7, 200), still = at(7, 200), past = makeHistory(s), strip = q => JSON.stringify([q.staff, q.crew, q.ground.map(v => [v.x, v.z, v.task]), q.r, [...q.parcels.values()].length], (k, v) => k === 'y' || k === 'dist' ? undefined : v), before = strip(s), t0 = s.t; s.startDrill({ size: 1, shut: [2] }); while (!done(s.drill)) s.step(DT); const time = s.drill.over; s.endDrill(); let n = 0; while (s.drill && n++ < 9000) s.step(DT);
  ok(strip(s) === before, 'after the drill everyone and everything is where it was'); ok(s.t - t0 > time / 6 && s.t - t0 < time / 6 * 3, `the drill took ${((s.t - t0) * 6 / 60).toFixed(1)} minutes of the shift`); ok(s.lastDrill.time === time && s.drills.length === 1, `result kept: ${mmss(time)}`);
  for (let i = 0; i < 3000; i++) { s.step(DT); still.step(DT); } ok(s.made.loaded === still.made.loaded && s.r === still.r, 'the shift goes on as if it had only been paused'); const end = strip(s) + s.t; past.seek(t0 + 6); ok(!!s.drill && s.drill.out > 0, `rewound into the drill: ${s.drill?.out} out`); past.goLive(); ok(strip(s) + s.t === end, 'and live is exactly as it was');
  const q = at(7, 200), r = trial(...q.drillScene(), { size: 1, shut: [2] })(1e9), slow = at(7, 200); slow.startDrill({ size: 1, shut: [2] }); while (!done(slow.drill)) slow.step(.037); ok(r.time === time && slow.drill.over === time, 'the same time in a test and at another frame rate');
  setLayout(tidy({ ...BASE, rows: BASE.rows.map((z, i) => i === 5 ? z - .9 : z), pass: 12 })); const l = watch(at(7, 120).drillScene(), { size: 2 }); ok(l.D.over && !l.inside && !l.touch, `another layout with a passage: ${mmss(l.D.t)}`); setLayout(BASE);
}
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
