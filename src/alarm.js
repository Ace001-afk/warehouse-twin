// The Fire drill page and the bar that counts people out.
import { EXITS, SIZES, trial, result, mmss, done } from './drill.js';
import { RAMP } from './ops.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, set = (e, v) => { if (e.textContent !== String(v)) e.textContent = v; }, many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export function makeAlarm({ sim, past, hud, sheet, select, goAt, above, blocked, exits }) {
  let size = 1, shut = [], guide = false, job = null, sure = null, sig = '', was = null; const chips = EXITS.map((e, i) => { const b = el('button', '', e.name); b.onclick = () => { shut = shut.includes(i) ? shut.filter(k => k !== i) : [...shut, i]; if (shut.length === EXITS.length) { shut = shut.filter(k => k !== i); hud.toast('At least one exit has to stay open.'); } stop(); paint(); }; $('#dexits').append(b); return b; });
  const crowd = r => Math.max(0, ...r.places.map(p => p.top)), stop = () => { job = null; sure = null; $('#dwhat').replaceChildren(); set($('#dwsay'), ''); }, staff = () => sim.people.filter(p => !p.off).length, running = () => sim.drill && sim.drill.back === null;
  function start(o = {}) {
    if (past.follow) return hud.toast('The drill is not available with live data. Switch live data off first.'); if (sim.drill) return; if (!past.isLive) return past.blocked(); ({ size = size, shut = shut, guide = guide } = o); stop(); blocked(); sheet(false); select(null); above(true); sim.startDrill({ size, shut: [...shut], guide }); update();
  }
  const clear = () => { if (!sim.drill) return; if (!past.isLive) return past.blocked(); sim.endDrill(); update(); };
  // Every exit closed in turn, on a copy, a few milliseconds at a time.
  function compare() {
    if (sim.drill) return; stop(); const scene = sim.drillScene(), list = [{ shut, guide }, ...EXITS.map((_, i) => i).filter(i => !shut.includes(i) && shut.length < EXITS.length - 1).map(i => ({ shut: [...shut, i], guide, i })), { shut, guide: !guide, other: true }], R = [], mine = job = {}; let run = null;
    const go = () => { if (job !== mine) return; run ??= trial(...scene, { size, ...list[R.length] }); const r = run(9); if (r) { R.push(r); run = null; } if (R.length < list.length) { set($('#dwsay'), `Testing ${R.length + 1} of ${list.length} drills.`); return setTimeout(go, 8); } job = null; tell(list, R); }; go();
  }
  function tell(list, R) {
    const [base] = R, L = list.map((q, k) => ({ ...q, r: R[k], more: Math.round(R[k].time) - Math.round(base.time) })), X = L.filter(q => q.i !== undefined).sort((a, b) => b.more - a.more || b.r.waited - a.r.waited), top = X[0], other = L.find(q => q.other), diff = m => m ? `${m > 0 ? '+' : '−'}${Math.abs(m)} s` : 'Same', line = (t, q) => { const li = el('li'), b = el('b', q.more > 0 ? 'worse' : '', q === L[0] ? '' : diff(q.more)); li.append(el('span', '', t), el('span', '', mmss(q.r.time)), b); return li; };
    set($('#dwsay'), top ? top.more > 2 ? `The ${EXITS[top.i].name.toLowerCase()} matters most. If it is blocked, getting out takes ${top.more} seconds longer.` : 'If any one of these exits is blocked, the time stays about the same.' : 'Only one exit is open.'); $('#dwhat').replaceChildren(line('As set above', L[0]), ...X.map(q => line(`${EXITS[q.i].name} blocked`, q)), line(other.guide ? 'With marshals' : 'Without marshals', other)); sure = { base, other };
  }
  function paint() {
    document.querySelectorAll('#dsize button').forEach((b, i) => { b.setAttribute('aria-pressed', i === size); set(b, staff() + SIZES[i]); }); chips.forEach((b, i) => { const c = shut.includes(i); b.setAttribute('aria-pressed', !c); b.title = c ? 'Closed' : 'Open'; }); $('#dguide').setAttribute('aria-checked', guide); if (exits()) exits().shut = shut;
  }
  function places(r) { $('#dplaces').replaceChildren(...(r.places.length ? r.places.slice(0, 5).map(p => { const li = el('li'), b = el('button'); b.append(el('b', '', p.name), el('span', '', `up to ${p.top} waiting`)); b.onclick = () => { sheet(false); goAt(p.x, p.z, 22); }; li.append(b); return li; }) : [el('li', 'none', 'Nobody had to wait.')])); }
  function update(tab) {
    const D = sim.drill, on = !!D, bar = $('#drillbar'); if (on !== was) { was = on; document.body.classList.toggle('drill', on); bar.hidden = !on; paint(); }
    if (on) { const over = D.over > 0, back = D.back !== null; set($('#dtime'), mmss(over ? D.over : D.t)); set($('#dout'), back ? 'Everyone is walking back. Work starts again in a moment.' : over ? `All ${D.people} people are out` : `${D.out} of ${D.people} people are out`); $('#dclear').hidden = !over || back; $('#dskip').hidden = over || !past.isLive; $('#dsee').hidden = !over || hud.wide(); bar.classList.toggle('allout', over); }
    if (exits()) exits().show = tab === 'drill' && !!sim.lastDrill; if (tab !== 'drill') return; const r = running() ? result(D) : sim.lastDrill, runs = sim.drills ?? [], k = [on, D?.over, D?.back !== null, D && Math.floor(D.t), runs.length, past.isLive, r?.time].join(); if (k === sig) return; sig = k; paint();
    $('#dstart').disabled = $('#dcomp').disabled = on; set($('#dstart'), on ? D.back !== null ? 'People are walking back' : D.over ? 'Everyone is out' : 'Drill is running' : 'Start the fire alarm'); $('#dset').inert = on; $('#dres').hidden = !r || !r.time; if (r?.time) {
      set($('#d-time'), mmss(r.time)); set($('#d-half'), mmss(r.half)); set($('#d-wait'), crowd(r)); const top = Math.max(1, ...r.n), last = r.last.indexOf(Math.max(...r.last)); set($('#dsay'), `The last person left by the ${EXITS[last].name.toLowerCase()}.${r.places[0]?.top > 2 ? ` The biggest crowd was at the ${r.places[0].name.replace(/^./, c => c.toLowerCase())}, with ${r.places[0].top} people waiting.` : ' There was no real crowding.'}`); places(r);
      $('#dlanes').replaceChildren(...EXITS.map((e, i) => { const li = el('li'), lane = el('span', 'lane'), b = el('i'); b.style.width = r.n[i] / top * 100 + '%'; lane.append(b); li.append(el('span', '', e.name), lane, el('b', '', r.shut.includes(i) ? 'Closed' : r.n[i])); return li; }));
    }
    $('#druns').hidden = runs.length < 2; $('#dlist').replaceChildren(...[...runs].reverse().map(q => { const li = el('li'); li.append(el('span', '', [`${q.people} people`, q.shut.length && `${many(q.shut.length, 'exit')} closed`, q.guide && 'marshals'].filter(Boolean).join(', ')), el('span', '', `crowd of ${crowd(q)}`), el('b', '', mmss(q.time))); return li; }));
  }
  $('#dramp').style.background = `linear-gradient(90deg,${RAMP.join()})`; document.querySelectorAll('#dsize button').forEach((b, i) => { b.onclick = () => { size = i; stop(); paint(); }; }); $('#dguide').onclick = () => { guide = !guide; stop(); paint(); }; $('#dstart').onclick = () => start(); $('#dcomp').onclick = compare; $('#dclear').onclick = clear; $('#dskip').onclick = () => { while (sim.drill && !done(sim.drill) && sim.drill.t < 900) sim.step(1 / 20); update(); }; paint();
  return { start, clear, update, get busy() { return !!job; } };
}
