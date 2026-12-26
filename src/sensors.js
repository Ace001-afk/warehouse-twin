// Sensor messages: what devices on the floor send, a pretend set of devices for the demo, and the receiver that turns messages into what the twin shows.
// No page here, so the tests can use it. The receiver does not know who sends: pretend and real devices go the same way.
//   { type: 'vehicle', id: 'AMR-01', at, x, z, heading, speed, battery, load, lift, y, task }   metres, degrees (0 towards the docks, 90 east), m/s, %, true or false, metres
//   { type: 'belt', id: 'M-01', at, running, speed, temp }                                       true or false, m/s, degrees C
//   { type: 'scan', id: 'SC-01', at, parcel, ok }                                                parcel number, whether the label could be read
// at: when it was measured, as an ISO time or milliseconds. n: a running number per device, optional, to notice lost messages.
import { SPEED, DOCKS } from './sim.js';
export const EVERY = 1000, DELAY = 1500, LOST = 5000, RESTART = 5000; // milliseconds: between messages, shown behind the newest, silent for this long is no signal, a pause after which everything starts afresh
export const SIGNAL = [['Good', { wait: [40, 180], drop: .002 }], ['Weak', { wait: [120, 700], drop: .15 }], ['Very poor', { wait: [300, 1400], drop: .5 }]];
const RAD = Math.PI / 180, turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), r2 = v => Math.round(v * 100) / 100;

// ---- the pretend devices: they watch the simulated floor and send what a real device would, a little inexact, late, or not at all
export function makePretend(sim, rnd = Math.random) {
  const next = new Map(), was = new Map(), count = new Map(), temp = new Map(), cut = new Set(), stopped = new Set(); let air = [], signal = 0, lastScan = sim.lastScan, held = new Map(), last = null;
  const some = () => rnd() + rnd() - 1, send = (m, now) => { const n = (count.get(m.id) || 0) + 1; count.set(m.id, n); if (cut.has(m.id)) return; const { wait, drop } = SIGNAL[signal][1]; if (rnd() < drop) return; air.push({ due: now + wait[0] + rnd() * (wait[1] - wait[0]), m: { ...m, at: now, n } }); };
  const ready = (id, now, sig = '') => { const t = next.get(id), old = was.get(id); was.set(id, sig); if (t === undefined) { next.set(id, now + rnd() * EVERY); return true; } if (now < t && old === sig) return false; next.set(id, now >= t ? Math.max(t + EVERY, now + EVERY * .5) : t); return true; }; // at once when a load is picked up or put down
  return { cut, stopped, get signal() { return signal; }, set signal(i) { signal = i; },
    reset() { air = []; next.clear(); was.clear(); held.clear(); lastScan = sim.lastScan; last = null; },
    tick(now) {
      for (const v of sim.fleet) {
        if (!ready(v.id, now, `${v.act}${v.carry}`)) continue; const fly = v.kind === 'Drone', still = v.v < .01, e = still ? 0 : .03;
        // arm: how far the pallet is on its way between vehicle and rack. Only the pretend devices send it, to draw that move.
        send({ type: 'vehicle', id: v.id, x: r2(v.x + some() * e), z: r2(v.z + some() * e), heading: r2(v.h / RAD), speed: r2(v.v), battery: Math.round(v.battery * 10) / 10, task: v.task, ...(fly ? { y: r2(v.y) } : { load: !!v.carry, lift: Math.round((v.lift || 0) * 1000) / 1000, arm: { act: v.act ?? null, slot: v.slot?.i, reach: v.reach, tx: v.tx, tz: v.tz, cargo: v.cargo, base: v.base } }) }, now);
      }
      const dt = last === null ? 0 : Math.min(5, (now - last) / 1000); last = now;
      for (const m of sim.motors) {
        const on = !stopped.has(m.id), L = m.line === 'dock' ? DOCKS.reduce((a, d) => a + sim.lines['d' + d.i].length, 0) / 3 : sim.lines[m.line].length, goal = on ? 38 + m.run / m.life * 14 + Math.min(12, L * .3) * sim.plans.belt : 24, t = temp.get(m.id) ?? goal; temp.set(m.id, t + (goal - t) * (1 - Math.exp(-dt / 40)));
        if (ready(m.id, now, String(on))) send({ type: 'belt', id: m.id, running: on, speed: on ? r2(SPEED * sim.plans.belt * (1 + some() * .012)) : 0, temp: Math.round((temp.get(m.id) + some() * .3) * 10) / 10 }, now);
      }
      if (sim.lastScan !== lastScan) { lastScan = sim.lastScan; if (lastScan) send({ type: 'scan', id: 'SC-01', parcel: lastScan.id, ok: !lastScan.fault }, now); }
      for (const k of sim.trucks) { const n = k.ids.length, o = held.get(k.i); held.set(k.i, n); if (o !== undefined && n > o) send({ type: 'scan', id: 'SC-D' + (k.i + 1), parcel: k.ids[n - 1], ok: true }, now); }
      if (!air.length) return []; const L = air.filter(q => q.due <= now).sort((a, b) => a.due - b.due); if (L.length) air = air.filter(q => q.due > now); return L.map(q => q.m);
    } };
}

// ---- the receiver
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null, stamp = v => { const t = typeof v === 'string' ? Date.parse(v) : v; return typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : null; }, words = (v, n) => typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, n) : '';
// A message that can be used, or null. Everything from outside is checked here.
export function read(m) {
  if (!m || typeof m !== 'object') return null; const id = words(m.id, 24); if (!id) return null; const o = { type: m.type, id, at: stamp(m.at), n: num(m.n, 0, 1e15) };
  if (m.type === 'vehicle') { o.x = num(m.x, -200, 200); o.z = num(m.z, -200, 200); if (o.x === null || o.z === null) return null; const h = num(m.heading, -1e4, 1e4); o.h = h === null ? null : h * RAD; o.speed = num(m.speed, -20, 20); o.battery = num(m.battery, 0, 100); o.y = num(m.y, 0, 20); o.lift = num(m.lift, 0, 12); o.load = typeof m.load === 'boolean' ? m.load : null; o.task = words(m.task, 60); o.arm = null; return o; }
  if (m.type === 'belt') { if (typeof m.running !== 'boolean') return null; o.running = m.running; o.speed = num(m.speed, 0, 10); o.temp = num(m.temp, -40, 300); return o; }
  if (m.type === 'scan') { o.parcel = words(m.parcel, 24); o.ok = m.ok !== false; return o.parcel ? o : null; } return null;
}
// Where a vehicle was at time t, between two of its messages. After the newest one it rolls on for at most a second.
export function between(L, t) {
  let i = L.length - 1; while (i > 0 && L[i].at > t) i--; const a = L[i], b = L[i + 1], way = (m, dx, dz) => { if (m.h === null || m.speed === null) return [0, 0]; const s = Math.abs(m.speed), x = Math.sin(m.h), z = Math.cos(m.h), k = dx * x + dz * z < 0 ? -s : s; return [x * k, z * k]; };
  if (!b || t <= a.at) { const P = L[i - 1], w = way(a, P ? a.x - P.x : 0, P ? a.z - P.z : 0), d = Math.max(0, Math.min(1000, t - a.at)) / 1000; return { a, x: a.x + w[0] * d, z: a.z + w[1] * d, h: a.h, y: a.y, lift: a.lift, reach: a.arm?.reach ?? 0, base: a.arm?.base }; }
  const T = (b.at - a.at) / 1000, k = (t - a.at) / (b.at - a.at), dx = b.x - a.x, dz = b.z - a.z, D = Math.hypot(dx, dz), mix = (p, q) => p === null || p === undefined ? q : q === null || q === undefined ? p : p + (q - p) * k, ang = (p, q) => p === null || p === undefined ? q : q === null || q === undefined ? p : p + turn(p, q) * k;
  let x = a.x + dx * k, z = a.z + dz * k; if (D > .02 && T < 4) { const curb = w => { const l = Math.hypot(...w) * T, f = l > D * 2 ? D * 2 / l : 1; return [w[0] * T * f, w[1] * T * f]; }, p = curb(way(a, dx, dz)), q = curb(way(b, dx, dz)), k2 = k * k, k3 = k2 * k; const f = (s, e, u, w) => (2 * k3 - 3 * k2 + 1) * s + (k3 - 2 * k2 + k) * u + (3 * k2 - 2 * k3) * e + (k3 - k2) * w; x = f(a.x, b.x, p[0], q[0]); z = f(a.z, b.z, p[1], q[1]); } // follows the bend instead of cutting it
  const r = a.arm?.reach ?? 0, to = a.load && !b.load ? 1 : a.load === b.load ? b.arm?.reach ?? 0 : r; return { a, x, z, h: ang(a.h, b.h), y: mix(a.y, b.y), lift: mix(a.lift, b.lift), reach: r + (to - r) * k, base: ang(a.arm?.base, b.arm?.base) };
}
// sim: only to know which devices exist, and for everything a message does not say. trusted: the pretend devices may send extra fields.
export function makeReceiver(sim, { trusted = false } = {}) {
  const D = new Map(), at = new Map(sim.fleet.map(v => [v.id, v.i])), belts = new Set(sim.motors.map(m => m.id)), unknown = new Set(), scans = new Map(), recent = []; let got = 0, missed = 0, times = [], delays = [], stamped = 0;
  const shown = sim.fleet.map(() => null);
  function take(m, now) {
    const o = read(m); if (!o) return false; if (trusted && m.arm) o.arm = m.arm; if ((o.type === 'vehicle' && !at.has(o.id)) || (o.type === 'belt' && !belts.has(o.id))) { if (unknown.size < 50) unknown.add(o.id); return false; }
    let d = D.get(o.id); if (!d) D.set(o.id, d = { id: o.id, type: o.type, L: [], off: Infinity, n: null, got: now, last: null }); const own = o.at !== null; if (!own) o.at = now; const key = o.type === 'scan' ? o.at + o.parcel : o.at; if (own && (d.L.some(q => q.key === key))) return false; o.key = key; d.off = Math.min(d.off, now - o.at);
    if (o.n !== null) { if (d.n !== null && o.n > d.n + 1 && o.n - d.n < 1000) missed += o.n - d.n - 1; else if (d.n !== null && o.n < d.n && missed > 0 && d.n - o.n < 50) missed--; d.n = d.n === null || d.n - o.n > 50 ? o.n : Math.max(d.n, o.n); }
    let i = d.L.length; while (i && d.L[i - 1].at > o.at) i--; d.L.splice(i, 0, o); if (d.L.length > 12) d.L.shift(); d.got = now; d.last = d.L.at(-1); got++; times.push(now); if (own && now - o.at >= 0 && now - o.at < 6e4) { delays.push(now - o.at); if (delays.length > 60) delays.shift(); }
    if (o.type === 'scan') { scans.delete(o.parcel); scans.set(o.parcel, { id: o.id, ok: o.ok, got: now }); if (scans.size > 600) scans.delete(scans.keys().next().value); } recent.unshift({ ...o, seen: ++stamped }); if (recent.length > 40) recent.length = 40; return true;
  }
  function step(now, dt) { // works out what every vehicle looks like now
    while (times.length && now - times[0] > 5000) times.shift();
    for (const v of sim.fleet) {
      const d = D.get(v.id); if (!d) { shown[v.i] = null; continue; } let s = shown[v.i]; if (!s || Object.getPrototypeOf(s) !== v) { const o = s; s = Object.create(v); if (o) for (const k of ['x', 'z', 'h', 'y', 'lift', 'fresh']) s[k] = o[k]; shown[v.i] = s; }
      const p = between(d.L, now - d.off - DELAY), a = p.a, far = s.fresh ? Math.hypot(p.x - s.x, p.z - s.z) : 99, k = far > 6 ? 1 : 1 - Math.exp(-dt * 9), h = p.h ?? v.h, own = (n, x) => { s[n] = s.fresh && far < 6 ? s[n] + (x - s[n]) * k : x; }; // a small jump is smoothed out, a big one is not drawn as a drive
      own('x', p.x); own('z', p.z); s.h = s.fresh && far < 6 ? s.h + turn(s.h, h) * k : h; s.base = p.base ?? undefined; s.v = Math.abs(a.speed ?? 0); if (now - d.got > LOST) s.v = 0; s.battery = a.battery ?? v.battery; s.task = a.task || (trusted ? v.task : 'No task reported'); s.lost = now - d.got > LOST; s.age = now - d.got;
      if (v.kind === 'Drone') { own('y', p.y ?? .62); s.route = s.y > .7 ? v.route.length ? v.route : [[s.x, s.y, s.z]] : []; }
      else { own('lift', p.lift ?? 0); s.carry = !!a.load; s.reach = p.reach; s.act = a.arm ? a.arm.act : null; s.slot = a.arm?.slot !== undefined ? sim.slots[a.arm.slot] : undefined; s.tx = a.arm?.tx; s.tz = a.arm?.tz; s.cargo = a.arm?.cargo ?? v.cargo; } s.fresh = true;
    }
  }
  return { take, step, seen: i => shown[i], scan: id => scans.get(id), recent, unknown,
    device(id) { return D.get(id); }, belt: id => D.get(id)?.last ?? null,
    // How fast each belt motor runs compared with its set speed: 0 stands still, 1 is as set. In steps of 5%, so that noise changes nothing.
    rates() { const R = {}; for (const m of sim.motors) { const q = D.get(m.id)?.last; if (!q) continue; const f = !q.running ? 0 : q.speed === null ? 1 : Math.min(2, Math.round(q.speed / (SPEED * sim.plans.belt) * 20) / 20); R[m.line] = Math.abs(f - 1) < .051 ? 1 : f; } return R; },
    stats(now) { const L = [...D.values()].filter(d => d.type !== 'scan'), lost = L.filter(d => now - d.got > LOST), span = Math.min(5, times.length ? (now - times[0]) / 1000 : 5); return { rate: span > .5 ? times.length / span : 0, delay: delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null, known: L.length, all: sim.fleet.length + sim.motors.length, lost: lost.map(d => d.id), got, missed }; },
    reset() { D.clear(); shown.fill(null); times = []; delays = []; } };
}
