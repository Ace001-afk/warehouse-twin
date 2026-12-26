// The four pages that improve the warehouse: the team, where goods are stored, upkeep, and carbon. The sums are in better.js; long ones run in workers.
import { findTeam, short, teamCost, teamKey, MOST, swaps, testSwaps, machines, risk, upkeep, halts, carbon } from './better.js';
import { TEAM, TIMES } from './team.js';
import { wages } from './cost.js';
import { setUp } from './start.js';
import { LAYOUT } from './sim.js';
import { isBase } from './layout.js';
import { makeEditor } from './edit.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
const n0 = v => Math.round(v).toLocaleString('en'), n1 = v => v.toFixed(1), pct = v => n1(v * 100) + '%', p0 = v => Math.round(v * 100) + '%', many = (n, w) => `${n0(n)} ${w}${Math.round(n) === 1 ? '' : 's'}`, DAYS = 90, WEEK = 7;
const teamName = t => `${many(t.load, 'loader')}, ${many(t.pick, 'picker')} and ${many(t.check, 'checker')}`;

export function makeImprove(A) {
  const { sim, past, hud, money, whatif } = A, box = $('#better'), cache = new Map(); let mode = 'team', pool = [], queue = [], token = 0, busy = '', upSig = '', beat = 0;
  // ---- workers. One processor core stays free for the page. Results are kept, since the same question always has the same answer.
  const feed = () => { for (const q of pool) if (!q.now && queue.length) { q.now = queue.shift(); q.w.postMessage(q.now.j); } };
  const hire = () => { while (pool.length < Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))) { const q = { w: new Worker('plan.js', { type: 'module' }), now: null }; setUp(q.w); q.w.onmessage = e => { const { ok } = q.now; q.now = null; ok(e.data.result); feed(); }; q.w.onerror = e => { const no = q.now?.no; q.now = null; no?.(new Error(e.message || 'Worker failed')); }; pool.push(q); } };
  const exec = j => { const k = JSON.stringify(j); if (!cache.has(k)) { const p = new Promise((ok, no) => { queue.push({ j, ok, no }); feed(); }); cache.set(k, p); p.catch(() => cache.delete(k)); } return cache.get(k); };
  function stop() { token++; const L = [...queue, ...pool.map(q => q.now).filter(Boolean)]; queue = []; pool.forEach(q => q.w.terminate()); pool = []; for (const q of L) q.no(new Error('stopped')); busy = ''; paint(); }
  // f gets a function that moves the progress bar. Only the latest job may show its result.
  async function work(name, say, f, done) {
    stop(); const my = token; busy = name; hire(); say.textContent = ''; const bar = $('#bbar i'); bar.style.width = '0'; paint(); await new Promise(ok => setTimeout(ok)); if (my !== token) return; // cancelled runs leave the cache first
    try { const r = await f(x => { if (my === token) bar.style.width = x * 100 + '%'; }); if (my !== token) return; stop(); done(r); if (!hud.wide()) say.scrollIntoView({ block: 'start', behavior: hud.still ? 'auto' : 'smooth' }); } catch (e) { if (my !== token) return; console.error(e); stop(); say.textContent = 'This could not be simulated. Try again.'; }
  }
  function table(t, head, rows) { t.replaceChildren(); const h = el('thead'), r = el('tr'), b = el('tbody'); head.forEach(x => r.append(el('th', '', x))); h.append(r); b.append(...rows.map(([name, ...v]) => { const tr = el('tr'); tr.append(el('th', '', name), ...v.map(x => Array.isArray(x) ? el('td', x[1], x[0]) : el('td', '', x))); return tr; })); t.append(h, b); }
  function stepper(host, name, list, show, get, put, note) { const row = el('div', 'wrow'), w = el('div', 'step'), less = el('button', '', '−'), v = el('b'), more = el('button', '', '+'), t = el('span', '', name); if (note) t.append(el('small', '', note)); less.setAttribute('aria-label', name + ': less'); more.setAttribute('aria-label', name + ': more'); const go = d => { put(list[Math.max(0, Math.min(list.length - 1, list.indexOf(get()) + d))]); paint(); }; less.onclick = () => go(-1); more.onclick = () => go(1); w.append(less, v, more); row.append(t, w); host.append(row); return () => { set(v, show(get())); less.disabled = !!busy || get() === list[0]; more.disabled = !!busy || get() === list[list.length - 1]; }; }

  // ---- 1. the team
  const team = { ...TEAM }, goal = { onTime: .98, volume: 1 }, times = { ...TIMES }, upTo = n => Array.from({ length: n }, (_, i) => i + 1); let T = null;
  const steps = [stepper($('#bset'), 'Loaders', upTo(MOST.load), String, () => team.load, v => { team.load = v; }, '10 today, one at each dock'), stepper($('#bset'), 'Pickers', upTo(MOST.pick), String, () => team.pick, v => { team.pick = v; }, '1 today'), stepper($('#bset'), 'Checkers', upTo(MOST.check), String, () => team.check, v => { team.check = v; }, '2 today'),
    stepper($('#bgoal'), 'Loaded on time, at least', [.9, .95, .96, .97, .98, .985, .99], v => +(v * 100).toFixed(1) + '%', () => goal.onTime, v => { goal.onTime = v; }), stepper($('#bgoal'), 'Inbound volume', [.8, .9, 1, 1.1, 1.2, 1.3], p0, () => goal.volume, v => { goal.volume = v; }),
    stepper($('#btimes'), 'Load one parcel', [6, 8, 10, 12, 15, 20, 25, 30], v => v + ' s', () => times.load, v => { times.load = v; }), stepper($('#btimes'), 'Put one picked parcel on the belt', [10, 15, 20, 25, 30, 40, 60], v => v + ' s', () => times.pick, v => { times.pick = v; }), stepper($('#btimes'), 'Fix one label', [60, 120, 180, 240, 300], v => v / 60 + ' min', () => times.check, v => { times.check = v; })];
  const ask = () => ({ ...goal, times: { ...times }, prices: { ...money.prices } });
  const run = only => work(only ? 'mine' : 'find', $('#btsay'), tell => findTeam(ask(), exec, tell, { ...team }, only), r => { T = { ...r, cur: money.cur }; showTeam(); paint(); }), pay = p => ['wload', 'wpick', 'wcheck', 'wmore', 'late', 'full'].map(k => p[k]);
  const WHY = { onTime: m => `${pct(m.low)} on time in the weaker shift`, missed: m => `${many(m.missed, 'picked parcel')} an hour left behind`, load: m => `loaders busy ${p0(m.busy.load)} of the time`, pick: m => `pickers busy ${p0(m.busy.pick)} of the time`, check: m => `checkers busy ${p0(m.busy.check)} of the time` };
  function showTeam() {
    if (!T) return; const { goal: g, today: a, best: b, mine: c } = T, p = g.prices, // the prices it was searched with: others may have another answer
       cost = m => teamCost(m, p), fail = m => short(m, g), gap = (x, y) => { const d = cost(x) - cost(y); return Math.abs(d) < cost(x) * .01 ? 'about the same cost as today' : `${money.show(Math.abs(d))} an hour ${d > 0 ? 'cheaper' : 'dearer'} than today`; }, list = m => fail(m).map(k => WHY[k](m)).join(', ');
    const main = b ?? c, same = teamKey(main.team) === teamKey(a.team);
    set($('#btsay'), b && !T.met ? `No team reaches this goal. Even more people do not help enough: the belts and trucks are the limit. The closest is ${teamName(b.team)}: ${list(b)}.` : fail(main).length ? `${same ? "Today's team" : teamName(main.team)} falls short: ${list(main)}.` : same ? `Today's team is ${b ? 'already the cheapest one that reaches the goal' : 'enough for this goal'}.` : `${teamName(main.team)} ${b ? 'is the cheapest team that still loads on time' : 'reach the goal'}: ${pct(main.onTime)} on time, ${gap(a, main)}.`);
    const cols = [['Today', a], ...(c && teamKey(c.team) !== teamKey(a.team) && (!b || teamKey(c.team) !== teamKey(b.team)) ? [['Your team', c]] : []), ...(b && !same ? [[T.met ? 'Cheapest' : 'Closest', b]] : [])], row = (name, f, bad) => [name, ...cols.map(([, m]) => [f(m), bad && fail(m).includes(bad) ? 'worse' : ''])];
    table($('#bttab'), ['Average of two full shifts', ...cols.map(q => q[0])], [row('Loaders, pickers, checkers', m => `${m.team.load}, ${m.team.pick}, ${m.team.check}`), row('Loaded on time', m => pct(m.onTime), 'onTime'), row('Late parcels an hour', m => n0(m.late)), row('Loaders busy', m => p0(m.busy.load), 'load'), row('Pickers busy', m => p0(m.busy.pick), 'pick'), row('Checkers busy', m => p0(m.busy.check), 'check'), row('Wages an hour, everyone', m => money.show(wages(p, m.team))), row('Wages and late parcels, a shift', m => money.show(cost(m) * 8))]); $('#btres').hidden = false;
  }

  // ---- 2. storage
  let count = 20, S = [], R = null, all = false; const pickCount = stepper($('#bswaps'), 'Pairs of pallets to swap', [10, 20, 40, 80], String, () => count, v => { count = v; all = false; plan(); }, 'The biggest savings come first');
  function plan() { S = swaps(sim.slots, count); R = null; showStore(); }
  const place = (i, w) => { const s = sim.slots[i], b = el('button', 'link'); b.append(el('b', '', A.goodsName(s)), el('span', '', `${s.id}, ${w}`)); b.onclick = () => { close(); A.select({ slot: i }, true); }; return b; };
  function showStore() {
    if (!S.length) return; const m = S.reduce((a, q) => a + q.metres, 0), sold = S.reduce((a, q) => a + q.share, 0); $('#bsmore').hidden = all || S.length <= 6; set($('#bsmore'), `Show all ${S.length}`);
    $('#blist').replaceChildren(...S.slice(0, all ? 99 : 6).map(q => { const li = el('li'), t = sim.slots[q.from], u = sim.slots[q.to]; li.append(place(q.from, `fast seller in far aisle ${sim.aisleName(t.aisle)}`), el('i', '', '⇄'), place(q.to, `slow seller in near aisle ${sim.aisleName(u.aisle)}`)); return li; }));
    $('#bstab').hidden = !R; if (!R) return set($('#bssay'), `${p0(sold)} of all picks come from ${S.length} fast sellers in far aisles. Swapping them should save about ${n1(m)} m of driving for every pallet picked. Test it to be sure.`);
    const [a, b] = R, p = money.prices, less = (a.minutes - b.minutes), day = less * a.picks * 24 / 60, gain = day * p.robot, cost = 2 * S.length / Math.max(1, a.stored / 5) * p.forklift, back = cost / gain;
    set($('#bssay'), less <= a.minutes * .005 ? 'In the test these swaps made no clear difference to driving time.' : `Robots drive ${n1(less / a.minutes * 100)}% less for each pallet. That frees ${n1(day)} robot hours a day, worth ${money.show(gain)}. Moving ${S.length * 2} pallets costs about ${money.show(cost)} of forklift time, so it pays back in ${back < 1.5 ? 'about a day' : `about ${n0(back)} days`}.`);
    const better = (x, y, up) => Math.abs(y - x) < Math.abs(x) * .01 ? '' : (y > x) === !!up ? 'better' : 'worse'; table($('#bstab'), ['Average of two tests', 'Now', 'After'], [['Driving for each pallet', n0(a.metres) + ' m', [n0(b.metres) + ' m', better(a.metres, b.metres)]], ['Driving time for each pallet', n1(a.minutes) + ' min', [n1(b.minutes) + ' min', better(a.minutes, b.minutes)]], ['Pallets picked an hour', n1(a.picks), [n1(b.picks), better(a.picks, b.picks, true)]], ['Robot energy an hour', n1(a.kwh) + ' kWh', [n1(b.kwh) + ' kWh', better(a.kwh, b.kwh)]]]);
  }

  // ---- 3. upkeep
  let H = null;
  function showUp(force) {
    const M = machines(sim), L = M.map(m => ({ m, r: risk(m, m.day * WEEK), left: (m.life - m.run) / m.day })).sort((a, b) => b.r - a.r).slice(0, 8), k = L.map(q => q.m.id + Math.round(q.r * 100) + q.m.booked).join() + past.isLive + M.map(m => m.booked).join(); if (k !== upSig || force) {
      upSig = k; $('#brisk').replaceChildren(...L.map(({ m, r, left }) => { const li = el('li'), t = el(m.veh !== undefined ? 'button' : 'div', 'link'), bar = el('span', 'lane'), f = el('i', r >= .25 ? 'hot' : ''), b = el('button', 'sm', m.booked ? 'Booked' : 'Book service'); f.style.width = r * 100 + '%'; bar.append(f); t.append(el('b', '', m.name === m.kind ? `${m.id} ${m.kind.toLowerCase()}` : m.name), el('span', '', left <= 0 ? 'Service overdue' : left < 1 ? `Service due today, ${n0(m.run)} of ${n0(m.life)} hours` : `Service due in ${many(Math.max(1, left), 'day')}, ${n0(m.run)} of ${n0(m.life)} hours`)); if (m.veh !== undefined) t.onclick = () => { close(); A.select({ veh: m.veh }, true); }; b.disabled = m.booked; b.setAttribute('aria-label', `Book service for ${m.id}`); b.onclick = () => { sim.service(m.id); showUp(true); }; li.append(t, el('em', r >= .25 ? 'bad' : '', p0(r)), b, bar); return li; }));
      const sum = M.reduce((a, m) => a + (m.booked ? 0 : risk(m, m.day * WEEK)), 0); set($('#busum'), `About ${many(sum, 'breakdown')} to expect in the next ${WEEK} days without service. ${L[0].m.name === L[0].m.kind ? L[0].m.id : L[0].m.name} is the most likely, at ${p0(L[0].r)}.`);
    }
  }
  function compareUp() {
    if (!H) return; const { wait: a, plan: b, usual: c } = upkeep(machines(sim), money.prices, H, DAYS), save = a.total - b.total, at = p0(b.at), good = (x, y) => Math.abs(x - y) < Math.max(.5, x * .01) ? '' : y < x ? 'better' : 'worse';
    set($('#busay'), `Servicing at ${at} of the running hours is cheapest. Over ${DAYS} days it ${save >= 0 ? 'saves' : 'costs'} ${money.show(Math.abs(save))} ${save >= 0 ? 'compared with' : 'more than'} waiting for failures, with ${n0(b.fails)} breakdowns instead of ${n0(a.fails)}.`);
    const row = (name, f) => [name, f(a), [f(c), ''], f(b)], num = (name, k, f) => [name, f(a[k]), [f(c[k]), good(a[k], c[k])], [f(b[k]), good(a[k], b[k])]]; table($('#butab'), [`Over ${DAYS} days`, 'Wait', 'When due', 'Best'], [row('Service at', q => q.at === Infinity ? 'Never' : p0(q.at) + ' of hours'), num('Breakdowns', 'fails', n0), ['Planned services', n0(a.services), n0(c.services), n0(b.services)], num('Parcels late or turned away', 'late', n0), num('Machine hours out of use', 'hours', n0), num('Service and repairs', 'repair', money.show), num('Cost of standing still', 'stop', money.show), num('Total cost', 'total', money.show)]); $('#butab').hidden = false;
  }

  // ---- 4. carbon
  function showAir() {
    const p = money.prices, c = carbon(sim, p), kg = v => v < 1 ? `${n0(v * 1000)} g` : v < 100 ? `${n1(v)} kg` : v < 10000 ? `${n0(v)} kg` : `${n1(v / 1000)} t`, top = Math.max(1e-9, ...c.parts.map(q => q[1]));
    set($('#a-each'), kg(c.each / 1000)); set($('#a-all'), kg(c.total)); set($('#a-shift'), kg(c.shift)); if ($('#bparts').children.length !== c.parts.length) $('#bparts').replaceChildren(...c.parts.map(([n]) => { const li = el('li'), l = el('span', 'lane'); l.append(el('i')); li.append(el('span', '', n), l, el('b')); return li; }));
    c.parts.forEach(([, v], i) => { const li = $('#bparts').children[i]; li.querySelector('i').style.width = v / top * 100 + '%'; set(li.querySelector('b'), kg(v / c.hours)); });
    set($('#basay'), c.total < 1e-9 ? 'With all power from your own panels, running the floor adds no carbon.' : `${c.parts.reduce((a, q) => q[1] > a[1] ? q : a)[0]} cause ${p0(top / c.total)} of it. At this pace, running day and night, it is about ${n0(c.year)} tonnes a year.`);
  }

  // ---- 5. the layout
  const editor = makeEditor(A, { work, exec, table, stepper, busy: () => busy, paint: () => paint() });

  function paint() {
    editor.paint(); steps.forEach(f => f()); pickCount(); document.querySelectorAll('#bmode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.o === mode)); for (const k of ['team', 'store', 'up', 'air', 'lay']) $('#b' + k).hidden = mode !== k; $('#bbar').hidden = !busy;
    const L = [['#btry', 'mine', 'Test this team', 'Testing'], ['#bfind', 'find', 'Find the cheapest team', 'Trying teams'], ['#btest', 'store', 'Test these swaps', 'Testing'], ['#bcomp', 'up', 'Compare with waiting', 'Simulating']]; for (const [q, k, name, doing] of L) { const b = $(q); b.disabled = !!busy; set(b, busy === k ? doing : name); }
    if (T && T.cur !== money.cur) { T = null; $('#btres').hidden = true; set($('#btsay'), ''); } for (const q of ['#btres', '#btsay']) $(q).classList.toggle('stale', !!T && JSON.stringify([T.goal.onTime, T.goal.volume, T.goal.times, pay(T.goal.prices)]) !== JSON.stringify([goal.onTime, goal.volume, times, pay(money.prices)]));
  }
  function choose(m) { if (m !== mode && busy) stop(); mode = m; if (m === 'store' && !S.length) plan(); if (m === 'up') showUp(true); if (m === 'air') showAir(); if (m === 'lay') editor.draw(); paint(); }
  function open(m = mode) { A.sheet(false); if (box.hidden) { box.hidden = false; document.body.classList.add('plans'); hud.pop(box); } choose(m); box.scrollTop = 0; }
  function close() { if (box.hidden) return; stop(); box.hidden = true; document.body.classList.remove('plans'); }
  document.querySelectorAll('#bmode button').forEach(b => { b.onclick = () => { choose(b.dataset.o); box.scrollTop = 0; }; }); $('#bclose').onclick = close; $('#btry').onclick = () => run(true); $('#bfind').onclick = () => run(false);
  $('#btest').onclick = () => { const L = S; work('store', $('#bssay'), tell => testSwaps(sim.slots, L, exec, tell), r => { R = r; showStore(); }); }; $('#bsnew').onclick = () => { stop(); all = false; plan(); }; $('#bsmore').onclick = () => { all = true; showStore(); };
  $('#bcomp').onclick = () => work('up', $('#busay'), async tell => H ?? halts(exec, tell), r => { H = r; compareUp(); }); $('#bless').onclick = () => { close(); whatif.best({ aim: 'energy' }, true); };
  money.onChange(() => { paint(); if (R) showStore(); compareUp(); showAir(); editor.show(); }); paint();
  return { open, close, run, choose, editor, layout: () => editor.layout, test: () => $('#btest').click(), compare: () => $('#bcomp').click(), get team() { return T; }, get swaps() { return S; }, get stored() { return R; }, get busy() { return busy; }, update() { if (box.hidden || beat++ % 4) return; if (mode === 'air') showAir(); if (mode === 'up') showUp(); } };
}
