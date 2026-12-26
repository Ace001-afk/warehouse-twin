// Live data: reads a shared sheet or a warehouse system over and over, and adds what is new to the running shift. No page here, so the tests can use it.
// The clock follows the real one: ten simulated seconds are one real minute.
import { readFile, columns, when, build, norm, FIELDS } from './importer.js';
export const EVERY = 30000, BACK = 15, LATEST = 300; // milliseconds between looks, minutes shown before now at the start, simulated seconds a row may come too late and still count
const DAY = 864e5, MIN = 6e4;
export const PRACTICE = 'practice';

// ---- the link
export function sources(link) { // the addresses to try for a link that someone pasted
  link = link.trim(); if (link === PRACTICE) return [link]; let u; try { u = new URL(link); } catch { throw new Error('This is not a full link. It should start with https://'); } const near = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname); if (u.protocol !== 'https:' && !(u.protocol === 'http:' && near)) throw new Error('The link has to start with https://');
  if (u.hostname !== 'docs.google.com') return [u.href]; const gid = (u.hash + '&' + u.search).match(/gid=(\d+)/)?.[1], pub = u.pathname.match(/\/spreadsheets\/d\/e\/([\w-]+)/)?.[1], id = u.pathname.match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]+)/)?.[1], base = 'https://docs.google.com/spreadsheets/d/';
  if (pub) return [`${base}e/${pub}/pub?output=csv${gid ? `&single=true&gid=${gid}` : ''}`]; if (!id) throw new Error('This Google link is not a sheet.'); return [`${base}${id}/export?format=csv${gid ? `&gid=${gid}` : ''}`, `${base}${id}/gviz/tq?tqx=out:csv${gid ? `&gid=${gid}` : ''}`];
}
const listed = (name, L) => { const K = [...new Set(L.flatMap(o => Object.keys(o)))]; return { name, rows: [K, ...L.map(o => K.map(k => o[k] ?? ''))] }; };
export async function tables(name, buf) { // csv, Excel, or json: a list of objects, or { parcels, trucks }
  const head = new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(200, buf.byteLength))).trimStart(); if (/^<(!doctype|html)/i.test(head)) throw new Error('The link opens a web page, not the data. In Google Sheets, set sharing to "Anyone with the link".');
  if (/^[[{]/.test(head)) { let j; try { j = JSON.parse(new TextDecoder().decode(buf)); } catch { throw new Error('The data at this link is broken off. Trying again may help.'); } const obj = L => Array.isArray(L) && L.length && L.every(o => o && typeof o === 'object' && !Array.isArray(o)); if (obj(j)) return [listed(name, j)]; const T = Object.entries(j).filter(([, L]) => obj(L)).map(([k, L]) => listed(k, L)); if (!T.length) throw new Error('There are no rows at this link yet.'); return T; }
  return readFile(name, buf);
}
export async function get(link, now = Date.now(), wait = 15000) {
  if (link === PRACTICE) return practice(now); let last = null; for (const u of sources(link)) { try { const r = await fetch(u, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(wait) }); if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'The link is not open to everyone. Set sharing to "Anyone with the link".' : r.status === 404 ? 'Nothing was found at this link.' : `The link answered with error ${r.status}.`); const buf = await r.arrayBuffer(); if (buf.byteLength > 20e6) throw new Error('There is more than 20 MB at this link. Keep only the last days in the sheet.'); return await tables(new URL(link).hostname === 'docs.google.com' ? 'Google sheet' : new URL(link).hostname, buf); } catch (e) { last = e; } }
  throw last.name === 'TypeError' ? new Error('The link could not be reached. It may be private, or the server does not let web pages read it.') : last.name === 'TimeoutError' ? new Error('The link did not answer in time.') : last;
}
const ZONED = /^\s*\d{4}-\d\d-\d\dT\d\d:\d\d.*(Z|[+-]\d\d:?\d\d)\s*$/i, two = v => String(v).padStart(2, '0'), stamp = ms => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
const local = t => ({ ...t, rows: t.rows.map(r => r.map(v => typeof v === 'string' && ZONED.test(v) && Date.parse(v.trim()) ? stamp(Date.parse(v.trim())) : v)) }); // times that carry a time zone become the time on the wall here
export const look = async (link, now = Date.now(), wait) => (await Promise.all([link.url, link.trucks].filter(Boolean).map(u => get(u, now, wait)))).flat().map(local); // both lists
// A made-up warehouse system, to try it without a source. The same minute always brings the same parcels, and nothing is known before it happens.
export function practice(now, hours = 8) {
  const C = ['Mumbai', 'Delhi', 'Bengaluru', 'Chennai', 'Hyderabad', 'Pune', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Kochi'], P = [['Parcel number', 'Arrival time', 'Destination', 'Due time', 'Weight kg', 'Type']], T = [['Destination', 'Departure time']], at = stamp, die = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); }, last = Math.floor(now / MIN);
  for (let m = last - hours * 60; m <= last; m++) { const n = 6 + Math.floor(die(m % 1e5) * 6); for (let i = 0; i < n; i++) { const s = m % 1e5 * 13 + i * 7.31, ms = (m + (i + .5) / n) * MIN; if (ms <= now) P.push([`LV${m % 1e5}-${i}`, at(ms), C[Math.floor(die(s) * 10)], at(ms + (17 + die(s + 1) * 16) * MIN), (.4 + die(s + 2) * 12).toFixed(1), ['Carton', 'Carton', 'Tote', 'Mailer'][Math.floor(die(s + 3) * 4)]]); } }
  C.forEach((c, i) => { for (let m = Math.floor((last - hours * 60) / 30) * 30 + i * 3; m < last + 180; m += 30) T.push([c, at(m * MIN)]); }); return [{ name: 'Practice feed', rows: P }, { name: 'Practice trucks', rows: T }];
}

// ---- which columns: found by their headings, or as someone chose them. names: what was chosen, by heading.
export function sort(all, names = null) {
  const T = all.filter(t => t.rows.length > 1).map(t => ({ ...t, ...columns(t.rows) })), P = T.filter(t => t.kind === 'parcels').sort((a, b) => Object.keys(b.map).length - Object.keys(a.map).length || b.rows.length - a.rows.length)[0] ?? null, K = T.find(t => t.kind === 'trucks') ?? null;
  for (const [t, want] of [[P, names?.parcels], [K, names?.trucks]]) if (t && want) { const m = {}; for (const k in want) { const i = t.names.findIndex(n => norm(n) === norm(want[k])); if (i >= 0) m[k] = i; } if (FIELDS[t.kind].filter(f => f[2]).every(f => m[f[0]] !== undefined)) t.map = m; } return { P, K };
}
export const chosen = t => t && Object.fromEntries(Object.entries(t.map).map(([k, i]) => [k, t.names[i]]));

// ---- times
// The start of the day a cell names. Day and month may be either way round: the reading nearer to now wins.
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
export function dayOf(v, now) {
  if (v === null || v === undefined || v === '') return null; if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * DAY)); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime(); }
  const q = String(v).toLowerCase().split(/[-/. ]+/), n = q.map(Number), out = [], add = (y, m, d) => { if (m >= 1 && m <= 12 && d >= 1 && d <= 31) out.push(new Date(y < 100 ? 2000 + y : y, m - 1, d).getTime()); }; if (q.length < 3) return null;
  const word = MON.indexOf(q[1].slice(0, 3)); if (word >= 0) add(n[2], word + 1, n[0]); else if (q[0].length === 4) add(n[0], n[1], n[2]); else { add(n[2], n[1], n[0]); add(n[2], n[0], n[1]); } return out.sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0] ?? null;
}
// The moment a cell means. Without a date it is the nearest time of that name to `near`.
export function moment(v, date, now, near = now) {
  const a = when(v); if (!a || a.bare) return null; const d = dayOf(a.day, now) ?? date; if (d !== null) return d + a.m * MIN; const day = new Date(near); day.setHours(0, 0, 0, 0); const ms = day.getTime() + a.m * MIN; return ms - near > DAY / 2 ? ms - DAY : near - ms > DAY / 2 ? ms + DAY : ms;
}

// ---- the feed
export function open(all, link, now) { // the first look. Returns { feed, day, where } or { error }. day: the busiest day in the list, for the plans.
  const { P, K } = sort(all, link.names); if (!P) return { error: 'There are no parcels at this link yet.' }; const b = build(P, K, link.name ?? P.name); if (b.error) return b;
  const t0 = (Math.floor(now / MIN) - BACK) * MIN, d = new Date(t0), feed = { name: b.feed.name, live: true, t0, start: d.getHours() * 60 + d.getMinutes(), end: 4800, peak: 0, every: b.feed.every, docks: b.feed.docks, rows: { t: [], d: [], due: [], id: [], kg: [], type: [] }, trucks: null };
  const state = { feed, day: b.feed, where: new Map(Object.entries(b.where)), turn: new Map(), known: new Set(), extra: new Set(), notes: b.notes }; add(state, all, link, now, 0); return state;
}
export const clockAt = (feed, now) => (now - feed.t0) / 6000;
// Every later look. upTo: how far the shift has run; what happened before that never changes. Returns the number of new parcels, and the truck times if there are any.
export function add(S, all, link, now, upTo) {
  const { feed, known, where } = S, { P, K } = sort(all, link.names), R = feed.rows, L = [], seen = new Set(); let keep = R.t.findIndex(t => t > upTo), fresh = 0; if (keep < 0) keep = R.t.length;
  for (let i = 0; i < keep; i++) known.add(R.id[i]); const before = new Set(R.id.slice(keep)); for (const k in R) R[k].length = keep; // what is still to come may have changed, so it is written anew each time
  const doorsOf = (key, name) => { // a destination that was not there at the start shares a dock
    if (!where.has(key)) { const n = feed.docks.map(() => 0); for (const D of where.values()) for (const d of D) n[d]++; const other = feed.docks.indexOf('Other cities'); where.set(key, [other >= 0 ? other : n.indexOf(Math.min(...n))]); S.extra.add(name); } return where.get(key); };
  if (P) for (const r of P.rows.slice(P.head + 1)) {
    const c = P.map, city = String(r[c.dest] ?? '').trim().replace(/\s+/g, ' ').slice(0, 24), date = c.date === undefined ? null : dayOf(when(r[c.date])?.day, now), ms = city ? moment(r[c.arrive], date, now) : null; if (ms === null) continue;
    let id = c.id === undefined ? '' : String(r[c.id] ?? '').trim().slice(0, 24); id ||= 'P-' + hash(r.join('|')).toString(36).toUpperCase(); if (seen.has(id)) { let k = 2; while (seen.has(`${id}-${k}`)) k++; id = `${id}-${k}`; } seen.add(id); if (known.has(id)) continue;
    const n = hash(id), D = doorsOf(norm(city), city); let t = (ms - feed.t0) / 6000; if (feed.every > 1 && n % feed.every) { known.add(id); continue; }
    if (t <= upTo) { if (!upTo || t < upTo - LATEST) { known.add(id); continue; } t = upTo + .01; } // the list was slower than the parcel: it arrives now
    const due = c.due === undefined ? null : moment(r[c.due], null, now, ms), type = norm(c.type === undefined ? '' : r[c.type]); if (!before.has(id)) fresh++;
    L.push({ id, t, d: D[n % D.length], due: due === null ? 0 : Math.max(1, (due - feed.t0) / 6000), kg: c.kg === undefined ? 0 : Math.max(0, Math.min(999, parseFloat(String(r[c.kg]).replace(',', '.')) || 0)), type: /tote|crate|bin/.test(type) ? 'Tote' : /mail|envel|bag|satchel|letter/.test(type) ? 'Mailer' : type ? 'Carton' : '' });
  }
  L.sort((a, b) => a.t - b.t); let last = upTo; for (const q of L) { last = Math.max(q.t, last + .001); R.t.push(+last.toFixed(4)); R.d.push(q.d); R.due.push(+q.due.toFixed(2)); R.id.push(q.id); R.kg.push(+q.kg.toFixed(1)); R.type.push(q.type); }
  let trucks = null; if (K) { trucks = feed.docks.map(() => []); const c = K.map; for (const r of K.rows.slice(K.head + 1)) { const ms = moment(r[c.depart], c.date === undefined ? null : dayOf(when(r[c.date])?.day, now), now), D = where.get(norm(r[c.dest])); if (ms === null || !D || ms < feed.t0) continue; trucks[D.reduce((x, y) => trucks[y].length < trucks[x].length ? y : x)].push(+((ms - feed.t0) / 6000).toFixed(1)); } trucks.forEach(q => q.sort((a, b) => a - b)); if (!trucks.some(q => q.length)) trucks = null; }
  if (!upTo) feed.trucks = trucks; return { fresh, trucks, extra: [...S.extra], keep };
}
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 13) >>> 0; };
