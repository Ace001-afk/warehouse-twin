// The safety view: where vehicles came too close to people, as a heat map with the worst spots and every near miss to watch again.
import { SERIOUS, spots } from './safety.js';
import { DISPLAY } from './sim.js';
import { FEED } from './feed.js';
import { RAMP } from './ops.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, set = (e, v) => { if (e.textContent !== v) e.textContent = v; }, many = (n, w) => `${n} ${w}${n === 1 ? '' : w.endsWith('s') ? 'es' : 's'}`;

export function makeSafety(A) {
  const { sim, past, hud, ops } = A, box = $('#safe'); let live = sim.near, full = null, mode = 'live', worker = null, failed = false, sig = '', all = false;
  const list = () => mode === 'full' ? full?.near ?? [] : live, hide = () => { if (box.hidden) return; box.hidden = true; document.body.classList.remove('safety'); A.resize(); };
  function run() { // a whole shift, away from the page
    if (worker || full) return; failed = false; worker = new Worker('plan.js', { type: 'module' }); if (FEED) worker.postMessage({ feed: FEED }); $('#sbar i').style.width = '0';
    const end = () => { worker?.terminate(); worker = null; sig = ''; draw(); }; worker.onerror = e => { console.error(e.message); failed = true; end(); }; worker.onmessage = e => { if (e.data.part !== undefined) { $('#sbar i').style.width = e.data.part * 100 + '%'; return; } full = e.data.result; end(); }; worker.postMessage({ safety: true });
  }
  function choose(m) { mode = m; all = false; sig = ''; if (m === 'full') run(); draw(); }
  function open() {
    A.sheet(false); if (box.hidden) { mode = past.isLive && !sim.near.length ? 'full' : 'live'; box.hidden = false; document.body.classList.add('safety'); ops.heat('near'); A.above(); A.resize(); hud.pop(box); box.scrollTop = 0; } choose(mode);
  }
  function close() { if (box.hidden) return; hide(); if (worker) { worker.terminate(); worker = null; } if (ops.kind === 'near') ops.heat(''); }
  const names = q => `${sim.fleet[q.veh]?.id ?? 'A vehicle'} and ${sim.people[q.who].id}`;
  function watch(q) { // from a few seconds before the closest moment
    if (q.t > past.end) return; past.seek(Math.max(0, q.t - 4)); past.play(true); past.setSpeed(1); if (!hud.wide() && !document.body.classList.contains('tl')) $('#rw').click(); A.select({ who: q.who }, true); hud.toast(`${A.clock(q.t)}: ${names(q)}, ${q.gap.toFixed(1)} m apart. Choose Live on the time bar to go back.`);
  }
  function draw() {
    if (past.isLive) live = sim.near; if (box.hidden) return; if (ops.kind !== 'near') return close(); $('#sback').hidden = past.isLive; const L = list(), busy = mode === 'full' && !!worker, k = [mode, L.length, busy, failed, all, A.clock(past.end)].join(); if (k === sig) return; sig = k; A.paint();
    document.querySelectorAll('#smode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.o === mode)); $('#sbar').hidden = !busy; const hours = mode === 'full' ? (full?.time ?? 0) * DISPLAY / 3600 : 0, S = spots(L), bad = L.filter(q => q.gap < SERIOUS).length, lift = L.filter(q => q.veh >= 0 && sim.fleet[q.veh]?.kind === 'Forklift').length;
    set($('#ssay'), busy ? 'Simulating a full shift to find the risky spots.' : failed && mode === 'full' ? 'The shift could not be simulated. Try again.' : !L.length ? mode === 'full' ? 'No near misses in this shift.' : `No near misses since ${A.clock(0)}. They mostly happen when a worker walks out to an incident.` : `${mode === 'full' ? `In ${Math.round(hours)} simulated hours` : `Since ${A.clock(0)}`}, ${S[0].n > 1 ? `most near misses at one spot: ${S[0].name}` : 'no spot had more than one near miss'}. ${lift} of ${L.length} with a forklift.`);
    $('#snum').hidden = $('#smap').hidden = $('#swhere').hidden = $('#snear').hidden = !L.length; if (!L.length) return; set($('#s-all'), String(L.length)); set($('#s-bad'), String(bad)); set($('#s-min'), Math.min(...L.map(q => q.gap)).toFixed(1) + ' m');
    $('#spots').replaceChildren(...S.slice(0, 4).map(q => { const li = el('li'), b = el('button'); b.append(el('b', '', q.name), el('span', '', many(q.n, 'near miss') + (q.serious ? `, ${q.serious} serious` : ''))); b.onclick = () => A.goAt(q.x, q.z); li.append(b); return li; }));
    const N = [...L].reverse(); $('#nearlist').replaceChildren(...N.slice(0, all ? 99 : 5).map(q => { const li = el('li'), b = el('button'), t = el('span', 'txt'); t.append(el('b', '', names(q)), el('span', '', `${q.gap.toFixed(1)} m apart at ${(q.v * 3.6).toFixed(0)} km/h`)); b.append(el('time', '', A.clock(q.t)), t, el('em', q.gap < SERIOUS ? 'bad' : '', q.gap < SERIOUS ? 'Serious' : '')); b.setAttribute('aria-label', `${mode === 'full' ? 'Go to' : 'Watch'} ${A.clock(q.t)}, ${names(q)}, ${q.gap.toFixed(1)} metres${q.gap < SERIOUS ? ', serious' : ''}`); b.onclick = () => mode === 'full' ? A.goAt(q.x, q.z) : watch(q); li.append(b); return li; })); $('#smore').hidden = all || N.length <= 5; set($('#smore'), `Show all ${N.length}`); set($('#shint'), mode === 'full' ? 'Choose one to see where it was.' : 'Choose one to watch it again.');
  }
  $('#sramp').style.background = `linear-gradient(90deg,${RAMP.join()})`; $('#sclose').onclick = close; $('#sback').onclick = () => { past.goLive(); draw(); }; $('#smore').onclick = () => { all = true; draw(); }; document.querySelectorAll('#smode button').forEach(b => { b.onclick = () => choose(b.dataset.o); });
  return { open, close, update: draw, list, watch, get full() { return full; } };
}
