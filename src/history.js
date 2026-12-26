// Remembers the shift. The simulation is exact: the same steps and the same actions always give the same result. So it is enough to keep a small
// snapshot every few seconds plus every step and action in between, and any moment can be rebuilt precisely as it happened.
import { Sim, DISPLAY } from './sim.js';
const EVERY = 5, FINE = 600, ACTIONS = ['setJam', 'setSurge', 'hold', 'dispatch', 'relabel', 'misplace', 'fixPallet', 'charge', 'extend', 'setBelt', 'setSmart', 'service', 'incident', 'send', 'setRisk', 'setCare', 'setTimes', 'setCheckers', 'setRush', 'startDrill', 'endDrill', 'setRoad', 'setLine'];

export function makeHistory(sim) {
  let log = [], acts = [], keys = [], marks = [], curve = [], live = true, at = 0, doing = false, target = 0, speed = 1, playing = true, nextCurve = 0, endT = 0; const out = { follow: null, blocked() {}, restored() {}, changed() {}, acted() {} }; let era = 0;
  const own = (k, f) => Object.defineProperty(sim, k, { value: f, enumerable: false, configurable: true, writable: true }), run = (k, a) => { doing = true; try { return Sim.prototype[k].apply(sim, a); } finally { doing = false; } };

  function snapshot() { // routes never change once planned, so they are shared; locations are only copied when they changed
    const slots = sim.slots, prev = keys[keys.length - 1]?.slots, path = sim.ground.map(v => v.path); sim.slots = null; sim.ground.forEach(v => { v.path = null; });
    const state = structuredClone(sim); sim.slots = slots; sim.ground.forEach((v, i) => { v.path = path[i]; });
    const same = (a, b) => { for (const k in a) if (a[k] !== b[k]) return false; return true; };
    keys.push({ t: sim.t, at, state, path, slots: slots.map((s, i) => prev && same(s, prev[i]) && same(prev[i], s) ? prev[i] : { ...s }) });
    if (keys.length % 120 === 0) { const old = sim.t - FINE; keys = keys.filter((k, i) => k.t > old || i % 4 === 0); }
  }
  function restore(k) {
    for (const q of Object.keys(sim)) delete sim[q]; Object.assign(sim, structuredClone(k.state)); sim.slots = k.slots.map(s => ({ ...s })); sim.ground.forEach((v, i) => { v.path = k.path[i]; }); at = k.at;
  }
  const actAt = i => { let a = 0, b = acts.length; while (a < b) { const m = (a + b) >> 1; if (acts[m].at < i) a = m + 1; else b = m; } return a; };
  function replay(to) { let j = actAt(at); while (at < log.length && sim.t + log[at] / 2 <= to) { while (j < acts.length && acts[j].at === at) { run(acts[j].k, acts[j].a); j++; } run('step', [log[at++]]); } }

  own('step', dt => {
    if (!live) return; run('step', [dt]); log.push(dt); at = log.length;
    if (sim.t >= keys[keys.length - 1].t + EVERY) snapshot();
    if (sim.t >= nextCurve) { nextCurve = sim.t + 2; let n = 0; for (const p of sim.parcels.values()) if (p.state === 'belt') { const s = sim.status(p); if (s === 'late' || s === 'risk') n++; } curve.push([sim.t, n]); }
  });
  for (const k of ACTIONS) own(k, (...a) => { if (doing) return Sim.prototype[k].apply(sim, a); if (!live) { out.blocked(); return null; } acts.push({ at, k, a }); const r = run(k, a); out.acted(k); return r; });
  own('note', (text, kind = 'info', ref = null) => { if (live && kind !== 'warn') marks.push({ t: sim.t, text, kind }); Sim.prototype.note.call(sim, text, kind, ref); });
  snapshot();

  const goLive = () => { if (live) return; const k = keys[keys.length - 1]; restore(k); replay(Infinity); live = true; playing = true; speed = 1; out.restored(); out.changed(); };
  return Object.defineProperties(out, Object.getOwnPropertyDescriptors({
    get isLive() { return live; }, get end() { return live ? sim.t : endT; }, get marks() { return marks; }, get curve() { return curve; }, get playing() { return playing; }, get speed() { return speed; }, get pace() { return live && out.follow ? 1 / DISPLAY : 1; }, get size() { return { keys: keys.length, steps: log.length }; },
    get era() { return era; }, since(at, act) { return { steps: Float64Array.from(log.slice(at)), acts: acts.slice(act), at: log.length, act: acts.length }; }, get place() { return [log.length, acts.length]; },
    // Go to a moment. rough: the nearest snapshot before it, for dragging.
    seek(t, rough = false) {
      if (live) { snapshot(); endT = sim.t; live = false; playing = false; } t = Math.max(0, Math.min(endT, t));
      let k = keys[0]; for (const q of keys) if (q.t <= t) k = q; else break; restore(k); if (!rough) replay(t); target = rough ? t : sim.t; out.restored(); out.changed();
    },
    goLive,
    // Leave the recorded shift here and carry on from this moment.
    resume() { if (live) return; era++; replay(target); log.length = at; acts = acts.filter(a => a.at < at); keys = keys.filter(k => k.at <= at); marks = marks.filter(m => m.t <= sim.t); curve = curve.filter(c => c[0] <= sim.t); nextCurve = sim.t; live = true; playing = true; speed = 1; out.restored(); out.changed(); },
    play(on = !playing) { if (live) { if (!on) this.seek(sim.t); return; } playing = on; out.changed(); }, setSpeed(n) { speed = n; out.changed(); },
    tick(dt) {
      if (live && out.follow) { let lag = out.follow() - sim.t; const stop = performance.now() + 14; while (lag > 1e-4) { sim.step(Math.min(lag, 1 / 30)); lag = out.follow() - sim.t; if (performance.now() > stop) break; } return; } // live data: keep to the real clock, and catch up after a pause
      if (live) return sim.step(dt); if (!playing) return; target += dt * speed * (sim.drill ? sim.drill.back === null ? 1 / DISPLAY : 3 / DISPLAY : 1); replay(target); if (at >= log.length) goLive(); },
  }));
}
