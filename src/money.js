// Cost on the dashboard: what the shift costs so far, and the prices behind it. Prices are kept for each currency in this browser.
import { PRICES, PARTS, SAMPLE, costs, money } from './cost.js';
import { DISPLAY } from './sim.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, set = (e, v) => { if (e.textContent !== v) e.textContent = v; }, KEY = 'warehouse-prices', fine = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e7;

export function makeMoney({ sim, clock }) {
  const own = {}, heard = []; let cur = '₹'; for (const c in SAMPLE) own[c] = { ...SAMPLE[c] };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { if (Object.hasOwn(SAMPLE, s.cur)) cur = s.cur; for (const c in SAMPLE) for (const [k] of PRICES) if (fine(s.own?.[c]?.[k])) own[c][k] = s.own[c][k]; } } catch { /* not allowed here: start from the samples */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ cur, own })); } catch { /* kept for this visit only */ } }, changed = () => { save(); update(); heard.forEach(f => f()); };
  const show = v => money(v, cur), count = k => sim.fleet.filter(v => v.kind === k).length;
  // The shift so far. It reads only the simulation, so it is also right in a rewind.
  const now = () => { const hours = Math.max(.02, sim.t * DISPLAY / 3600), c = costs({ kwh: sim.used.vehicles + sim.used.belts, robots: count('Robot'), forklifts: count('Forklift'), late: sim.made.late, full: sim.made.full, back: sim.back?.checkers ?? 0 }, own[cur], hours); return { ...c, hours, rate: c.total / hours, each: c.total / Math.max(1, sim.made.loaded) }; };
  // What an incident has cost: vehicles paid for while they stood still or drove around, or parcels that came late.
  const incident = q => { if (q.aisle < 0) return Math.max(0, sim.lateNow() - q.late0) * own[cur].late; const r = count('Robot'), f = count('Forklift'); return q.lost * DISPLAY / 3600 * (r * own[cur].robot + f * own[cur].forklift) / Math.max(1, r + f); };

  const rows = {}; for (const [k, name] of PARTS) { const li = el('li'), v = el('b'), bar = el('span', 'lane'), i = el('i'); bar.append(i); li.append(el('span', '', name), bar, v); $('#costs').append(li); rows[k] = { v, i }; }
  const fields = {}; const HOST = { pay: '#wages', fix: '#upkeep', build: '#build', air: '#air', ret: '#retprice' }, UNIT = {}; for (const [k, name, group, unit] of PRICES) { UNIT[k] = unit; const l = el('label'), s = el('span', 'cur'), i = el('input'); Object.assign(i, { type: 'number', min: 0, step: 'any', inputMode: 'decimal', id: 'price-' + k }); l.append(el('span', '', name), s, i); $(HOST[group] ?? '#pricelist').append(l); fields[k] = { s, i }; i.oninput = () => { const v = i.valueAsNumber, ok = fine(v) && (k !== 'sun' || v <= 100); i.setAttribute('aria-invalid', !ok); if (ok) { own[cur][k] = v; changed(); } }; i.onblur = () => { i.setAttribute('aria-invalid', false); fill(); }; }
  const fill = () => { for (const [k] of PRICES) { fields[k].i.value = own[cur][k]; set(fields[k].s, UNIT[k] ?? cur); } document.querySelectorAll('#currency button').forEach(b => b.setAttribute('aria-pressed', b.dataset.o === cur)); };
  document.querySelectorAll('#currency button').forEach(b => { b.onclick = () => { cur = b.dataset.o; fill(); changed(); }; }); $('#pricereset').onclick = () => { own[cur] = { ...SAMPLE[cur] }; fill(); changed(); };
  function update() {
    const c = now(), top = Math.max(1e-9, ...PARTS.map(([k]) => c[k])), sample = PRICES.every(([k]) => own[cur][k] === SAMPLE[cur][k]); set($('#c-rate2'), show(c.rate)); set($('#c-each'), show(c.each)); set($('#c-all'), show(c.total));
    for (const [k] of PARTS) { set(rows[k].v, show(c[k] / c.hours)); rows[k].i.style.width = c[k] / top * 100 + '%'; } set($('#costnote'), `Per hour, on average since ${clock(0)}. ${sample ? 'These are sample prices, so set your own.' : 'With your own prices.'} Rent is not included.`);
  }
  fill(); update(); return { now, incident, show, update, onChange: f => heard.push(f), get cur() { return cur; }, get prices() { return own[cur]; }, open: () => { $('#prices').open = true; } };
}
