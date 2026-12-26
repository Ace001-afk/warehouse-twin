// A small bridge between a warehouse system and the twin. No packages needed, only Node 18 or newer.
//   node tools/live-server.mjs --key SECRET [--port 8790] [--host 127.0.0.1] [--file export.csv] [--trucks trucks.csv] [--store live-data.json] [--days 7]
// The twin reads   GET  /feed?key=SECRET        -> { "parcels": [...], "trucks": [...] }
// Systems send     POST /parcels, /trucks       with the header "Authorization: Bearer SECRET": one object, or a list of objects.
//                  /sensors: messages from vehicles, belts and scanners, see README. The twin reads them at GET /sensors?key=SECRET.
//                  A parcel sent again with the same number replaces the old one. PUT replaces the whole list.
// --file: a CSV that the warehouse system writes again and again. It is served as it is, at /feed.csv, and trucks at /trucks.csv.
import http from 'node:http'; import fs from 'node:fs'; import { timingSafeEqual, createHash } from 'node:crypto';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, KEY = arg('key', process.env.LIVE_KEY), PORT = +arg('port', 8790), HOST = arg('host', '127.0.0.1'), FILE = arg('file'), TRUCKS = arg('trucks'), STORE = arg('store'), KEEP = +arg('days', 7) * 864e5, MAX = 5e6, MOST = 100000;
if (!KEY || KEY.length < 8) { console.error('Choose a key of at least 8 characters: --key SECRET'); process.exit(1); }
const h = s => createHash('sha256').update(String(s)).digest(), good = k => timingSafeEqual(h(k ?? ''), h(KEY)); let data = { parcels: [], trucks: [] }; if (STORE && fs.existsSync(STORE)) data = JSON.parse(fs.readFileSync(STORE, 'utf8'));
const idOf = o => { const k = Object.keys(o).find(k => /^(id|parcel ?(number|no|id)?|barcode|tracking.*|awb|order.*|number)$/i.test(k.replace(/[_-]/g, ' '))); return k ? String(o[k]) : null; };
let seq = Date.now(), heard = []; const hear = L => { for (const m of L) heard.push({ s: ++seq, m: { at: Date.now(), ...m } }); if (heard.length > 5000) heard = heard.slice(-5000); }; // sensor messages are only passed on, never stored
let timer = null; const save = () => { if (!STORE || timer) return; timer = setTimeout(() => { timer = null; fs.writeFileSync(STORE + '.new', JSON.stringify(data)); fs.renameSync(STORE + '.new', STORE); }, 500); };
function put(list, name, all) { const now = Date.now(), old = all ? [] : data[name], at = new Map(old.map((o, i) => [idOf(o.row), i]).filter(q => q[0] !== null)); for (const row of list) { const id = idOf(row), i = id === null ? undefined : at.get(id); if (i !== undefined) old[i] = { row, seen: old[i].seen }; else { if (id !== null) at.set(id, old.length); old.push({ row, seen: now }); } } data[name] = old.filter(o => now - o.seen < KEEP).slice(-MOST); save(); }
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), send = (code, body, type = 'application/json') => { r.writeHead(code, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }); r.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  if (q.method === 'OPTIONS') { r.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-private-network': 'true' }); return r.end(); }
  if (!good(q.headers.authorization?.replace(/^Bearer /i, '') ?? u.searchParams.get('key'))) return send(401, { error: 'Wrong or missing key.' });
  if (q.method === 'GET') {
    if (u.pathname === '/sensors') { const from = Number(u.searchParams.get('since')) || 0; return send(200, { seq, messages: heard.filter(q => q.s > from && (from || q.s > seq - 500)).map(q => q.m) }); }
    if (u.pathname === '/feed') return send(200, { parcels: data.parcels.map(o => o.row), trucks: data.trucks.map(o => o.row) }); const f = u.pathname === '/feed.csv' ? FILE : u.pathname === '/trucks.csv' ? TRUCKS : null; if (!f) return send(404, { error: 'Not found.' }); return fs.readFile(f, (e, b) => e ? send(503, { error: 'The file is not there.' }) : send(200, b, 'text/csv'));
  }
  const name = { '/parcels': 'parcels', '/trucks': 'trucks', '/sensors': 'sensors' }[u.pathname]; if (!name || !['POST', 'PUT'].includes(q.method)) return send(404, { error: 'Not found.' }); const parts = []; let n = 0;
  q.on('data', b => { n += b.length; if (n <= MAX) parts.push(b); }); q.on('end', () => { if (n > MAX) return send(413, { error: 'Send at most 5 MB at a time.' }); let j; try { j = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return send(400, { error: 'This is not JSON.' }); } const L = Array.isArray(j) ? j : [j]; if (!L.every(o => o && typeof o === 'object' && !Array.isArray(o))) return send(400, { error: 'Send an object, or a list of objects.' }); if (name === 'sensors') { hear(L); return send(200, { ok: true }); } put(L, name, q.method === 'PUT'); send(200, { ok: true, rows: data[name].length }); });
}).listen(PORT, HOST, () => console.log(`Listening on http://${HOST}:${PORT}/feed`));
