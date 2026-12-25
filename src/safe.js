// The safety view: where vehicles came too close to people, as a heat map with the worst spots and every near miss to watch again.
import { SERIOUS, spots, stopping } from './safety.js';
import { DISPLAY } from './sim.js';
import { FEED } from './feed.js';
import { RAMP } from './ops.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, set = (e, v) => { if (e.textContent !== v) e.textContent = v; }, many = (n, w) => `${n} ${w}${n === 1 ? '' : w.endsWith('s') ? 'es' : 's'}`;

export function makeSafety(A) {
  const { sim, past, hud, ops } = A, box = $('#safe'); let live = sim.near, full = null, pair = null, mode = 'live', jobs = [], failed = false, sig = '', all = false;
  const list = () => mode === 'full' ? full?.near ?? [] : mode === 'pair' ? pair?.[0].near ?? [] : live, hide = () => { if (box.hidden) return; box.hidden = true; document.body.classList.remove('safety'); A.resize(); };
  const stop = () => { jobs.forEach(w => w.terminate()); jobs = []; };
  // Whole shifts, away from the page: one after another in each worker. list: for each worker, the shifts it runs.
  function simulate(list, then) {
    stop(); failed = false; const mine = jobs = list.map(() => { const w = new Worker('plan.js', { type: 'module' }); if (FEED) w.postMessage({ feed: FEED }); return w; }), done = list.map(() => []), part = list.map(() => 0); $('#sbar i').style.width = '0';
    mine.forEach((w, i) => {
      const next = () => w.postMessage({ safety: list[i][done[i].length] }), bar = x => { part[i] = (done[i].length + x) / list[i].length; $('#sbar i').style.width = part.reduce((a, b) => a + b, 0) / part.length * 100 + '%'; };
      w.onerror = e => { console.error(e.message); if (jobs !== mine) return; failed = true; stop(); sig = ''; draw(); };
      w.onmessage = e => { if (jobs !== mine) return; if (e.data.part !== undefined) return bar(e.data.part); done[i].push(e.data.result); bar(0); if (done[i].length < list[i].length) return next(); if (done.every((d, k) => d.length === list[k].length)) { stop(); then(done); sig = ''; draw(); } }; next();
    });
  }
  function run() { if (full?.careful === sim.careful) return; full = null; const careful = sim.careful; simulate([[{ careful }]], ([[r]]) => { full = { ...r, careful }; }); }
  // The same two shifts, first as they are and then with vehicles slowing down near people.
  function compare() {
    if (pair) return; simulate([false, true].map(careful => [7, 23].map(seed => ({ seed, careful }))), R => {
      pair = R.map(L => { const near = L.flatMap(r => r.near), all = [...near, ...L.flatMap(r => r.gentle)], n = L.length, mean = f => all.reduce((a, q) => a + f(q), 0) / Math.max(1, all.length), sum = k => L.reduce((a, r) => a + r[k], 0); return { near, some: all.length > 0, time: sum('time') / n, nears: near.length / n, serious: near.filter(q => q.gap < SERIOUS).length / n, passes: all.length / n, gap: mean(q => q.gap), speed: mean(q => q.v * 3.6), brake: mean(q => stopping(q.v)), cannot: all.filter(q => stopping(q.v) > q.gap).length / n, loaded: sum('loaded') / n, onTime: 1 - sum('late') / Math.max(1, sum('loaded')), pallets: sum('pallets') / n, kwh: sum('kwh') / n }; });
    });
  }
  const n0 = v => Math.round(v).toLocaleString('en'), n1 = v => v.toFixed(1), half = v => Number.isInteger(v) ? String(v) : n1(v), ROWS = [ // name, value, format, is more better, smallest share that counts
    ['Near misses', 'nears', half, -1, 0], ['Serious', 'serious', half, -1, 0], ['Could not have stopped in time', 'cannot', half, -1, 0], ['Speed when passing', 'speed', v => n1(v) + ' km/h', -1, .05], ['Distance to stop', 'brake', v => n1(v) + ' m', -1, .05], ['Passes within 1.2 m', 'passes', half, -1, .2], ['Typical gap', 'gap', v => n1(v) + ' m', 1, .1],
    ['Parcels loaded', 'loaded', n0, 1, .02], ['Loaded on time', 'onTime', v => n1(v * 100) + '%', 1, .005], ['Pallets moved', 'pallets', n0, 1, .02], ['Energy', 'kwh', v => n0(v) + ' kWh', -1, .02]], PASS = new Set(['speed', 'brake', 'gap']);
  function verdict([a, b]) {
    if (!a.some) return 'No vehicle came within 1.2 m of a walking person in these shifts, so there is nothing to compare.'; const cut = a.nears - b.nears, d = (b.pallets - a.pallets) / Math.max(1, a.pallets), p = (b.loaded - a.loaded) / Math.max(1, a.loaded), work = [Math.abs(p) >= .02 && `${n0(Math.abs(p) * 100)}% ${p > 0 ? 'more' : 'fewer'} parcels loaded`, Math.abs(d) >= .02 && `${n0(Math.abs(d) * 100)}% ${d > 0 ? 'more' : 'fewer'} pallets moved`].filter(Boolean);
    return `${cut > 0 ? `Near misses go from ${half(a.nears)} to ${half(b.nears)} a shift` : 'Near misses do not go down'}, with ${work.length ? work.join(' and ') : 'about the same amount of work done'}.${b.some && b.passes >= a.passes * .5 ? ` Vehicles still pass about as close, but at ${n0(b.speed)} km/h instead of ${n0(a.speed)}, so they can stop in time.` : ''}`;
  }
  function table() { $('#scmp tbody').replaceChildren(...ROWS.map(([name, k, f, good, least]) => { const [a, b] = pair.map(q => q[k]), no = i => PASS.has(k) && !pair[i].some, d = b - a, same = no(0) || no(1) || f(a) === f(b) || Math.abs(d) < Math.abs(a) * least, tr = el('tr'), c = el('td', same ? '' : (d > 0 ? 1 : -1) === good ? 'better' : 'worse', no(1) ? 'None' : f(b)); if (!same) c.title = (d > 0 ? 1 : -1) === good ? 'Better' : 'Worse'; tr.append(el('th', '', name), el('td', '', no(0) ? 'None' : f(a)), c); return tr; })); }
  function choose(m) { mode = m; all = false; sig = ''; stop(); if (m === 'full') run(); if (m === 'pair') compare(); draw(); }
  function open() {
    A.sheet(false); if (box.hidden) { mode = past.isLive && !sim.near.length ? 'full' : 'live'; box.hidden = false; document.body.classList.add('safety'); ops.heat('near'); A.above(); A.resize(); hud.pop(box); box.scrollTop = 0; } choose(mode);
  }
  function close() { if (box.hidden) return; hide(); stop(); if (ops.kind === 'near') ops.heat(''); }
  const names = q => `${sim.fleet[q.veh]?.id ?? 'A vehicle'} and ${sim.people[q.who].id}`;
  function watch(q) { // from a few seconds before the closest moment
    if (q.t > past.end) return; past.seek(Math.max(0, q.t - 4)); past.play(true); past.setSpeed(1); if (!hud.wide() && !document.body.classList.contains('tl')) $('#rw').click(); A.select({ who: q.who }, true); hud.toast(`${A.clock(q.t)}: ${names(q)}, ${q.gap.toFixed(1)} m apart. Choose Live on the time bar to go back.`);
  }
  function draw() {
    if (past.isLive) live = sim.near; if (box.hidden) return; if (ops.kind !== 'near') return close(); $('#sback').hidden = past.isLive; const L = list(), busy = !!jobs.length, k = [mode, sim.careful, past.isLive, L.length, busy, failed, all, A.clock(past.end)].join(); if (k === sig) return; sig = k; A.paint();
    if (mode === 'full' && !busy && !failed && full?.careful !== sim.careful) { sig = ''; run(); return draw(); } $('#slow').setAttribute('aria-checked', sim.careful); $('#scmp').hidden = $('#smapnote').hidden = mode !== 'pair' || busy || !pair; if (!$('#scmp').hidden) table();
    document.querySelectorAll('#smode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.o === mode)); $('#sbar').hidden = !busy; const hours = mode === 'full' ? (full?.time ?? 0) * DISPLAY / 3600 : 0, S = spots(L), bad = L.filter(q => q.gap < SERIOUS).length, lift = L.filter(q => q.veh >= 0 && sim.fleet[q.veh]?.kind === 'Forklift').length;
    set($('#ssay'), busy ? mode === 'pair' ? 'Simulating two full shifts, as they are and with vehicles slowing down near people.' : 'Simulating a full shift to find the risky spots.' : failed && mode !== 'live' ? 'The shift could not be simulated. Try again.' : mode === 'pair' ? verdict(pair) : !L.length ? mode === 'full' ? sim.careful ? 'No near misses in this shift, with vehicles slowing down near people.' : 'No near misses in this shift.' : `No near misses since ${A.clock(0)}. They mostly happen when a worker walks out to an incident.` : `${mode === 'full' ? `In ${Math.round(hours)} simulated hours` : `Since ${A.clock(0)}`}, ${S[0].n > 1 ? `most near misses at one spot: ${S[0].name}` : 'no spot had more than one near miss'}. ${lift} of ${L.length} with a forklift.`);
    const two = mode === 'pair'; $('#snum').hidden = $('#snear').hidden = two || !L.length; $('#smap').hidden = $('#swhere').hidden = !L.length || (two && busy); if (!L.length) return; set($('#s-all'), String(L.length)); set($('#s-bad'), String(bad)); set($('#s-min'), Math.min(...L.map(q => q.gap)).toFixed(1) + ' m');
    $('#spots').replaceChildren(...S.slice(0, 4).map(q => { const li = el('li'), b = el('button'); b.append(el('b', '', q.name), el('span', '', many(q.n, 'near miss') + (q.serious ? `, ${q.serious} serious` : ''))); b.onclick = () => A.goAt(q.x, q.z); li.append(b); return li; }));
    const N = [...L].reverse(); $('#nearlist').replaceChildren(...N.slice(0, all ? 99 : 5).map(q => { const li = el('li'), b = el('button'), t = el('span', 'txt'); t.append(el('b', '', names(q)), el('span', '', `${q.gap.toFixed(1)} m apart at ${(q.v * 3.6).toFixed(0)} km/h`)); b.append(el('time', '', A.clock(q.t)), t, el('em', q.gap < SERIOUS ? 'bad' : '', q.gap < SERIOUS ? 'Serious' : '')); b.setAttribute('aria-label', `${mode === 'full' ? 'Go to' : 'Watch'} ${A.clock(q.t)}, ${names(q)}, ${q.gap.toFixed(1)} metres${q.gap < SERIOUS ? ', serious' : ''}`); b.onclick = () => mode === 'full' ? A.goAt(q.x, q.z) : watch(q); li.append(b); return li; })); $('#smore').hidden = all || N.length <= 5; set($('#smore'), `Show all ${N.length}`); set($('#shint'), mode === 'full' ? 'Choose one to see where it was.' : 'Choose one to watch it again.');
  }
  $('#sramp').style.background = `linear-gradient(90deg,${RAMP.join()})`; $('#sclose').onclick = close; $('#slow').onclick = () => { sim.setCare(!sim.careful); draw(); }; $('#sback').onclick = () => { past.goLive(); draw(); }; $('#smore').onclick = () => { all = true; draw(); }; document.querySelectorAll('#smode button').forEach(b => { b.onclick = () => choose(b.dataset.o); });
  return { open, close, compare: () => { open(); choose('pair'); }, get pair() { return pair; }, update: draw, list, watch, get full() { return full; } };
}
