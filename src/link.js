// The live link on the data page: check a shared sheet or a warehouse system, connect it, and keep the running shift up to date with it.
import { look, add, sort, chosen, clockAt, sources, EVERY, PRACTICE, open } from './live.js';
import { live, broken, LINK, KEY } from './start.js';
const $ = s => document.querySelector(s), n0 = v => Math.round(v).toLocaleString('en'), hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const saved = () => { try { return JSON.parse(localStorage.getItem(LINK)); } catch { return null; } };

// D: what the data page offers. show(tables, name) opens the column check there; say(text, wrong) writes the status line.
export function makeLink(A, D) {
  const { sim, past, hud } = A, S = live?.S; let at = live?.at ?? 0, wrong = '', busy = false, count = 0, extra = [], pending = null, times = S ? JSON.stringify(S.feed.trucks) : '', candidate = null, sender = () => {};
  const old = saved(); if (S) { past.follow = () => clockAt(S.feed, Date.now()); extra = [...S.extra]; }

  // ---- the running shift
  async function poll() {
    if (busy || !old?.url) return; busy = true;
    try {
      const all = await look(old); if (!S) { if (!open(all, old, Date.now()).error) location.reload(); return; } // it was not reachable when the page opened
      const r = add(S, all, old, Date.now(), past.end); count += r.fresh; extra = r.extra; at = Date.now(); wrong = ''; if (r.trucks && JSON.stringify(r.trucks) !== times) pending = r.trucks; sender(r.keep);
    } catch (e) { console.warn(e); wrong = e.message; } finally { busy = false; paint(); }
  }
  function tick() { // called a few times a second
    if (!S) return; if (pending && past.isLive) { times = JSON.stringify(pending); sim.setTimes(pending); pending = null; }
    if (past.isLive && past.follow() - sim.t > 1200) location.reload(); // the page slept for more than two hours: start afresh
  }
  function paint() {
    const name = S ? S.feed.name : '', head = $('.sample'); $('#llive').hidden = !old?.url; $('#lloff').hidden = !old?.url; if (!old?.url) return;
    $('#lltell').textContent = !S ? `The live link does not work right now, so this is sample data. ${wrong || broken} Trying again every ${EVERY / 1000} seconds.` : wrong ? `${wrong} The shift runs on what was read at ${hhmm(at)}. Trying again every ${EVERY / 1000} seconds.` : `Connected. Last read at ${hhmm(at)}, ${count ? `${n0(count)} new parcel${count === 1 ? '' : 's'} since you opened the page` : 'no new parcels since you opened the page'}.${extra.length ? ` New destinations share a dock: ${extra.slice(0, 4).join(', ')}${extra.length > 4 ? ' and more' : ''}.` : ''}`; $('#lltell').classList.toggle('wrong', !S || !!wrong);
    if (S && head) document.querySelectorAll('.sample').forEach(e => { e.textContent = wrong ? `Live link lost, last read ${hhmm(at)}` : `Live: ${name}, ${hhmm(at)}`; });
  }
  if (old?.url) setInterval(poll, EVERY);

  // ---- setting it up
  async function check(url, trucks) {
    const link = { url: url.trim(), trucks: trucks.trim() || null }; if (!link.url) return D.say('Paste a link first.', true); $('#llgo').disabled = true; D.say('Reading the link.');
    try { sources(link.url); if (link.trucks) sources(link.trucks); const all = await look(link), { P, K } = sort(all); if (!P) throw new Error('No list of parcels was found. It needs a heading row with an arrival time and a destination.'); candidate = link; D.show([P, K].filter(Boolean), P.name); } catch (e) { candidate = null; D.hide(); D.say(e.message, true); } finally { $('#llgo').disabled = false; }
  }
  function keep(tables, name) { const of = k => chosen(tables.find(t => t.kind === k)) ?? undefined; try { localStorage.setItem(LINK, JSON.stringify({ ...candidate, name, names: { parcels: of('parcels'), trucks: of('trucks') } })); } catch (e) { console.warn(e); return D.say('This browser does not let the page keep the link. Turn off private browsing and try again.', true); } location.reload(); }
  function drop() { try { localStorage.removeItem(LINK); } catch { /* nothing was kept */ } location.reload(); }
  $('#llform').onsubmit = e => { e.preventDefault(); check($('#llurl').value, $('#lltrucks').value); }; $('#lltry').onclick = () => check(PRACTICE, ''); $('#lloff').onclick = drop; if (old?.url && old.url !== PRACTICE) { $('#llurl').value = old.url; $('#lltrucks').value = old.trucks ?? ''; }
  paint(); return { poll, tick, check, keep, drop, on: !!S, get waiting() { return candidate; }, forget() { candidate = null; }, set sender(f) { sender = f; }, get state() { return { at, wrong, count, extra }; } };
}
