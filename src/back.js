// The Returns page: what came back, why, and where it went.
import { REASONS, ENDS } from './returns.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, set = (e, v) => { if (e.textContent !== String(v)) e.textContent = v; };
export function makeBack({ sim, money, clock, sheet, goAt, select }) {
  const rows = (host, names) => names.map(n => { const li = el('li'), v = el('b'), lane = el('span', 'lane'), i = el('i'); lane.append(i); li.append(el('span', '', n), lane, v); $(host).append(li); return { v, i }; }), ends = Object.keys(ENDS), E = rows('#rends', Object.values(ENDS)), W = rows('#rwhy', REASONS), fill = (R, L) => { const top = Math.max(1, ...L); R.forEach((r, i) => { set(r.v, L[i]); r.i.style.width = L[i] / top * 100 + '%'; }); };
  document.querySelectorAll('#rcheck button').forEach(b => { b.onclick = () => { sim.setCheckers(+b.dataset.o); update(); }; }); $('#rrush').onclick = () => { sim.setRush(!sim.back.rush); update(); };
  const look = () => { sheet(false); select(null); goAt(52.4, -18.2, 17); }; $('#rgo').onclick = look; $('#rfollow').onclick = () => { const q = sim.back?.items.filter(q => q.at === 'belt' || q.at === 'bench')[0]; if (q) { sheet(false); select({ ret: q.id }, true); } };
  function update() {
    const B = sim.back; $('#rnone').hidden = !!B; $('#rall').hidden = !B; if (!B) return; const S = B.sum, T = B.truck, wait = sim.returnsWaiting(), worth = S.shelf * money.prices.back;
    set($('#r-in'), S.in); set($('#r-wait'), wait); set($('#r-min'), S.checked ? `${Math.round(S.wait / S.checked / 10)} min` : 'None yet'); fill(E, ends.map(k => S[k])); fill(W, S.why);
    set($('#rsay'), S.shelf ? `${money.show(worth)} of goods are back on sale since ${clock(0)}, at ${money.show(money.prices.back)} each.` : 'Nothing is back on the shelf yet.');
    set($('#rnow'), T.state === 'docked' ? T.left.length ? `${T.id} is at the door with ${T.left.length} more to unload.` : `${T.id} is empty and leaves now.` : T.state === 'arriving' ? 'The next truck is backing in.' : `The next truck comes at about ${clock(Math.max(sim.t, T.due))}.`);
    const P = B.out ?? B.pallet, by = sim.ground.find(v => v.bring); set($('#rpal'), B.out ? B.out.by === null ? 'A full pallet waits for a robot.' : `${sim.fleet[B.out.by].id} is coming for the full pallet.` : P?.items.length ? `${P.items.length} ${P.items.length > 1 ? 'items are' : 'item is'} on the next pallet for the racks.` : by ? `${by.id} is taking a pallet back to the racks.` : 'The next pallet for the racks is empty.');
    document.querySelectorAll('#rcheck button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.o === B.checkers)); $('#rrush').setAttribute('aria-checked', B.rush); $('#rfollow').disabled = !B.items.some(q => q.at === 'belt' || q.at === 'bench');
  }
  return { update, look };
}
