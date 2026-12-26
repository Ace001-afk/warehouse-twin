// Runs one plan of the what-if comparison away from the page's own thread. Several shifts, so one lucky day does not decide.
import { Sim, SHIFT, useFeed, setLayout } from './sim.js';
import { FEED } from './feed.js';
import { doJob } from './finder.js';
import { JOBS } from './better.js';
export const HOURS = 2, STEP = 1 / 20, T = HOURS * 600, BIN = 100; // 100 s is 10 displayed minutes
export function runShift(seed, p, tell = () => {}) {
  const s = new Sim(seed, { robots: p.robots, forklifts: p.forklifts, volume: p.volume, belt: p.belt, dwell: p.dwell, careful: p.careful, sameDay: true, from: FEED?.peak }), bins = [], N = Math.round(T / STEP), stop = p.stop * 10; s.stepSafety = () => {}; let last = 0, wait = 0, seen = 0, most = 0;
  for (let i = 0; i < N; i++) {
    if (stop && s.t >= 400 && s.t < 400 + stop && !s.jam) s.setJam(true); if (s.jam && s.t >= 400 + stop) s.setJam(false); s.step(STEP);
    if (i % 20 === 0) { for (const v of s.ground) if (!v.act) { seen++; if (v.idle > 1) wait++; } let n = 0; for (const k in s.lines) n += s.lines[k].length; most = Math.max(most, n); for (const q of s.slots) if (q.found && !q.fixing) s.fixPallet(q.i); }
    if ((i + 1) % Math.round(BIN / STEP) === 0) { bins.push(s.made.loaded - last); last = s.made.loaded; tell((i + 1) / N); }
  }
  const m = s.made; return { perHour: m.loaded / HOURS, onTime: 1 - m.late / Math.max(1, m.loaded), late: m.late / HOURS, minutes: m.time / Math.max(1, m.loaded) / 10, picks: m.picks / HOURS, stored: m.stored / HOURS, waiting: wait / Math.max(1, seen), full: m.full / HOURS, most, kwh: (s.used.vehicles + s.used.belts) / HOURS, bins };
}
// The whole imported day with today's vehicles, hour by hour. It runs on for up to an hour, until everything that came in has been loaded.
export function runDay(tell = () => {}, p = {}) {
  const s = new Sim(7, { sameDay: true, ...p }), hours = [], end = FEED.end, of = () => ({ loaded: s.made.loaded, late: s.made.late, full: s.made.full }); let was = of(); s.stepSafety = s.stepStaff = () => {}; const left = () => { let n = s.gate.length; for (const q of s.parcels.values()) if (q.state === 'belt') n++; return n; };
  for (let i = 1; s.t < end - .001 || (s.t < end + 600 && left()); i++) { s.step(STEP); if (i % 20 === 0) for (const q of s.slots) if (q.found && !q.fixing) s.fixPallet(q.i); if (i % (600 / STEP) === 0) { const n = of(); hours.push({ loaded: n.loaded - was.loaded, late: n.late - was.late, full: n.full - was.full }); was = n; } if (i % 400 === 0) tell(Math.min(1, s.t / end)); }
  const n = of(); if (n.loaded > was.loaded || n.full > was.full) hours.push({ loaded: n.loaded - was.loaded, late: n.late - was.late, full: n.full - was.full }); return { ...n, left: left(), minutes: s.made.time / Math.max(1, n.loaded) / 10, picks: s.made.picks, stored: s.made.stored, kwh: s.used.vehicles + s.used.belts, hours, time: s.t };
}
// A whole shift with today's vehicles and random incidents, to see where they come too close to people. An imported day is cut at 8 hours.
export function runSafety(tell = () => {}, { seed = 7, careful = false } = {}) {
  const s = new Sim(seed, { sameDay: true, careful }), end = Math.min(SHIFT, FEED?.end ?? SHIFT), dt = 1 / 15; s.setRisk(true, true); for (let i = 1; s.t < end - .001; i++) { s.step(dt); if (i % 300 === 0) tell(s.t / end); if (i % 15 === 0) for (const q of s.slots) if (q.found && !q.fixing) s.fixPallet(q.i); }
  return { near: s.near, gentle: s.gentle, time: s.t, incidents: s.incN, loaded: s.made.loaded, late: s.made.late, pallets: s.made.picks + s.made.stored, kwh: s.used.vehicles + s.used.belts };
}
// A few hours in one kind of weather. Vehicles keep a steady pace, because only the belts and the trucks decide here.
export function runRoad(seed, road, hours = FEED ? 2 : 4) {
  const s = new Sim(seed, { sameDay: true, from: FEED?.peak, road }), end = hours * 600; let due = 0; s.stepSafety = s.stepStaff = s.meter = () => {}; s.nextWrong = s.nextInc = Infinity; s.stepFleet = dt => { due += dt * .08; if (due >= 1) { due--; s.pickQueue = Math.min(8, s.pickQueue + 2); } };
  for (let i = Math.round(end / STEP); i > 0; i--) s.step(STEP); const m = s.made; return { loaded: m.loaded / hours, late: m.late / hours, full: m.full / hours, onTime: 1 - m.late / Math.max(1, m.loaded), trucks: s.left.length, sum: s.road.sum };
}
if (typeof WorkerGlobalScope !== 'undefined') onmessage = e => { if (e.data.feed) return useFeed(e.data.feed); if (e.data.layout && !e.data.job) return setLayout(e.data.layout); if (e.data.road) return postMessage({ result: runRoad(e.data.seed, e.data.road) }); if (e.data.safety) return postMessage({ result: runSafety(x => postMessage({ part: x }), e.data.safety) }); if (e.data.day) return postMessage({ result: runDay(x => postMessage({ part: x }), { careful: e.data.careful }) }); if (e.data.job) return postMessage({ id: e.data.id, result: JOBS[e.data.job]?.(e.data) ?? doJob(e.data) }); const { plan, seeds } = e.data, R = seeds.map((s, i) => runShift(s, plan, x => postMessage({ part: (i + x) / seeds.length }))); postMessage({ result: R }); };
