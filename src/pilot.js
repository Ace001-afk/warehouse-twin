// The autopilot. It takes what the look-ahead tested, asks for an OK or acts by itself, and afterwards checks what really happened.
import { DOCKS, DISPLAY } from './sim.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
const n0 = v => Math.round(v).toLocaleString('en'), mins = v => `${v < 1 ? 'under 1' : n0(v)} min`;

export function makePilot(A, ops) {
  const { sim, past, hud } = A; let alone = false, L = [], used = null, next = 0, mine = false, beltFree = 0, sig = '', era = past.era;
  // Late parcels counted the same way as in the tests: loaded late, or still on a belt after the due time.
  const late = i => { let n = i === undefined ? sim.made.late : sim.lateBy[i]; for (const p of sim.parcels.values()) if (p.state === 'belt' && p.promise < sim.t && (i === undefined || p.dest === i)) n++; return n; };
  // Small jobs with one sensible answer. Nothing to test.
  const routine = () => !past.isLive ? [] : [
    ...sim.slots.filter(s => s.found && !s.fixing).map(s => ({ p: { kind: 'move', slot: s.i, to: sim.slots[s.wrong].id, acts: [['fixPallet', s.i]] }, head: `Pallet in ${s.id} belongs in ${sim.slots[s.wrong].id}`, more: 'A drone read its label.', test: 'Routine job, no test needed.', fix: 'Send forklift', did: `Sent a forklift to move the pallet in ${s.id}`, key: 'move' + s.i, sel: { slot: s.i } })),
    ...ops.service().filter(q => !q.m.booked && q.left < q.m.life * .02).map(q => ({ p: { kind: 'service', acts: [['service', q.id]] }, head: `${q.id} needs a service soon`, more: ops.leftText(q) + '.', test: 'Routine job, no test needed.', fix: 'Book service', did: `Booked a service for ${q.id}`, key: 'service' + q.id, sel: q.veh !== undefined ? { veh: q.veh } : null })),
  ];
  function decide(q, by) {
    const p = q.p, d = { t: sim.t, by, kind: p.kind, did: q.did ?? q.fix, why: q.head, test: q.test ?? '', before: p.before, after: p.after, how: p.by, dock: p.dock, n: p.n, slot: p.slot, to: p.to, plan: p.plan, late0: p.kind === 'inc' ? 0 : late(p.dock), full0: sim.made.full, res: null };
    mine = true; try { for (const [f, ...a] of p.acts) sim[f](...a); } finally { mine = false; } p.done = true; L.push(d); if (L.length > 200) L.shift(); hud.toast(`${by === 'auto' ? 'Autopilot' : 'Done'}: ${d.did}. ${q.test ?? ''}`);
  }
  function check(d) { // what really happened, once it can be known
    const end = (text, good) => { d.res = { t: sim.t, text, good }; }, than = v => v < 9.5 && Math.abs(v - Math.round(v)) > .2 ? v.toFixed(1) : n0(v);
    if (d.kind === 'inc') { const q = sim.solved.find(q => q.n === d.n); if (!q) return; const m = (q.end - d.t) * DISPLAY / 60; return end(d.before === undefined ? `Solved in ${mins(m)}.` : `Solved in ${mins(m)}. Without this, the test said ${mins(d.before)}.`, d.before === undefined ? null : m < d.before); }
    if (d.kind === 'service') return end('Booked for the end of the shift.', null);
    if (d.kind === 'move') { if (sim.slots[d.slot].wrong === undefined) end(`Picked up after ${mins((sim.t - d.t) / 10)}, on its way to ${d.to}.`, null); return; }
    if (d.kind === 'yard') { const q = sim.left.find(q => q.i === d.dock && q.t > d.t); if (q) { const m = Math.max(0, (q.t - d.plan) / 10); end(`${m < .5 ? 'Left on time' : `Left ${mins(m)} late`}. Without this, the test said ${mins(d.before)} late.`, m < d.before); } return; }
    if (sim.t < d.t + 250) return; if (d.how === 'full') { const n = sim.made.full - d.full0; return end(`${n0(n)} turned away. Without this, the test said ${than(d.before)}.`, n < d.before); }
    const n = Math.max(0, late(d.dock) - d.late0), at = d.dock !== undefined ? ` for ${DOCKS[d.dock].city}` : ''; if (d.kind === 'slow') return end(`${n} late in the next 25 min, about what the test said (${than(d.after)}).`, null); end(`${n} late${at}. Without this, the test said ${than(d.before)}.`, n < d.before);
  }
  const may = q => q.fix && q.p.acts && !(/belt|slow/.test(q.p.kind) && sim.t < beltFree) && !(/dock|yard/.test(q.p.kind) && L.some(d => d.kind === q.p.kind && d.dock === q.p.dock && sim.t - d.t < 120));
  const worth = p => p.kind === 'inc' ? 1000 + p.gain : p.kind === 'slow' ? -1 : p.kind === 'yard' ? (p.before - p.after) * .2 : p.before - p.after;
  function act() { // one decision per test, so the next one is tested with this one in place
    if (!alone || !past.isLive || performance.now() < next) return; const R = ops.result, waiting = sim.incidents.some(i => !i.asked && !R?.list.some(p => p.n === i.n)), fresh = R && R !== used && !waiting, // a forecast from before the incident is no use
      T = fresh ? ops.open().filter(may).sort((a, b) => worth(b.p) - worth(a.p)) : [], q = T[0] ?? routine()[0]; if (fresh) used = R; if (!q) return; next = performance.now() + 1500; decide(q, 'auto');
  }
  function setMode(on) { alone = on; used = null; document.body.classList.toggle('auto', on); document.querySelectorAll('#pilot button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.o === 'alone') === on)); hud.toast(on ? 'The autopilot now acts by itself. Every decision is listed under Alerts.' : 'The autopilot asks you first.'); ops.redraw(); }
  function draw() {
    const S = L.filter(d => d.t <= sim.t), known = d => d.res && d.res.t <= sim.t, k = S.length + '|' + S.filter(known).length + '|' + (S.at(-1)?.t ?? ''); if (k === sig) return; sig = k; $('#s-decided').hidden = !S.length; const C = S.filter(d => known(d) && d.res.good !== null), good = C.filter(d => d.res.good).length;
    set($('#decsum'), C.length ? `${good} of ${C.length} checked so far went better than the test without them.` : 'Each one is checked afterwards.');
    $('#decisions').replaceChildren(...S.slice(-8).reverse().map(d => { const li = el('li'), b = el('div'); b.append(el('b', '', d.did), el('span', '', `${d.why}. ${d.test}`.trim())); const r = known(d) ? d.res : null; b.append(el('span', r ? r.good === false ? 'res bad' : 'res' : 'res wait', r ? r.text : 'Result to follow.')); li.append(el('time', '', A.clock(d.t)), b, el('em', '', d.by === 'auto' ? 'Auto' : 'You')); return li; }));
  }
  document.querySelectorAll('#pilot button').forEach(b => { b.onclick = () => setMode(b.dataset.o === 'alone'); });
  return { decide, routine, setMode, get alone() { return alone; }, get list() { return L.filter(d => d.t <= sim.t); }, acted: k => { if (k === 'setBelt') beltFree = sim.t + (mine ? 100 : 250); }, update() { if (era !== past.era) { era = past.era; L = L.filter(d => d.t <= sim.t); for (const d of L) if (d.res?.t > sim.t) d.res = null; beltFree = Math.min(beltFree, sim.t + 100); } if (past.isLive) { for (const d of L) if (!d.res) check(d); act(); } draw(); } };
}
