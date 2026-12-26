// Looks ahead. Runs beside the page: keeps an exact copy of the live shift, plays the next 25 displayed minutes several times with different
// chance (parcels that have not arrived yet are unknown), then plays them again with each possible fix to see whether it really helps.
import { Sim, CAP, useFeed, setLayout } from './sim.js';
import { FEED } from './feed.js';
export const AHEAD = 250, STEP = 1 / 20;
// Belts, trucks and parcels are simulated in full. Vehicles only matter here through the pallets they bring to the pick belt, so they keep their recent pace.
function copy(s) {
  const c = Object.assign(Object.create(Sim.prototype), structuredClone({ ...s, slots: [], fleet: s.fleet.map(({ i, id, kind, task }) => ({ i, id, kind, task })), ground: [], heat: null, results: [], buckets: [], tens: [], left: [], done: [], log: [], near: [], passing: [], gentle: [] })), pace = s.t > 200 ? s.made.picks / s.t : .08; let due = 0; c.nextWrong = c.nextInc = Infinity;
  c.meter = c.stepSafety = c.stepStaff = () => {}; c.stepFleet = dt => { due += dt * pace; if (due >= 1) { due--; c.pickQueue = Math.min(8, c.pickQueue + 2); } }; return c;
}
// With every vehicle and pallet, for what happens in the aisles. Slower, so only used when something is blocked.
function whole(s) {
  const path = s.ground.map(v => v.path); s.ground.forEach(v => { v.path = null; }); let c; try { c = Object.assign(Object.create(Sim.prototype), structuredClone({ ...s, heat: null, results: [], buckets: [], tens: [], left: [], done: [], log: [], near: [], passing: [], gentle: [] })); } finally { s.ground.forEach((v, i) => { v.path = path[i]; }); }
  c.ground.forEach((v, i) => { v.path = path[i]; }); c.nextWrong = c.nextInc = Infinity; c.meter = c.stepSafety = c.stepStaff = () => {}; return c;
}
// How long each open incident lasts and what it costs, if these actions are taken now. Without help, staff notice after a while.
function outcome(from, acts, aisles) {
  const s = aisles ? whole(from) : copy(from), lost = q => q.reduce((a, x) => a + x.lost, 0), was = lost(from.incidents), known = new Set(from.incidents.map(q => q.n)); for (const [f, ...a] of acts) s[f](...a); const end = from.t + AHEAD; while (s.t < end && s.incidents.some(q => known.has(q.n))) s.step(STEP);
  const all = [...s.solved.filter(q => known.has(q.n)), ...s.incidents.filter(q => known.has(q.n))]; return { ends: Object.fromEntries(all.map(q => [q.n, ((q.end ?? end) - from.t) / 10])), lost: (lost(all) - was) / 10 };
}
const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

function future(from, k, acts) {
  const s = copy(from); s.r = (Math.imul(from.r ^ (k + 1) * 7919, 2654435761) + k) | 0; for (const [f, ...a] of acts) s[f](...a);
  const T = s.trucks.map(t => ({ on: t.state === 'docked', plan: s.t + Math.max(0, t.cutoff), held: t.held, load: t.load, left: null, miss: [] })), full = s.made.full, late0 = s.made.late, watch = new Map(), end = from.t + AHEAD, D = T.map(() => 0);
  for (const p of s.parcels.values()) if (p.state === 'belt') watch.set(p.id, p);
  while (s.t < end) {
    s.step(STEP);
    T.forEach((q, i) => { if (!q.on || q.left !== null) return; const t = s.trucks[i]; q.load = t.load; if (t.state === 'docked') return; q.left = s.t; for (const p of s.parcels.values()) if (p.state === 'belt' && p.dest === i && p.line !== 'qa') q.miss.push([p, Math.max(1, s.eta(p) - 18)]); });
  }
  let late = s.made.late - late0; for (const p of s.parcels.values()) if (p.state === 'belt' && p.promise < s.t) { late++; D[p.dest]++; } else if ((p.state === 'loaded' || p.state === 'departed') && p.late && p.events[p.events.length - 1][0] > from.t) D[p.dest]++;
  // a parcel counts as missed when it is late now but would have been on time had the truck still been there
  T.forEach(q => { q.full = q.load >= CAP; q.miss = q.miss.filter(([p, n]) => (p.late || (p.state === 'belt' && p.promise < s.t)) && p.promise > q.left + n); q.need = q.miss.length ? Math.max(...q.miss.map(m => m[1])) : 0; });
  return { late, docks: D, trucks: T, full: s.made.full - full, qa: s.lines.qa.length };
}
const run = (s, n, acts) => { const R = []; for (let k = 0; k < n; k++) R.push(future(s, k, acts)); return { R, late: mean(R.map(r => r.late)), full: mean(R.map(r => r.full)), dock: i => mean(R.map(r => r.docks[i])) }; };

export function look(s, n = 3, tell = () => {}) {
  const base = run(s, n, []), out = [], tried = [], yard = []; tell(.3);
  const stuck = s.incidents.filter(q => !q.asked), belt = s.incidents.find(q => q.kind === 'belt'); // who should be helped first: each one is tried first, the others right after
  if (stuck.length) { const aisles = stuck.some(q => q.aisle >= 0), O = outcome(s, [], aisles), L = stuck.map(q => { const acts = [q, ...stuck.filter(o => o !== q)].map(o => ['send', o.n]), F = outcome(s, acts, aisles), late = belt && !belt.asked ? run(s, n, acts).late : base.late, c = { kind: 'inc', n: q.n, inc: q.kind, before: O.ends[q.n], after: F.ends[q.n], lost: [O.lost, F.lost], late: [base.late, late], acts: [['send', q.n]] }; c.gain = base.late - late + (O.lost - F.lost) * .5 + (c.before - c.after) * .1; c.works = c.after < c.before - .1; if (!c.works) c.acts = null; return c; }); L.sort((a, b) => b.gain - a.gain); out.push(...L); }
  if (s.jam && !belt) tried.push({ kind: 'jam', acts: [['setJam', false]] });
  else s.trucks.forEach((t, i) => {
    const Q = base.R.map(r => r.trucks[i]).filter(q => q.on && q.left !== null); if (t.state !== 'docked' || t.held || !Q.length) return; const hit = Q.filter(q => q.miss.length), left = mean(Q.map(q => q.left)), plan = Q[0].plan;
    const full = hit.filter(q => q.full).length > hit.length / 2;
    if (hit.length > n / 2 && full) tried.push({ kind: 'full', dock: i, at: left, miss: mean(hit.map(q => q.miss.length)), sure: hit.length / n, acts: [['dispatch', i]] });
    else if (hit.length > n / 2) { const wait = Math.ceil((mean(hit.map(q => q.need)) + 3) / 10) * 10; if (wait <= 120) tried.push({ kind: 'dock', dock: i, at: Math.min(plan, left), min: wait / 10, miss: mean(hit.map(q => q.miss.length)), sure: hit.length / n, acts: [['extend', i, Math.max(10, Math.round((left - plan) / 10) * 10 + wait)]] }); }
    else if (left - plan > 25) { const d = Math.round((left - plan) / 10) * 10, before = s.trucks.map((q, j) => ({ j, L: mean(base.R.map(r => r.trucks[j].left ?? 1e9)) })).filter(q => q.j !== i && q.L < left && s.trucks[q.j].state === 'docked').sort((a, b) => b.L - a.L)[0]; yard.push({ kind: 'yard', dock: i, at: plan, plan, min: d / 10, sure: 1, before: (left - plan) / 10, tries: [...(t.cutoff > d ? [[['extend', i, -d]]] : []), ...(before && s.trucks[before.j].cutoff > d ? [[['extend', before.j, -d]]] : [])] }); }
  });
  tried.sort((a, b) => (b.miss ?? 99) - (a.miss ?? 99)); tried.length = Math.min(tried.length, 3);
  if (!s.jam && (base.late >= 5 || base.full >= 4) && s.plans.belt < 1.25) tried.push({ kind: 'belt', acts: [['setBelt', 1.25]] });
  if (s.plans.belt > 1 && !s.jam && base.late < 3 && base.full < 1) { const f = run(s, n, [['setBelt', 1]]); if (f.late <= base.late + .5 && f.full <= base.full + .3) out.push({ kind: 'slow', by: 'late', before: base.late, after: f.late, works: true, acts: [['setBelt', 1]] }); }
  if (s.lines.qa.filter(p => !p.fixed).length >= 3) tried.push({ kind: 'label', count: s.lines.qa.length, acts: [['relabel']] });
  tried.forEach((c, i) => {
    const f = run(s, n, c.acts), here = c.dock !== undefined ? [base.dock(c.dock), f.dock(c.dock)] : c.kind === 'belt' && base.full >= 4 ? [base.full, f.full] : [base.late, f.late]; tell(.3 + .7 * (i + 1) / tried.length);
    const good = here[0] - here[1] >= Math.max(c.dock !== undefined ? .6 : 1, here[0] * .2) && f.late <= base.late + (c.dock !== undefined ? .7 : .4); if (!good && !['dock', 'full', 'jam'].includes(c.kind)) return;
    out.push({ ...c, by: c.kind === 'belt' && base.full >= 4 ? 'full' : 'late', before: here[0], after: here[1], works: good, acts: good ? c.acts : null });
  });
  for (const y of yard.slice(0, 2)) { for (const acts of y.tries) { const f = run(s, n, acts), after = mean(f.R.map(r => ((r.trucks[y.dock].left ?? s.t + AHEAD) - y.plan) / 10)), others = Math.max(...s.trucks.map((_, j) => j === y.dock || base.R[0].trucks[j].left === null ? 0 : mean(f.R.map((r, k) => Math.max(0, (r.trucks[j].left ?? 0) - Math.max(r.trucks[j].plan, base.R[k].trucks[j].left ?? 0)))))); if (after < 1 && others < 20 && f.late <= base.late + .7) { Object.assign(y, { after: Math.max(0, after), acts, works: true }); break; } } delete y.tries; out.push(y); }
  const rank = { inc: -1, slow: 6, jam: 0, dock: 1, full: 2, belt: 3, label: 4, yard: 5 }; out.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.at ?? 0) - (b.at ?? 0));
  return { t: s.t, until: s.t + AHEAD, late: base.late, full: base.full, runs: n, list: out };
}

// The copy is kept in step by sending it every step and action of the live shift.
export function makeMirror(seed) {
  let sim = new Sim(seed), at = 0, acts = [];
  return { get sim() { return sim; }, take(m) { if (m.state) { sim = Object.assign(Object.create(Sim.prototype), m.state); at = m.at; acts = []; return; } acts.push(...m.acts); const go = () => { while (acts.length && acts[0].at <= at) { const a = acts.shift(); sim[a.k](...a.a); } }; for (const dt of m.steps) { go(); sim.step(dt); at++; } go(); } };
}
// Live data only knows what has already arrived. For the next minutes, assume that parcels keep coming as they did in the last ones.
export function guess(F, t) {
  const R = F.rows, span = Math.min(AHEAD, t), a = R.t.findIndex(v => v > t), at = a < 0 ? R.t.length : a, tail = {}, all = []; for (const k in R) tail[k] = R[k].slice(at); if (span < 50) return () => {}; // too early to say
  const past = []; for (let i = at - 1; i >= 0 && R.t[i] > t - span; i--) past.push(i); past.reverse(); const known = tail.t.map((v, i) => ({ t: v, i })), rows = known.map(q => Object.fromEntries(Object.keys(R).map(k => [k, tail[k][q.i]]))), booked = rows.filter(r => r.t <= t + AHEAD).length, want = Math.round(past.length * AHEAD / span), add = Math.max(0, want - booked);
  for (let n = 0; n < add && past.length; n++) { const i = past[Math.floor((n + .5) * past.length / add) % past.length], v = t + (n + .5) / add * AHEAD; all.push({ t: v, d: R.d[i], due: R.due[i] ? v + R.due[i] - R.t[i] : 0, id: 'next-' + n, kg: R.kg[i], type: R.type[i] }); }
  const put = L => { for (const k in R) { R[k].length = at; for (const q of L) R[k].push(q[k]); } }; put([...rows, ...all].sort((x, y) => x.t - y.t)); return () => put(rows);
}
if (typeof WorkerGlobalScope !== 'undefined') { let M = null; onmessage = e => { const m = e.data; if (m.feed) return useFeed(m.feed); if (m.layout) return setLayout(m.layout); if (m.rows) { for (const k in m.rows) { FEED.rows[k].length = m.keep; FEED.rows[k].push(...m.rows[k]); } return; } M ??= makeMirror(m.seed); if (m.state || m.steps) M.take(m); if (m.look) { const t = performance.now(), undo = FEED?.live ? guess(FEED, M.sim.t) : null, r = look(M.sim, m.look, x => postMessage({ part: x })); undo?.(); postMessage({ result: r, era: m.era, ms: performance.now() - t }); } }; }
