// What-if comparison: the same shift under two plans, side by side.
import { makeFinder } from './best.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
export const TODAY = { robots: 11, forklifts: 5, volume: 1, belt: 1, dwell: 1, stop: 0 };
const pct = v => Math.round(v * 100) + '%', FIELDS = [
  ['robots', 'Robots', [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19], String], ['forklifts', 'Forklifts', [3, 4, 5, 6, 7], String], ['volume', 'Inbound volume', [.8, .9, 1, 1.1, 1.2, 1.3, 1.4, 1.5], pct],
  ['belt', 'Belt speed', [.75, 1, 1.25, 1.5], pct], ['dwell', 'Truck leaves after', [.7, .85, 1, 1.25, 1.5], v => Math.round(28 * v) + ' min'], ['stop', 'Belt stop', [0, 5, 10, 20, 30], v => v ? v + ' min' : 'None'] ];
const n0 = v => Math.round(v).toLocaleString('en'), n1 = v => v.toFixed(1), ROWS = [ // key, name, format, is more better, smallest change that counts
  ['perHour', 'Parcels loaded per hour', n0, 1, 8], ['onTime', 'Loaded on time', v => n1(v * 100) + '%', 1, .005], ['late', 'Late parcels per hour', n0, -1, 2], ['minutes', 'Minutes from door to truck', n1, -1, .3], ['full', 'Inbound parcels turned away per hour', n0, -1, 3],
  ['picks', 'Pallets picked per hour', n0, 1, 2], ['stored', 'Pallets put away per hour', n0, 1, 2], ['kwh', 'Energy used per hour', v => n1(v) + ' kWh', -1, 1], ['waiting', 'Vehicle time spent queuing', v => n1(v * 100) + '%', -1, .02], ['most', 'Most parcels on the belts', n0, 0, 8] ];
export function makeWhatIf(A) {
  const { hud } = A, box = $('#whatif'), P = { A: { ...TODAY }, B: { ...TODAY, robots: 18 } }, cells = {}; let workers = [], R = null, token = 0;
  for (const [k, name, list, show] of FIELDS) { const row = el('div', 'wrow'); row.append(el('span', '', name)); for (const s of ['A', 'B']) { const w = el('div', 'step'), less = el('button', '', '−'), v = el('b'), more = el('button', '', '+'); less.setAttribute('aria-label', `${name}, plan ${s}: less`); more.setAttribute('aria-label', `${name}, plan ${s}: more`); const go = d => { P[s][k] = list[Math.max(0, Math.min(list.length - 1, list.indexOf(P[s][k]) + d))]; paint(); stale(); }; less.onclick = () => go(-1); more.onclick = () => go(1); w.append(less, v, more); row.append(w); cells[s + k] = { v, less, more, list, show, w }; } $('#wset').append(row); }
  const paint = () => { for (const s of ['A', 'B']) for (const [k] of FIELDS) { const c = cells[s + k], v = P[s][k]; c.v.textContent = c.show(v); c.less.disabled = v === c.list[0]; c.more.disabled = v === c.list[c.list.length - 1]; c.w.classList.toggle('diff', P.A[k] !== P.B[k]); } };
  const stale = () => { if (R) $('#wres').classList.add('stale'); $('#wrun').textContent = R ? 'Run again' : 'Run both plans'; };
  const stop = () => { workers.forEach(w => w.terminate()); workers = []; };
  const one = (plan, seeds, tell) => new Promise((ok, no) => { const w = new Worker('plan.js', { type: 'module' }); workers.push(w); w.onmessage = e => { if (e.data.result) { ok(e.data.result); w.terminate(); } else tell(e.data.part); }; w.onerror = no; w.postMessage({ plan, seeds }); });
  const mean = L => { const o = {}; for (const [k] of ROWS) o[k] = L.reduce((a, r) => a + r[k], 0) / L.length; o.bins = L[0].bins.map((_, i) => L.reduce((a, r) => a + r.bins[i], 0) / L.length * 6); return o; };
  async function run() {
    finder.stop(); stop(); const my = ++token, seeds = [7, 23], part = [0, 0]; $('#wrun').disabled = true; $('#wbar').hidden = false; const tell = i => x => { part[i] = x; $('#wbar i').style.width = (part[0] + part[1]) * 50 + '%'; $('#wrun').textContent = `Running ${Math.round((part[0] + part[1]) * 50)}%`; }; tell(0)(0);
    try { const r = await Promise.all([one(P.A, seeds, tell(0)), one(P.B, seeds, tell(1))]); if (my !== token) return; R = r.map(mean); results(); } catch (e) { console.error(e); $('#wsay').textContent = 'The comparison could not run. Try again.'; $('#wres').hidden = false; }
    $('#wrun').disabled = false; $('#wbar').hidden = true; $('#wrun').textContent = 'Run again';
  }
  function verdict([a, b]) {
    const L = [], d = k => b[k] - a[k], big = k => Math.abs(d(k)) >= ROWS.find(r => r[0] === k)[4];
    if (big('perHour')) L.push(`loads ${n0(Math.abs(d('perHour')))} ${d('perHour') > 0 ? 'more' : 'fewer'} parcels an hour`); if (big('late')) L.push(`has ${n0(Math.abs(d('late')))} ${d('late') > 0 ? 'more' : 'fewer'} late parcels an hour`); if (big('picks')) L.push(`picks ${n0(Math.abs(d('picks')))} ${d('picks') > 0 ? 'more' : 'fewer'} pallets an hour`); if (big('stored') && L.length < 3) L.push(`puts away ${n0(Math.abs(d('stored')))} ${d('stored') > 0 ? 'more' : 'fewer'} pallets an hour`);
    let s = L.length ? `Plan B ${L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0]}.` : 'The two plans perform about the same.'; if (big('kwh')) s += ` It uses ${n1(Math.abs(d('kwh')))} kWh ${d('kwh') > 0 ? 'more' : 'less'} energy an hour.`; if (big('waiting')) s += ` Its vehicles spend ${d('waiting') > 0 ? 'more' : 'less'} time queuing, ${n0(b.waiting * 100)}% against ${n0(a.waiting * 100)}%.`; if (big('full') && d('full') > 0) s += ` It also turns away ${n0(d('full'))} more inbound parcels an hour, because the belts are full.`; return s;
  }
  function results() {
    const [a, b] = R; $('#wres').hidden = false; $('#wres').classList.remove('stale'); $('#wsay').textContent = verdict(R);
    $('#wtab tbody').replaceChildren(...ROWS.map(([k, name, f, good, min]) => { const tr = el('tr'), d = b[k] - a[k], same = Math.abs(d) < min, up = d > 0; const c = el('td', same || !good ? 'same' : (up ? 1 : -1) === good ? 'better' : 'worse', same ? 'Same' : `${up ? '▲' : '▼'} ${f(Math.abs(d)).replace('%', ' pts')}`); if (!same && good) c.title = (up ? 1 : -1) === good ? 'Better' : 'Worse'; tr.append(el('th', '', name), el('td', '', f(a[k])), el('td', '', f(b[k])), c); return tr; }));
    const top = Math.max(...a.bins, ...b.bins) * 1.1, path = L => 'M' + L.map((v, i) => `${(i / (L.length - 1) * 600).toFixed(1)},${(150 - v / top * 145).toFixed(1)}`).join('L'); $('#wa').setAttribute('d', path(a.bins)); $('#wb').setAttribute('d', path(b.bins)); $('#wtop').textContent = n0(top); wtip(-1);
    if (!hud.still) { hud.gsap.fromTo('#wchart svg', { clipPath: 'inset(-5px 100% -5px 0)' }, { clipPath: 'inset(-5px 0% -5px 0)', duration: 1.1, ease: 'power2.inOut', clearProps: 'clipPath', overwrite: true }); hud.gsap.fromTo('#wtab tbody tr', { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: .4, stagger: .04, clearProps: 'opacity,transform', overwrite: true }); }
    if (!hud.wide()) $('#wsay').scrollIntoView({ block: 'start', behavior: hud.still ? 'auto' : 'smooth' });
  }
  const wtip = i => { $('#wcross').style.opacity = i < 0 ? 0 : 1; if (i < 0 || !R) { $('#wtip').textContent = 'Parcels loaded per hour, every 10 minutes'; return; } $('#wcross').style.left = i / (R[0].bins.length - 1) * 100 + '%'; $('#wtip').textContent = `${A.clock(i * 100)} to ${A.clock((i + 1) * 100)}: A ${n0(R[0].bins[i])}, B ${n0(R[1].bins[i])}`; };
  $('#wchart').onpointermove = $('#wchart').onpointerdown = e => { if (!R) return; const r = $('#wchart').getBoundingClientRect(); wtip(Math.max(0, Math.min(R[0].bins.length - 1, Math.round((e.clientX - r.left) / r.width * (R[0].bins.length - 1))))); }; $('#wchart').onpointerleave = () => wtip(-1);
  function open(b, go = false, a) { setMode('compare'); if (b) { Object.assign(P.A, TODAY, a); Object.assign(P.B, TODAY, b); stale(); } paint(); reveal(); if (go) run(); }
  function reveal() { if (box.hidden) { box.hidden = false; document.body.classList.add('plans'); hud.pop(box); } }
  const setMode = m => { const f = m === 'find'; document.querySelectorAll('#wmode button').forEach(q => q.setAttribute('aria-pressed', q.dataset.o === m)); $('#wcompare').hidden = f; $('#wfind').hidden = !f; $('#wres').hidden = f || !R; finder.show(f); };
  document.querySelectorAll('#wmode button').forEach(b => { b.onclick = () => setMode(b.dataset.o); });
  // The finder has already simulated both plans on the same two shifts, so the comparison is there at once.
  const finder = makeFinder({ hud, volumes: FIELDS[2][2], compare(a, b, volume) { stop(); token++; $('#wrun').disabled = false; $('#wbar').hidden = true; for (const [s, m] of [['A', a], ['B', b]]) Object.assign(P[s], TODAY, { robots: m.robots, forklifts: m.forklifts, belt: m.belt, volume }); R = [a, b]; setMode('compare'); paint(); $('#wrun').textContent = 'Run again'; box.scrollTop = 0; results(); } });
  function best(goal, go = false) { if (goal) finder.set({ ...finder.USUAL, ...goal }); setMode('find'); reveal(); if (go) finder.run(); }
  function close() { if (box.hidden) return; finder.stop(); stop(); token++; $('#wrun').disabled = false; $('#wbar').hidden = true; stale(); box.hidden = true; document.body.classList.remove('plans'); }
  $('#wrun').onclick = run; $('#wclose').onclick = close; paint(); return { open, best, close, FIELDS, finder, get on() { return !box.hidden; }, get result() { return R; } };
}
