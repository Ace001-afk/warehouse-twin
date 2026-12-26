// The sums behind the four ways to improve the warehouse: the team, where goods are stored, upkeep and carbon. No page here, so workers and tests use it too.
import { Sim, SHIFT, AISLES, LANE, KWH, LAYOUT, setLayout } from './sim.js';
import { FEED } from './feed.js';
import { TEAM } from './team.js';
import { wages } from './cost.js';
const STEP = 1 / 20, SEEDS = [7, 23], mean = a => a.reduce((x, y) => x + y, 0) / a.length, HOUR = 600;
const quiet = s => { s.stepSafety = s.stepStaff = () => {}; return s; }, tidy = s => { for (const q of s.slots) if (q.found && !q.fixing) s.fixPallet(q.i); };
export const FULL = () => Math.min(SHIFT, FEED?.end ?? SHIFT);

export const JOBS = {
  // When robots bring a pallet to the pick station, over two displayed hours. The vehicles do not depend on the team, so once is enough.
  drops({ seed }) { const s = quiet(new Sim(seed, { volume: 1e-6, sameDay: true })), L = []; let n = 0; for (let i = 0; i < 2 * HOUR / STEP; i++) { s.step(STEP); if (s.made.picks > n) { n = s.made.picks; L.push(s.t); } if (i % 20 === 0) tidy(s); } return L; },
  // Belts, trucks and people, with pallets arriving at those moments. long: the whole shift instead of two hours.
  team({ team, seed, volume, drops, long }) {
    const s = quiet(new Sim(seed, { robots: 0, forklifts: 0, volume, sameDay: true, team, from: long ? 0 : FEED?.peak })), T = long ? FULL() : 2 * HOUR; let k = 0; s.fleet = []; s.ground = [];
    s.stepFleet = () => { while (s.t >= drops[k % drops.length] + Math.floor(k / drops.length) * 2 * HOUR) { k++; s.drop(); } }; for (let i = 0, n = Math.round(T / STEP); i < n; i++) s.step(STEP);
    const h = T / HOUR, late = s.lateNow(), W = s.team.work, busy = {}; for (const r in W) busy[r] = W[r] / T / team[r]; return { loaded: s.made.loaded / h, late: late / h, onTime: 1 - late / Math.max(1, s.made.loaded + late - s.made.late), missed: s.team.missed / h, full: s.made.full / h, busy };
  },
  // Two displayed hours of robots that follow the orders. where: product to location.
  store({ seed, weight, where }) { let drive = 0; const s = quiet(new Sim(seed, { volume: 1e-6, sameDay: true, demand: { weight, where } })); for (let i = 0; i < 2 * HOUR / STEP; i++) { s.step(STEP); if (i % 20 === 0) { tidy(s); for (const v of s.ground) if (v.kind === 'Robot' && v.v > .1) drive++; } } const R = s.ground.filter(v => v.kind === 'Robot'); return { picks: s.made.picks / 2, minutes: drive / 10 / Math.max(1, s.made.picks), metres: R.reduce((a, v) => a + v.dist, 0) / Math.max(1, s.made.picks), kwh: R.reduce((a, v) => a + v.used, 0) / 100 * KWH.Robot / 2, stored: s.made.stored / 2 }; },
  // Two displayed hours in another layout, with everything: vehicles, belts and trucks. The worker goes back to the layout in use afterwards.
  layout({ seed, layout, plan }) {
    const was = LAYOUT; setLayout(layout); try {
      const s = quiet(new Sim(seed, { ...plan, sameDay: true, from: FEED?.peak })), W = s.ground.map(() => 0); let worst = 0, wait = 0, seen = 0;
      for (let i = 0; i < 2 * HOUR / STEP; i++) { s.step(STEP); if (i % 20 === 0) { tidy(s); s.ground.forEach((v, k) => { W[k] = !v.act && v.u < .05 && !(v.wait > 0) ? W[k] + 1 : 0; worst = Math.max(worst, W[k]); if (!v.act) { seen++; if (v.idle > 1) wait++; } }); } }
      const m = s.made, moved = m.picks + m.stored; return { picks: m.picks / 2, stored: m.stored / 2, metres: s.ground.reduce((a, v) => a + v.dist, 0) / Math.max(1, moved), kwh: s.used.vehicles / 2, waiting: wait / Math.max(1, seen), stuck: worst > 90, onTime: 1 - s.lateNow() / Math.max(1, m.loaded + s.lateNow() - m.late), late: s.lateNow() / 2, full: m.full / 2, minutes: m.time / Math.max(1, m.loaded) / 10, places: s.slots.filter(q => !q.gone).length };
    } finally { setLayout(was); }
  },
  // One belt standing still for an hour in the middle of three, or none.
  halt({ seed, line }) { const s = quiet(new Sim(seed, { robots: 0, forklifts: 0, sameDay: true, from: FEED?.peak })); let due = 0; s.fleet = []; s.ground = []; s.stepFleet = dt => { due += dt * 48 / HOUR; if (due >= 1) { due--; s.pickQueue = Math.min(8, s.pickQueue + 2); } }; for (let i = 0; i < 3 * HOUR / STEP; i++) { const on = s.t >= HOUR * .5 && s.t < HOUR * 1.5; s.plans.halt = on ? line : null; s.step(STEP); } return { late: s.lateNow(), full: s.made.full }; },
};

// ---------- the team
export const MOST = { load: 10, pick: 4, check: 4 }, BUSY = .85, teamKey = t => `${t.load}/${t.pick}/${t.check}`; // nobody can work every second of a shift
const LEFT = 1; // parcels an hour the pickers may leave behind
export const short = (m, g) => [m.low < g.onTime && 'onTime', m.missed > LEFT && 'missed', ...['load', 'pick', 'check'].map(k => m.busy[k] > BUSY && k)].filter(Boolean);
export const teamCost = (m, p) => wages(p, m.team) + m.late * p.late + m.full * p.full;
const lack = (m, g) => Math.max(0, g.onTime - m.low) * 100 + Math.max(0, m.missed - LEFT) + ['load', 'pick', 'check'].reduce((a, k) => a + Math.max(0, m.busy[k] - BUSY) * 20, 0);
const join = (R, team) => ({ team, low: Math.min(...R.map(r => r.onTime)), ...Object.fromEntries(['loaded', 'late', 'onTime', 'missed', 'full'].map(k => [k, mean(R.map(r => r[k]))])), busy: Object.fromEntries(['load', 'pick', 'check'].map(k => [k, mean(R.map(r => r.busy[k]))])) });
// g: { onTime, volume, times, prices }. extra: a team to simulate as well. only: skip the search.
export async function findTeam(g, exec, tell = () => {}, extra = null, only = false) {
  const D = await Promise.all(SEEDS.map(seed => exec({ job: 'drops', seed }))); let done = 0; tell(.1); const run = async (t, long) => join(await Promise.all(SEEDS.map((seed, i) => exec({ job: 'team', seed, volume: g.volume, long, drops: D[i], team: { ...t, times: g.times } }))), t);
  const seen = new Map(), by = (a, b) => { const x = lack(a, g), y = lack(b, g); return x || y ? x - y : teamCost(a, g.prices) - teamCost(b, g.prices); }, first = [TEAM, ...(extra ? [extra] : [])].filter((t, i, L) => L.findIndex(o => teamKey(o) === teamKey(t)) === i);
  const batch = async (L, lo, hi) => { let k = 0; for (const m of await Promise.all(L.map(t => run(t, true).then(m => { tell(lo + (hi - lo) * ++k / L.length); return m; })))) seen.set(teamKey(m.team), m); };
  if (!only) { // each role by itself with plenty of the others gives an estimate for every team; the promising ones are then simulated for the whole shift
    const one = (k, n) => run({ ...MOST, [k]: n }).then(m => { tell(.1 + .45 * ++done / 18); return m; }), S = {}; await Promise.all(Object.keys(MOST).map(async k => { S[k] = await Promise.all(Array.from({ length: MOST[k] }, (_, i) => one(k, i + 1))); }));
    const base = S.load[MOST.load - 1], all = []; for (let load = 1; load <= MOST.load; load++) for (let pick = 1; pick <= MOST.pick; pick++) for (let check = 1; check <= MOST.check; check++) { const a = S.load[load - 1], b = S.pick[pick - 1], c = S.check[check - 1], add = k => a[k] + b[k] + c[k] - 2 * base[k]; all.push({ team: { load, pick, check }, late: Math.max(0, add('late')), low: Math.min(1, add('low')), full: Math.max(0, add('full')), missed: Math.max(0, add('missed')), busy: { load: a.busy.load, pick: b.busy.pick, check: c.busy.check } }); } all.sort(by);
    let at = 0, next = [...first]; for (;;) { while (next.length < 4 && at < all.length) { const t = all[at++].team; if (!seen.has(teamKey(t)) && !next.some(o => teamKey(o) === teamKey(t))) next.push(t); } const n = seen.size; await batch(next, .55 + .45 * Math.min(1, n / 12), .55 + .45 * Math.min(1, (n + 4) / 12)); next = []; const good = [...seen.values()].filter(m => !short(m, g).length).sort(by); if (seen.size >= 12 || lack(base, g) > .3 || (good.length >= 2 && by(good[0], all[at]) <= 0)) break; }
  } else await batch(first, .1, 1);
  tell(1); const L = [...seen.values()].sort(by), good = L.filter(m => !short(m, g).length); return { goal: g, met: good.length > 0, best: only ? null : (good[0] ?? L[0]), today: seen.get(teamKey(TEAM)), mine: extra && seen.get(teamKey(extra)), tested: seen.size };
}

// ---------- where goods are stored
export const picked = s => s.l === 0 && s.x > -23 && s.x < 38 && s.aisle >= 0 && s.aisle < AISLES.length && !s.off; // robots pick from the floor level only
export const sells = s => s.turns ** 3, far = a => 2 * Math.abs(AISLES[a] - LANE); // sells: a fifth of the locations get nearly half of the orders. far: metres there and back; the rest of the round is the same for every aisle
// The n swaps that save the most driving: a fast seller in a far aisle for a slow one in a near aisle.
export function swaps(slots, n) {
  const L = slots.filter(s => picked(s) && s.full && !s.busy && s.wrong === undefined).map(s => ({ s, w: sells(s), d: far(s.aisle) })), out = []; const total = slots.filter(picked).reduce((a, s) => a + sells(s), 0);
  while (out.length < n) { let top = null, best = 0; for (const a of L) if (!a.used) for (const b of L) { if (b.used || b.d >= a.d) continue; const v = (a.w - b.w) * (a.d - b.d); if (v > best) { best = v; top = [a, b]; } } if (!top) break; top[0].used = top[1].used = true; out.push({ from: top[0].s.i, to: top[1].s.i, metres: best / total, share: top[0].w / total }); } return out;
}
export async function testSwaps(slots, S, exec, tell = () => {}) {
  const weight = slots.map(s => picked(s) ? sells(s) : 0), same = slots.map((_, i) => i), moved = [...same]; for (const q of S) { moved[q.from] = q.to; moved[q.to] = q.from; } let k = 0;
  const R = await Promise.all([same, moved].flatMap(where => SEEDS.map(seed => exec({ job: 'store', seed, weight, where }).then(r => { tell(++k / 4); return r; })))), of = L => Object.fromEntries(Object.keys(L[0]).map(k => [k, mean(L.map(r => r[k]))])); return [of(R.slice(0, 2)), of(R.slice(2))];
}

// ---------- the layout
export const averaged = L => ({ ...Object.fromEntries(Object.keys(L[0]).map(k => [k, mean(L.map(r => r[k]))])), stuck: L.some(r => r.stuck), spread: Math.max(...L.map(r => r.picks)) - Math.min(...L.map(r => r.picks)) });
export const LSEEDS = [7, 23, 41];
// Every layout meets the same shifts.
export async function testLayouts(list, plan, exec, tell = () => {}, seeds = LSEEDS) { let k = 0; const n = list.length * seeds.length; return Promise.all(list.map(layout => Promise.all(seeds.map(seed => exec({ job: 'layout', seed, layout, plan }).then(r => { tell(++k / n); return r; }))).then(averaged))); }
// The dock doors nearest the scanner for the destinations with the most parcels. Equal ones keep their order.
export const nearDocks = counts => counts.map((n, c) => [n, c]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(q => q[1]);

// ---------- upkeep
// Wear-out: the chance to fail grows with running hours. About one in five fails before its service is due. An assumption, not measured data.
const SHAPE = 3.5, SCALE = 1.5; export const DOWN = { vehicle: 8, belt: 1, service: 2 }; // hours out of use: a broken vehicle, a broken belt, a vehicle in planned service
export const risk = (m, hours) => 1 - Math.exp((m.run / (SCALE * m.life)) ** SHAPE - ((m.run + hours) / (SCALE * m.life)) ** SHAPE);
export function machines(sim) { // with running hours a day, measured in this shift
  const h = Math.max(.01, sim.t / HOUR), V = k => { const L = sim.fleet.filter(v => v.kind === k && v.was > 0); return sim.t > 300 && L.length ? mean(L.map(v => (v.run - v.was) / h)) * 24 : { Drone: 12 }[k] ?? 22; }, day = { Robot: V('Robot'), Forklift: V('Forklift'), Drone: V('Drone') };
  return [...sim.motors.map(m => ({ id: m.id, name: m.name, kind: 'Belt', line: m.line, run: m.run, life: m.life, booked: m.booked, day: sim.t > 300 && m.was > 0 ? (m.run - m.was) / h * 24 : 16 })), ...sim.fleet.map(v => ({ id: v.id, name: v.kind, kind: v.kind, veh: v.i, run: v.run, life: v.life, booked: v.booked, day: day[v.kind] }))].map(m => ({ ...m, day: Math.max(.5, m.day) }));
}
// Many random futures of the next days. at: service when this share of its hours has run, or Infinity to wait for a failure.
export function futures(M, { days = 90, at = Infinity, runs = 400 }, p, halt) {
  let r = 12345; const rnd = () => { r = (r + 0x6D2B79F5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const o = { fails: 0, services: 0, repair: 0, stop: 0, late: 0, hours: 0 }; for (let n = 0; n < runs; n++) for (const m of M) {
    const belt = m.kind === 'Belt', rent = m.kind === 'Robot' ? p.robot : m.kind === 'Forklift' ? p.forklift : 0, k = SCALE * m.life, due = at * m.life; let age = m.run, left = days * m.day;
    for (;;) { const f = k * ((age / k) ** SHAPE - Math.log(1 - rnd())) ** (1 / SHAPE) - age, s = Math.max(0, due - age), use = Math.min(f, s); if (use >= left) break; left -= use; age = 0;
      if (f < s) { o.fails++; o.repair += belt ? p.beltfix : p.vehfix; if (belt) { const q = halt[m.line]; o.late += q.late + q.full; o.stop += q.late * p.late + q.full * p.full; o.hours += DOWN.belt; } else { o.stop += rent * DOWN.vehicle; o.hours += DOWN.vehicle; } } else { o.services++; o.repair += belt ? p.beltserve : p.vehserve; if (!belt) { o.stop += rent * DOWN.service; o.hours += DOWN.service; } } }
  } for (const k in o) o[k] /= runs; return { ...o, total: o.repair + o.stop, at };
}
export const WHEN = [.4, .5, .6, .7, .8, .9, 1, 1.1, 1.2];
export async function halts(exec, tell = () => {}) { let k = 0; const L = ['main', 'in0', 'in2', 'pick', 'qa', 'dock'], R = await Promise.all([null, ...L].map(line => Promise.all(SEEDS.map(seed => exec({ job: 'halt', seed, line }).then(r => { tell(++k / 14); return r; }))))), o = {}; L.forEach((l, i) => { o[l] = Object.fromEntries(['late', 'full'].map(q => [q, Math.max(0, mean(R[i + 1].map(r => r[q])) - mean(R[0].map(r => r[q])))])); }); return o; }
export function upkeep(M, p, halt, days = 90) { const wait = futures(M, { days }, p, halt), all = WHEN.map(at => futures(M, { days, at }, p, halt)); return { wait, all, plan: all.reduce((a, b) => b.total < a.total ? b : a), usual: all[WHEN.indexOf(1)] }; }

// ---------- carbon
export const co2 = (kwh, p) => kwh * p.co2 * (1 - Math.min(100, p.sun) / 100); // kg
export function carbon(sim, p) { const of = k => sim.fleet.filter(v => v.kind === k).reduce((a, v) => a + v.used, 0) / 100 * KWH[k], P = [['Forklifts', of('Forklift')], ['Robots', of('Robot')], ['Drones', of('Drone')], ['Belts', sim.used.belts]].map(([n, k]) => [n, co2(k, p)]), total = P.reduce((a, [, v]) => a + v, 0), hours = Math.max(.02, sim.t / HOUR); return { parts: P, total, hours, each: total * 1000 / Math.max(1, sim.made.loaded), shift: total / hours * 8, year: total / hours * 24 * 365 / 1000 }; }
