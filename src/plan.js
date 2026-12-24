// Runs one plan of the what-if comparison away from the page's own thread. Several shifts, so one lucky day does not decide.
import { Sim } from './sim.js';
import { doJob } from './finder.js';
export const HOURS = 2, STEP = 1 / 20, T = HOURS * 600, BIN = 100; // 100 s is 10 displayed minutes
export function runShift(seed, p, tell = () => {}) {
  const s = new Sim(seed, { robots: p.robots, forklifts: p.forklifts, volume: p.volume, belt: p.belt, dwell: p.dwell, sameDay: true }), bins = [], N = Math.round(T / STEP), stop = p.stop * 10; let last = 0, wait = 0, seen = 0, most = 0;
  for (let i = 0; i < N; i++) {
    if (stop && s.t >= 400 && s.t < 400 + stop && !s.jam) s.setJam(true); if (s.jam && s.t >= 400 + stop) s.setJam(false); s.step(STEP);
    if (i % 20 === 0) { for (const v of s.ground) if (!v.act) { seen++; if (v.idle > 1) wait++; } let n = 0; for (const k in s.lines) n += s.lines[k].length; most = Math.max(most, n); for (const q of s.slots) if (q.found && !q.fixing) s.fixPallet(q.i); }
    if ((i + 1) % Math.round(BIN / STEP) === 0) { bins.push(s.made.loaded - last); last = s.made.loaded; tell((i + 1) / N); }
  }
  const m = s.made; return { perHour: m.loaded / HOURS, onTime: 1 - m.late / Math.max(1, m.loaded), late: m.late / HOURS, minutes: m.time / Math.max(1, m.loaded) / 10, picks: m.picks / HOURS, stored: m.stored / HOURS, waiting: wait / Math.max(1, seen), full: m.full / HOURS, most, kwh: (s.used.vehicles + s.used.belts) / HOURS, bins };
}
if (typeof WorkerGlobalScope !== 'undefined') onmessage = e => { if (e.data.job) return postMessage({ id: e.data.id, result: doJob(e.data) }); const { plan, seeds } = e.data, R = seeds.map((s, i) => runShift(s, plan, x => postMessage({ part: (i + x) / seeds.length }))); postMessage({ result: R }); };
