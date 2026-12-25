// Finds the best plan for a goal. Fleet and belts hardly influence each other: vehicles matter to the belts only through the pallets they bring. So a
// few short runs of each are enough to estimate every combination. The most promising ones are then simulated in full, and only those results are shown.
import { Sim } from './sim.js';
import { FEED } from './feed.js';
import { runShift } from './plan.js';
import { costOf } from './cost.js';
export const ROBOTS = Array.from({ length: 14 }, (_, i) => i + 6), LIFTS = [3, 4, 5, 6, 7], BELTS = [.75, 1, 1.25, 1.5], COUNT = ROBOTS.length * LIFTS.length * BELTS.length;
export const SEEDS = [7, 23], AWAY = 3, NOW = { robots: 11, forklifts: 5, belt: 1 }; // AWAY: inbound parcels an hour a plan may turn away
const STEP = 1 / 20, R = [6, 9, 12, 15, 19], F = [3, 5, 7], PACE = [20, 40, 62], mean = a => a.reduce((x, y) => x + y, 0) / a.length;

const JOBS = {
  fleet({ robots, forklifts }) { // one displayed hour of vehicles, with no parcels
    const s = new Sim(11, { robots, forklifts, volume: 1e-6, sameDay: true }); s.stepSafety = s.stepStaff = () => {}; for (let i = 0; i < 600 / STEP; i++) { s.step(STEP); if (i % 20 === 0) for (const q of s.slots) if (q.found && !q.fixing) s.fixPallet(q.i); } return { picks: s.made.picks, stored: s.made.stored, kwh: s.used.vehicles };
  },
  belts({ belt, pace, volume, seed }) { // two displayed hours of belts and trucks, with pallets arriving at a steady pace
    const s = new Sim(seed, { robots: 0, forklifts: 0, belt, volume, sameDay: true, from: FEED?.peak }); let due = 0; s.fleet = []; s.ground = []; s.stepSafety = s.stepStaff = () => {}; s.stepFleet = dt => { if (s.t > 60) due += dt * pace / 600; if (due >= 1) { due--; s.pickQueue = Math.min(8, s.pickQueue + 2); } }; for (let i = 0; i < 1200 / STEP; i++) s.step(STEP);
    return { onTime: 1 - s.made.late / Math.max(1, s.made.loaded), late: s.made.late / 2, full: s.made.full / 2, kwh: s.used.belts / 2 };
  },
  shift({ plan, seed }) { return runShift(seed, plan); },
};
export const doJob = j => JOBS[j.job](j);

const spot = (L, v) => { let i = 0; while (i < L.length - 2 && v > L[i + 1]) i++; return [i, Math.max(0, Math.min(1, (v - L[i]) / (L[i + 1] - L[i])))]; }, mix = (a, b, t) => { const o = {}; for (const k in a) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
export const key = p => `${p.robots}/${p.forklifts}/${p.belt}`;
// What a plan falls short of. low: the worse of the two shifts, so one lucky shift is not enough.
export const misses = (m, g) => [m.low < g.onTime && 'onTime', m.picks < g.picks && 'picks', m.stored < g.stored && 'stored', m.full > AWAY && 'full'].filter(Boolean);
const lack = (m, g) => Math.max(0, g.onTime - m.low) * 100 + Math.max(0, g.picks - m.picks) / 4 + Math.max(0, g.stored - m.stored) / 2 + Math.max(0, m.full - AWAY) / 5;
export const value = (m, g) => g.aim === 'cost' ? costOf(m, g.prices) : g.aim === 'fleet' ? m.robots + m.forklifts + m.kwh / 1e3 : g.aim === 'late' ? (1 - m.onTime) * 1e3 + m.kwh / 1e3 : m.kwh;
export const better = g => (a, b) => { const x = lack(a, g), y = lack(b, g); return x || y ? x - y : value(a, g) - value(b, g); };

// exec(job) runs one job somewhere and promises its result. cache: kept between searches, since most runs do not depend on the goal.
export async function findPlans(g, exec, tell = () => {}, cache = new Map(), most = 12) {
  const once = j => { const k = JSON.stringify(j); if (!cache.has(k)) { const p = exec(j); cache.set(k, p); p.catch(() => cache.delete(k)); } return cache.get(k); };
  let done = 0; const quick = [...R.flatMap(robots => F.map(forklifts => ({ job: 'fleet', robots, forklifts }))), ...BELTS.flatMap(belt => PACE.flatMap(pace => SEEDS.map(seed => ({ job: 'belts', belt, pace, volume: g.volume, seed }))))];
  const Q = await Promise.all(quick.map(j => once(j).then(r => { tell(.35 * ++done / quick.length, 'quick', 0); return r; }))), cars = (i, j) => Q[i * F.length + j], line = (b, p, s) => Q[R.length * F.length + (b * PACE.length + p) * SEEDS.length + s];
  const all = ROBOTS.flatMap(robots => LIFTS.flatMap(forklifts => { const [i, u] = spot(R, robots), [j, v] = spot(F, forklifts), c = mix(mix(cars(i, j), cars(i + 1, j), u), mix(cars(i, j + 1), cars(i + 1, j + 1), u), v), [p, t] = spot(PACE, c.picks); return BELTS.map((belt, b) => { const S = SEEDS.map((_, s) => mix(line(b, p, s), line(b, p + 1, s), t)); return { robots, forklifts, belt, picks: c.picks, stored: c.stored, kwh: c.kwh + mean(S.map(x => x.kwh)), onTime: mean(S.map(x => x.onTime)), low: Math.min(...S.map(x => x.onTime)), late: mean(S.map(x => x.late)), full: mean(S.map(x => x.full)) }; }); }));
  const full = async p => { const S = await Promise.all(SEEDS.map(seed => once({ job: 'shift', seed, plan: { robots: p.robots, forklifts: p.forklifts, belt: p.belt, volume: g.volume, dwell: 1, stop: 0 } }))), m = {}; for (const k in S[0]) if (k !== 'bins') m[k] = mean(S.map(r => r[k])); m.bins = S[0].bins.map((_, i) => mean(S.map(r => r.bins[i])) * 6); return { ...m, low: Math.min(...S.map(r => r.onTime)), robots: p.robots, forklifts: p.forklifts, belt: p.belt }; };
  const seen = new Map(), by = better(g), fix = {}; let guess = all; const batch = async L => { const n = seen.size; let k = 0; const M = await Promise.all(L.map(p => full(p).then(m => { tell(.35 + .65 * Math.min(1, (n + ++k) / 9), 'full', n + k); return m; }))); for (const m of M) seen.set(key(m), m); };
  let next = [NOW]; for (;;) {
    next.push(...guess.filter(p => !seen.has(key(p)) && !next.some(q => key(q) === key(p))).sort(by).slice(0, 4 - next.length)); await batch(next); next = [];
    // full runs show how far the estimates are off; correct the rest by that much
    for (const k of ['picks', 'stored', 'kwh', 'onTime', 'low', 'late', 'full']) fix[k] = mean([...seen.values()].map(m => m[k] - all.find(p => key(p) === key(m))[k])); guess = all.map(p => { const o = { ...p }; for (const k in fix) o[k] += fix[k]; o.full = Math.max(0, o.full); o.late = Math.max(0, o.late); return o; });
    const good = [...seen.values()].filter(m => !misses(m, g).length).sort(by), left = guess.filter(p => !seen.has(key(p))).sort(by)[0]; if (seen.size >= most || !left) break; if (good.length >= 3 && by(good[0], left) <= 0) break; if (seen.size >= 8 && !good.length && misses(left, g).length) break;
  }
  const full_ = [...seen.values()].sort(by), good = full_.filter(m => !misses(m, g).length), now = seen.get(key(NOW)); tell(1, 'full', seen.size);
  return { goal: g, met: good.length > 0, best: (good.length ? good : full_).slice(0, 4), now, tested: seen.size, all: guess.map(p => seen.get(key(p)) ?? p) };
}
// What one step less on a goal would save, going by the estimates.
export function trade(r, steps) {
  if (!r.met) return null; const at = g => r.all.filter(p => !misses(p, g).length).sort(better(g)).map(p => value(p, g))[0], was = value(r.best[0], r.goal); let top = null; for (const k of ['picks', 'stored', 'onTime']) { const L = steps[k], to = L[L.indexOf(r.goal[k]) - 1]; if (to === undefined || to === 0) continue; const save = was - (at({ ...r.goal, [k]: to }) ?? was); if (save > was * .023 && (!top || save > top.save)) top = { k, to, save, was }; } return top;
}
