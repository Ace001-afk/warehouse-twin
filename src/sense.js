// Live sensors on the page: joins the pretend devices, or real ones behind an address, to the receiver, and shows how well they report.
import { SPEED } from './sim.js';
import { makePretend, makeReceiver, SIGNAL, EVERY, RESTART } from './sensors.js';
const SAVED = 'warehouse-sensors', $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, set = (e, v) => { if (e.textContent !== String(v)) e.textContent = v; };

// The part the 3D scene needs. mode: '' (simulation), 'demo' or 'real'.
export function makeSensing(sim, past) {
  let mode = '', R = null, P = null, last = 0, url = '', timer = null, since = 0, busy = false, wrong = '', era = 0, sig = ''; const hold = new Map(); const S = {
    get mode() { return mode; }, get R() { return R; }, get P() { return P; }, get url() { return url; }, get wrong() { return wrong; }, get now() { return last; }, hold, moved: false, changed() {},
    get active() { return !!mode && past.isLive && !sim.drill; }, // the past and a fire drill are shown as the simulation knows them
    seen(i) { return (S.active && R.seen(i)) || sim.fleet[i]; }, lost: i => S.active && !!R.seen(i)?.lost,
    start(m, address = '') { S.stop(); mode = m; url = address; wrong = ''; since = 0; R = makeReceiver(sim, { trusted: m === 'demo' }); P = m === 'demo' ? makePretend(sim) : null; if (m === 'real') { timer = setInterval(poll, EVERY); poll(); } S.changed(); },
    stop() { clearInterval(timer); era++; busy = false; mode = ''; R = P = null; hold.clear(); S.moved = true; if (past.isLive) for (const k in sim.rates) sim.setLine(k, 1); S.changed(); },
    restart() { R?.reset(); P?.reset(); hold.clear(); S.moved = true; },
    step(now, dt) {
      if (!mode) { if (past.isLive && sim.rates) for (const k in sim.rates) if (sim.rates[k] !== 1) sim.setLine(k, 1); return; } if (now - last > RESTART) S.restart(); last = now; if (!S.active) { if (hold.size) { hold.clear(); S.moved = true; } return; }
      if (P) for (const m of P.tick(now)) R.take(m, now); R.step(now, dt);
      const f = R.rates(); for (const k in f) if (f[k] !== (sim.rates?.[k] ?? 1)) sim.setLine(k, f[k]);
      // A pallet leaves the rack, or appears there, when its vehicle is shown doing so, not when the simulation already knows it.
      hold.clear(); if (P) for (const v of sim.ground) { const s = R.seen(v.i), i = v.slot?.i; if (!s || i === undefined) continue; if (v.carry && !s.carry && v.from === i && v.cargo !== v.next && !sim.slots[i].full) hold.set(i, v.cargo); else if (!v.carry && s.carry && sim.slots[i].full && sim.slots[i].load === s.cargo) hold.set(i, null); }
      const g = [...hold].join(); if (g !== sig) { sig = g; S.moved = true; }
    } };
  async function poll() { // real devices: ask for what is new
    if (busy) return; busy = true; const my = era; try { const u = new URL(url); u.searchParams.set('since', since); const r = await fetch(u, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'The key is not right.' : `The address answered with error ${r.status}.`); const j = await r.json(), L = Array.isArray(j) ? j : j.messages; if (!Array.isArray(L)) throw new Error('There are no sensor messages at this address.'); if (my !== era) return; const now = performance.now(); if (now - last < RESTART) for (const m of L.slice(-5000)) R.take(m, last); since = Array.isArray(j) ? 0 : Number(j.seq) || 0; wrong = ''; }
    catch (e) { if (my === era) wrong = e.name === 'TypeError' ? 'The address could not be reached.' : e.name === 'TimeoutError' ? 'The address did not answer in time.' : e.name === 'SyntaxError' ? 'The answer is not sensor data.' : e.message; } finally { if (my === era) busy = false; }
  }
  return S;
}

// The Live sensors page.
export function makeSense({ sim, past, hud, sheet, select, sensing: S }) {
  let sig = '', line = 0; const sample = $('.sample').textContent, ago = ms => ms < 9950 ? (ms / 1000).toFixed(1) + ' s ago' : ms < 6e4 ? Math.round(ms / 1000) + ' s ago' : Math.round(ms / 6e4) + ' min ago';
  const keep = u => { try { u ? localStorage.setItem(SAVED, u) : localStorage.removeItem(SAVED); } catch { /* not kept */ } };
  const live = f => (...a) => { if (!past.isLive) return past.blocked(); f(...a); sig = ''; update('sense'); };
  const demo = live(on => { if (S.mode === 'real') keep(''); on ? S.start('demo') : S.stop(); }), signal = live(i => { if (!S.P) S.start('demo'); S.P.signal = i; });
  // Cut the signal of a vehicle that is driving, and look at it: it stays where it was last heard of.
  const cut = live(() => { if (!S.P) return; if (S.P.cut.size) { S.P.cut.clear(); return hud.toast('The signal is back.'); } const v = sim.ground.filter(v => v.v > .8 && !v.carry)[0] ?? sim.ground.find(v => v.v > .3) ?? sim.ground[0]; S.P.cut.add(v.id); sheet(false); select({ veh: v.i }, true); hud.toast(`${v.id} has lost its signal. The twin keeps it where it was last seen.`); });
  const halt = live(() => { if (!S.P) return; const P = S.P.stopped; if (P.size) P.clear(); else { P.add('M-01'); hud.toast('The main belt motor has stopped. Its sensor reports it.'); } });
  $('#x-demo').onclick = () => demo(S.mode !== 'demo'); $('#x-cut').onclick = cut; $('#x-halt').onclick = halt; const seg = SIGNAL.map(([t], i) => { const b = el('button', '', t); b.onclick = () => signal(i); $('#x-signal').append(b); return b; });
  $('#x-form').onsubmit = live(() => { const v = $('#x-url').value.trim(); let u = null; try { u = new URL(v); } catch { /* told below */ } const near = u && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname); if (!u || !(u.protocol === 'https:' || (u.protocol === 'http:' && near))) { set($('#x-real'), 'Use a full address that starts with https://'); return; } keep(u.href); S.start('real', u.href); }); $('#x-form').addEventListener('submit', e => e.preventDefault());
  $('#x-off').onclick = live(() => { keep(''); S.stop(); }); $('#sensing').onclick = () => $('#sensors').click(); S.changed = () => { sig = ''; };
  const NAMES = Object.fromEntries(sim.motors.map(m => [m.id, m.name.replace(' motor', '').replace(' motors', '')])), tell = m => m.type === 'scan' ? [m.id, m.ok ? `read ${m.parcel}` : `could not read ${m.parcel}`] : m.type === 'belt' ? [m.id, `${m.running ? `running ${(m.speed ?? SPEED).toFixed(2)} m/s` : 'stopped'}${m.temp === null ? '' : `, ${Math.round(m.temp)} °C`}`] : [m.id, `x ${m.x.toFixed(1)}, z ${m.z.toFixed(1)}${m.speed === null ? '' : `, ${(Math.abs(m.speed) * 3.6).toFixed(1)} km/h`}${m.battery === null ? '' : `, ${Math.round(m.battery)}%`}`];
  function list(ul, rows) { rows.forEach(([a, b, bad, go], i) => { let li = ul.children[i]; if (!li) { li = el('li'); const q = el('button'); q.append(el('b'), el('span')); li.append(q); ul.append(li); } const q = li.firstChild; set(q.firstChild, a); set(q.lastChild, b); q.classList.toggle('gone', !!bad); q.disabled = !go; q.onclick = go ?? null; }); while (ul.children.length > rows.length) ul.lastChild.remove(); }
  function update(tab) {
    const on = !!S.mode, demo = S.mode === 'demo', now = S.now, T = on && S.R.stats(now), badge = $('#sensing'), bad = on && (T.lost.length > 0 || !!S.wrong), head = !on ? sample : demo ? 'Demo, pretend sensor data' : `Live sensors: ${new URL(S.url).hostname}`;
    badge.hidden = !on; if (on) { set(badge.querySelector('span'), !past.isLive ? 'Sensors paused' : S.wrong ? 'Sensors not reached' : T.lost.length ? `${T.lost.length} without signal` : demo ? 'Demo sensors' : 'Live sensors'); badge.classList.toggle('bad', bad); } if (on !== !!line || (on && $('.sample').textContent !== head)) { line = on; set($('.sample'), head); }
    if (tab !== 'sense') return; $('#x-demo').setAttribute('aria-checked', demo); $('#x-on').hidden = !on; $('#x-play').hidden = !demo; $('#x-off').hidden = S.mode !== 'real'; if (S.mode === 'real' && document.activeElement !== $('#x-url')) $('#x-url').value = S.url;
    if (S.mode === 'real') set($('#x-real'), S.wrong ? `${S.wrong} Trying again every second.` : T.known ? `Connected. ${T.known} of ${T.all} machines report; the others are simulated.${S.R.unknown.size ? ` Unknown names: ${[...S.R.unknown].slice(0, 4).join(', ')}.` : ''}` : 'Connected. Waiting for the first message.'); else if (sig === '') set($('#x-real'), 'The address of your own sensor server. The guide is in the README of the project.'); sig = '1';
    if (!on) return; set($('#x-rate'), Math.round(T.rate)); set($('#x-delay'), T.delay === null ? '–' : (T.delay / 1000).toFixed(1) + ' s'); set($('#x-known'), `${T.known - T.lost.length} of ${T.all}`);
    set($('#x-note'), !past.isLive ? 'You are watching the past, so the recorded shift is shown.' : sim.drill ? 'During the fire drill the simulation is shown.' : T.lost.length ? `Silent: ${T.lost.slice(0, 5).map(id => NAMES[id] ?? id).join(', ')}. The twin keeps ${T.lost.length === 1 ? 'it' : 'them'} as last reported.` : T.missed ? `${T.missed.toLocaleString('en')} of ${(T.got + T.missed).toLocaleString('en')} messages did not arrive. The twin fills the gaps.` : 'Every message has arrived so far.');
    if (demo) { seg.forEach((b, i) => b.setAttribute('aria-pressed', S.P.signal === i)); set($('#x-cut'), S.P.cut.size ? 'Bring signal back' : "Cut a vehicle's signal"); set($('#x-halt'), S.P.stopped.size ? 'Start belt motor' : 'Stop belt motor'); }
    const V = sim.fleet.map(v => [v, S.R.seen(v.i)]).filter(q => q[1]).sort((a, b) => b[1].lost - a[1].lost), M = sim.motors.map(m => [m, S.R.device(m.id)]).filter(q => q[1]);
    list($('#x-msgs'), S.R.recent.slice(0, 7).map(m => [...tell(m), m.type === 'scan' && !m.ok])); list($('#x-veh'), V.map(([v, s]) => [v.id, s.lost ? `No signal, last ${ago(s.age)}` : ago(s.age), s.lost, () => { sheet(false); select({ veh: v.i }, true); }])); list($('#x-belt'), M.map(([m, d]) => [NAMES[m.id], now - d.got > 5000 ? `No signal, last ${ago(now - d.got)}` : tell(d.last)[1], now - d.got > 5000 || !d.last.running])); set($('#x-vn'), `${V.length - V.filter(q => q[1].lost).length} of ${sim.fleet.length}`); set($('#x-bn'), `${M.length} of ${sim.motors.length}`);
  }
  try { const u = localStorage.getItem(SAVED); if (u) S.start('real', new URL(u).href); } catch { keep(''); }
  return { update, demo, signal, cut, halt, ago };
}
