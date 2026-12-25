// Tests of the four ways to improve the warehouse. node bettertest.mjs [team|store|up]
import { JOBS, findTeam, short, teamCost, swaps, testSwaps, far, picked, machines, risk, upkeep, halts, carbon, co2 } from './src/better.js';
import { SAMPLE, costs, wages } from './src/cost.js';
import { TEAM, TIMES } from './src/team.js';
import { Sim } from './src/sim.js';
const what = process.argv[2] ?? 'team', p = SAMPLE['₹'], seen = new Map(), exec = async j => { const k = JSON.stringify(j); if (!seen.has(k)) seen.set(k, JOBS[j.job](j)); return seen.get(k); }; let bad = 0;
const ok = (name, good, more = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'BAD ', name, more); };
if (what === 'team') {
  const drops = JOBS.drops({ seed: 7 }), at = (t, volume = 1, times = TIMES) => JOBS.team({ seed: 7, volume, drops, team: { ...t, times } }), full = at(TEAM), few = at({ ...TEAM, load: 2 }), slow = at(TEAM, 1, { ...TIMES, pick: 60 });
  ok('today is on time', full.onTime > .98, full.onTime.toFixed(3)); ok('two loaders are too few', few.onTime < full.onTime && few.busy.load > .85, few.onTime.toFixed(3)); ok('nobody works more than all the time', [full, few, slow].every(r => Object.values(r.busy).every(b => b <= 1.02)));
  ok('a slow picker leaves parcels behind', slow.missed > 1 && full.missed === 0, slow.missed.toFixed(1)); ok('loading time is really spent', Math.abs(full.busy.load * 10 * 3600 - full.loaded * TIMES.load) < full.loaded * 5, (full.busy.load * 36000 / full.loaded).toFixed(1) + ' s a parcel, with walking');
  const g = { onTime: .98, volume: 1, times: TIMES, prices: p }, r = await findTeam(g, exec); ok('a team is found', r.met && !short(r.best, g).length, JSON.stringify(r.best.team)); ok('it is not dearer than today', teamCost(r.best, p) <= teamCost(r.today, p));
}
if (what === 'store') {
  const s = new Sim(7), S = swaps(s.slots, 40), all = S.flatMap(q => [q.from, q.to]); ok('no location is used twice', new Set(all).size === 80); ok('fast sellers come closer', S.every(q => far(s.slots[q.from].aisle) > far(s.slots[q.to].aisle) && s.slots[q.from].turns > s.slots[q.to].turns)); ok('floor level only, all full', all.every(i => picked(s.slots[i]) && s.slots[i].full)); ok('best first', S.every((q, i) => !i || q.metres <= S[i - 1].metres + 1e-9));
  const [a, b] = await testSwaps(s.slots, S, exec); ok('robots drive less', b.metres < a.metres, `${a.metres.toFixed(1)} to ${b.metres.toFixed(1)} m`); ok('as many pallets picked', b.picks > a.picks * .97, `${a.picks} to ${b.picks}`);
}
if (what === 'up') {
  const s = new Sim(7); for (let i = 0; i < 6000; i++) s.step(1 / 15); const M = machines(s); ok('all machines', M.length === 24); ok('more hours, more risk', risk({ run: 400, life: 500 }, 100) > risk({ run: 100, life: 500 }, 100)); const fresh = risk({ run: 0, life: 500 }, 500); ok('one in five before service', fresh > .18 && fresh < .24, fresh.toFixed(3));
  const H = await halts(exec), u = upkeep(M, p, H); ok('a stopped main belt costs parcels', H.main.late + H.main.full > 100); ok('service means fewer breakdowns', u.plan.fails < u.wait.fails, `${u.wait.fails.toFixed(1)} to ${u.plan.fails.toFixed(1)}`); ok('the best one is the cheapest', u.all.every(q => q.total >= u.plan.total));
  const dear = upkeep(M, { ...p, vehserve: 90000, beltserve: 200000 }, H); ok('dear service: wait longer', dear.plan.at > u.plan.at, dear.plan.at); const c = carbon(s, p); ok('carbon follows the energy', Math.abs(c.total - co2(s.used.vehicles + s.used.belts, p)) < 1e-6, c.total.toFixed(1) + ' kg'); ok('half solar, half carbon', Math.abs(carbon(s, { ...p, sun: 50 }).total * 2 - c.total) < 1e-9);
  const k = costs({ robots: 11, forklifts: 5, late: 0, full: 0, kwh: 0 }, p, 2); ok('wages are in the cost', Math.abs(k.wages - 2 * wages(p)) < 1e-9 && k.total > k.wages, k.wages);
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
