// The fire drill. The shift stops where it is and everyone walks to an exit. People take the shortest way round racks, belts and stopped vehicles, keep
// their distance, slow down behind others and climb the steps over the belts at half speed. It runs in real seconds and by itself, so trying another plan
// never touches the shift. startDrill, endDrill and stepDrill are methods of Sim: import them through sim.js only.
import { HALL, GRID, STAGE_X, ROWS_Z, RACK_X, RACK_END, PASS, LINES, BAYS, DISPLAY } from './sim.js';
import { PROPS } from './props.js';
import { DIM } from './traffic.js';
import { area } from './safety.js';
import { BELT, BENCH, DESK, MAKER, BIN, SPOT } from './returns.js';

// Doors in the outer wall. nx, nz: the way out.
export const EXITS = [{ name: 'West door', x: -36, z: -4.75, nx: -1, nz: 0 }, { name: 'North-west door', x: -28.3, z: -56.2, nx: 0, nz: -1 }, { name: 'North-east door', x: 43, z: -56.2, nx: 0, nz: -1 }, { name: 'East door', x: 60, z: -9, nx: 1, nz: 0 }, { name: 'South-east door', x: 60, z: 14.5, nx: 1, nz: 0 }, { name: 'South-west door', x: -17, z: 22, nx: 0, nz: 1 }];
// Steps over the belts. along: the way people walk over them. The belts close off the dock lanes, so without these nobody could leave them.
export const STEPS = [...[0, 1, 2, 4, 5, 7, 8, 9].map(i => ({ name: `Steps over dock lane ${i + 1}`, x: i * 6, z: 12, along: 'x' })), ...[9, 27, 45].map((x, i) => ({ name: `Steps over the main belt, ${['west', 'middle', 'east'][i]}`, x, z: 8, along: 'z' })), { name: 'Steps over the inbound belt', x: -24, z: 11, along: 'x' }];
export const TOP = 1.75, RUN = 1.54, DECK = .5, LEN = RUN + DECK, DOOR = 1.1, GROUND = -1.1, SIZES = [0, 48, 98];
const C = .25, W = 384, H = 313, R = .22, BODY = .42, TICK = 1 / 20, FAST = 3, KEEP = 5, SERVE = 1.8, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const chance = n => { let x = Math.imul(n + 0x6d2b79f5, 1597334677); x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d); x ^= x >>> 12; x = Math.imul(x, 0x297a2d39); return ((x ^ (x >>> 15)) >>> 0) / 4294967296; };
const cell = (x, z) => { const i = Math.floor((x - HALL.x0) / C), j = Math.floor((z - HALL.z0) / C); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; }, cx = c => HALL.x0 + (c % W + .5) * C, cz = c => HALL.z0 + (Math.floor(c / W) + .5) * C;

// Everything solid on the floor as x0, z0, x1, z1.
function solids() {
  const L = [[49, -56.2, 60, -42.7], [47.6, -53.4, 49.4, -48.4], [-35.2, -53.2, -29.7, -26.8], [-2.4, 21.1, 57.4, 22], [-36, 15.9, -28.7, 19.6], [56, -2, 57, .5], [56, 1.5, 57, 3.4], [56, 4, 57, 5], [-19, 4, -17.5, 6.4], [-13, 13.5, -8.5, 17], [-8.5, 17.5, -6.5, 21], [-14, 18, -13, 19], [-28.7, 16.5, -27, 20], [STAGE_X - .7, -2.4, STAGE_X + .7, -.6], [-25.9, 1.7, -24.5, 3.1]], box = (x, z, a, b) => L.push([x - a, z - b, x + a, z + b]);
  ROWS_Z.forEach((z, i) => { if (PASS && i) L.push([RACK_X - .75, z - 1.4, PASS.x - 1.35, z + 1.4], [PASS.x + 1.35, z - 1.4, RACK_END + .75, z + 1.4]); else L.push([RACK_X - .75, z - 1.4, RACK_END + .75, z + 1.4]); });
  for (const k in LINES) for (const s of LINES[k].seg) { const x1 = s.ax + s.dx * s.l, z1 = s.az + s.dz * s.l; L.push([Math.min(s.ax, x1) - .5, Math.min(s.az, z1) - .5, Math.max(s.ax, x1) + .5, Math.max(s.az, z1) + .5]); }
  for (const [, x, z, a, w, d] of PROPS) { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); box(x, z, (w * c + d * s) / 2 + .15, (w * s + d * c) / 2 + .15); }
  for (const p of BAYS) box(p.x - 1.1, p.z, .7, .8); for (const z of [-7.6, -10]) box(46, z, .6, .6);
  box((BELT.x0 + BELT.x1) / 2, BELT.z, (BELT.x0 - BELT.x1) / 2 + .5, .45); for (const x of BENCH) box(x, DESK.z, .95, .45); box(MAKER.x, MAKER.z, .62, .46); box(BIN.x, BIN.z, .68, .5); box((SPOT.x + SPOT.fill) / 2, SPOT.z, 1.5, .7); return L;
}
// The floor in cells of 25 cm: which are free, and which belong to a set of steps. extra: what stands there now, as turned boxes [x, z, h, front, back, half width].
let floors = null, floorKey = '';
function floor(extra) {
  const key = JSON.stringify([ROWS_Z, PASS, BAYS, SPOT, extra]); if (key === floorKey) return floors; const no = new Uint8Array(W * H), step = new Uint8Array(W * H), end = new Uint8Array(W * H);
  const each = (x0, z0, x1, z1, f) => { for (let j = Math.max(0, Math.floor((z0 - HALL.z0) / C)); j <= Math.min(H - 1, Math.floor((z1 - HALL.z0) / C)); j++) for (let i = Math.max(0, Math.floor((x0 - HALL.x0) / C)); i <= Math.min(W - 1, Math.floor((x1 - HALL.x0) / C)); i++) { const c = j * W + i, x = cx(c), z = cz(c); if (x >= x0 && x <= x1 && z >= z0 && z <= z1) f(c, x, z); } };
  for (const [a, b, c, d] of [...solids(), ...pillars()]) each(a - R, b - R, c + R, d + R, q => { no[q] = 1; });
  for (const [x, z, h, f, r, w] of extra) { const s = Math.sin(h), c = Math.cos(h), m = Math.max(f, r) + w; each(x - m, z - m, x + m, z + m, (q, X, Z) => { const a = (X - x) * s + (Z - z) * c, b = (X - x) * c - (Z - z) * s; if (a < f + R && a > -r - R && Math.abs(b) < w + R) no[q] = 1; }); }
  each(HALL.x0, HALL.z0, HALL.x1, HALL.z1, (q, x, z) => { if (x < HALL.x0 + R || x > HALL.x1 - R || z < HALL.z0 + R || z > HALL.z1 - R) no[q] = 1; });
  STEPS.forEach((s, k) => { const X = s.along === 'x'; each(s.x - (X ? LEN : .8), s.z - (X ? .8 : LEN), s.x + (X ? LEN : .8), s.z + (X ? .8 : LEN), (q, x, z) => { const a = Math.abs(X ? x - s.x : z - s.z), b = Math.abs(X ? z - s.z : x - s.x); if (b > .26) { no[q] = 1; step[q] = 0; } else { no[q] = 0; step[q] = k + 1; end[q] = a > LEN - C ? 1 : 0; } }); });
  EXITS.forEach(e => each(e.x - (e.nx ? .5 : .3), e.z - (e.nz ? .5 : .3), e.x + (e.nx ? .5 : .3), e.z + (e.nz ? .5 : .3), q => { no[q] = 0; }));
  floorKey = key; const far = new Map(); return floors = { no, step, end, field(e) { let f = far.get(e); if (!f) far.set(e, f = spread(this, EXITS[e])); return f; } };
}
const pillars = () => [...[-14, 3, 20, 37, 54].map(x => [x - .45, .5, x + .45, 2]), ...Array.from({ length: 12 }, (_, i) => [-33.4 + i * 6.62, -56.2, -32.5 + i * 6.62, -55.5])];
// W, H: the hall in cells, written out because sim.js is not ready yet when this file loads.
// May someone step from one cell to its neighbour? Steps are only entered and left at their ends.
function may(F, a, b) {
  if (b < 0 || F.no[b]) return false; const s = F.step[a], t = F.step[b]; if (s === t) return true; if (s && t) return false; const q = s ? a : b, X = STEPS[(s || t) - 1].along === 'x'; return !!F.end[q] && (X ? Math.floor(a / W) === Math.floor(b / W) : a % W === b % W);
}
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const step1 = (F, c, dx, dz) => { const i = c % W + dx, j = Math.floor(c / W) + dz; if (i < 0 || j < 0 || i >= W || j >= H) return -1; const n = j * W + i; if (!dx || !dz) return may(F, c, n) ? n : -1; const a = c + dx, b = c + dz * W; return !F.step[c] && !F.step[n] && may(F, c, a) && may(F, c, b) && !F.step[a] && !F.step[b] && !F.no[n] ? n : -1; };
// Walking distance to one exit from every cell, steps counting double and the edge of things a little more. Buckets of 5 cm, so no sorting.
function spread(F, e) {
  const D = new Float32Array(W * H).fill(Infinity), B = [], put = (c, d) => { D[c] = d; (B[Math.floor(d * 20)] ??= []).push(c); }; for (let c = 0; c < W * H; c++) if (!F.no[c] && Math.hypot(cx(c) - e.x, cz(c) - e.z) < .4) put(c, Math.hypot(cx(c) - e.x, cz(c) - e.z));
  for (let k = 0; k < B.length; k++) if (B[k]) for (let q = 0; q < B[k].length; q++) { const c = B[k][q], d = D[c]; if (Math.floor(d * 20) !== k) continue; for (const [dx, dz] of NEXT) { const n = step1(F, c, dx, dz); if (n < 0) continue; const i = n % W, edge = F.step[n] ? 2 : F.no[n - 1] || F.no[n + 1] || F.no[n - W] || F.no[n + W] ? 1.35 : 1, v = d + C * (dx && dz ? Math.SQRT2 : 1) * edge; if (v < D[n] - 1e-4) put(n, v); } }
  return D;
}
// One map for everyone: the best open exit from each cell. more: metres added to an exit to send people elsewhere.
let ways = null, wayKey = '';
function way(D) {
  const F = floor(D.extra), key = floorKey + D.shut + D.more; if (key === wayKey) return ways; const d = new Float32Array(W * H).fill(Infinity), to = new Int8Array(W * H).fill(-1); EXITS.forEach((_, e) => { if (D.shut.includes(e)) return; const f = F.field(e); for (let c = 0; c < d.length; c++) if (f[c] + D.more[e] < d[c]) { d[c] = f[c] + D.more[e]; to[c] = e; } }); wayKey = key; return ways = { F, d, to };
}

// A new drill. who: people now on the floor as { x, z, h }. extra: vehicles and goods in the way.
export function openDrill(who, extra, { size = 0, shut = [], guide = false } = {}) {
  const D = { t: 0, acc: 0, extra, shut: [...shut].sort(), more: EXITS.map(() => 0), guide, size, A: [], out: 0, over: 0, half: 0, back: null, n: EXITS.map(() => 0), last: EXITS.map(() => 0), wait: new Float32Array(GRID.w * GRID.h), place: {}, film: [], filmed: 0 }, V = way(D), { F, d } = V;
  const near = (x, z) => { let c = cell(x, z); if (c >= 0 && d[c] < Infinity) return c; let b = -1, m = 1e9; for (let q = 0; q < d.length; q++) if (d[q] < Infinity && !F.step[q]) { const l = Math.hypot(cx(q) - x, cz(q) - z); if (l < m) { m = l; b = q; } } return b; };
  const add = (x, z, h, start, more) => { const n = D.A.length, c = near(x, z), free = cell(x, z) === c; D.A.push({ n, x, z, px: x, pz: z, h, y: 0, v0: 1.15 + chance(n * 7 + 1) * .4, start, state: 'wait', via: free ? null : [cx(c), cz(c)], v: 0, dist: 0, held: 0, to: -1, end: 0, slot: 0, aim: null, ...more }); };
  who.forEach((p, i) => { if (p.off) return D.A.push(null); add(p.x, p.z, p.h, 3 + chance(i * 13 + 5) * 9); });
  const G = SIZES[size], desk = Math.round(G * .22); let k = 0; for (let i = 0; i < desk; i++) add(46.9, -48.2 + (i % 3) * .5, -Math.PI / 2, 9 + i * 1.3, { hid: true });
  for (let n = 0; D.A.length < who.length + G && n < 2e4; n++) { const x = HALL.x0 + 1 + chance(++k * 3 + 11) * 94, z = HALL.z0 + 1 + chance(++k * 3 + 11) * 76, c = cell(x, z); if (d[c] === Infinity || F.step[c] || F.no[c - 1] || F.no[c + 1] || F.no[c - W] || F.no[c + W] || (x > RACK_X - 1 && x < RACK_END + 1 && z < -6 && chance(k + 77) > .3) || D.A.some(a => a && Math.hypot(a.x - x, a.z - z) < .9) || EXITS.some(e => Math.hypot(e.x - x, e.z - z) < 3)) continue; add(x, z, chance(k + 9) * 6.28, 4 + chance(k + 31) * 12); }
  D.people = D.A.filter(Boolean).length; if (guide) lead(D); return D;
}
// Marshals at the doors: move people away from the exit that would finish last, as long as that helps.
function lead(D) {
  let best = 1e9, keep = D.more; for (let n = 0; n < 40; n++) { const { d, to } = way(D), Q = EXITS.map(() => []); for (const a of D.A) if (a) { const c = a.via ? cell(...a.via) : cell(a.x, a.z), e = to[c]; if (e >= 0) Q[e].push(a.start + (d[c] - D.more[e]) / a.v0); } const T = Q.map(q => q.sort((a, b) => a - b).reduce((t, a) => Math.max(a, t + SERVE), 0)), top = Math.max(...T) + T.reduce((s, t, i) => s + t * Q[i].length, 0) / D.people; if (top < best - .01) { best = top; keep = [...D.more]; } const e = T.indexOf(Math.max(...T)); D.more = D.more.map((m, i) => i === e ? m + 2 : m); } D.more = keep;
}
export const lift = s => Math.max(0, Math.min(1, (LEN - s) / RUN)) * TOP;
const label = (x, z) => { let b = null, m = 5.5; for (const e of EXITS) { const l = Math.hypot(e.x - x, e.z - z); if (l < m) { m = l; b = e; } } for (const s of STEPS) { const l = Math.max(0, Math.hypot(s.x - x, s.z - z) - 1.5); if (l < m) { m = l; b = s; } } return b?.name ?? null; };

function tick(D) {
  const { F, d, to } = way(D), dt = TICK, A = D.A; D.t += dt; const queue = {};
  for (const a of A) {
    if (!a) continue; a.px = a.x; a.pz = a.z; a.v = 0; if (a.state === 'safe') continue; if (a.state === 'wait') { if (D.t < a.start || (a.hid && A.some(b => b && !b.hid && b.state !== 'safe' && Math.hypot(a.x - b.x, a.z - b.z) < .6))) continue; a.state = 'go'; a.hid = false; }
    let tx, tz, top = a.v0; const e = a.to >= 0 ? EXITS[a.to] : null;
    if (a.state === 'out') { const s = (a.x - e.x) * e.nx + (a.z - e.z) * e.nz, u = (a.slot % 6 - 2.5) * 1.05, w = 7 + Math.floor(a.slot / 6) * 1.05; if (s < 4.2) { tx = e.x + e.nx * (s + 1); tz = e.z + e.nz * (s + 1); if (s > 1.5 && s < 3.7) top *= .6; } else { tx = e.x + e.nx * w + e.nz * u; tz = e.z + e.nz * w + e.nx * u; } a.y = GROUND * Math.max(0, Math.min(1, (s - 1.6) / 2)); if (s >= 4.2 && Math.hypot(tx - a.x, tz - a.z) < .08) { a.state = 'safe'; a.h = Math.atan2(-e.nx, -e.nz); a.x = tx; a.z = tz; continue; } }
    else if (a.via) { [tx, tz] = a.via; if (Math.hypot(tx - a.x, tz - a.z) < .1) a.via = null; }
    else { const c = cell(a.x, a.z); if (!a.aim || (a.n + Math.round(D.t / dt)) % 4 === 0 || Math.hypot(a.aim[0] - a.x, a.aim[1] - a.z) < .15) { let q = c, far = c; for (let k = 0; k < 18; k++) { let b = -1, m = d[q]; for (const [dx, dz] of NEXT) { const n = step1(F, q, dx, dz); if (n >= 0 && d[n] < m) { m = d[n]; b = n; } } if (b < 0) break; q = b; if (k && !clear(F, a.x, a.z, cx(q), cz(q))) break; far = q; } a.aim = [cx(far), cz(far)]; } [tx, tz] = a.aim; if (F.step[c]) { const s = STEPS[F.step[c] - 1]; top *= .5; a.y = lift(Math.abs(s.along === 'x' ? a.x - s.x : a.z - s.z)); } else a.y = 0; }
    let dx = tx - a.x, dz = tz - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const mine = a.state === 'go' && !a.via ? d[cell(a.x, a.z)] : a.state === 'out' ? -((a.x - e.x) * e.nx + (a.z - e.z) * e.nz) : 1e6; let v = top, side = 0;
    const on = F.step[Math.max(0, cell(a.x, a.z))], before = b => { if (b.state === 'out') return a.state === 'out' ? -((b.x - EXITS[b.to].x) * EXITS[b.to].nx + (b.z - EXITS[b.to].z) * EXITS[b.to].nz) < mine && b.to === a.to : true; const q = cell(b.x, b.z), k = b.via || q < 0 ? 1e6 : d[q]; return k < mine || (k === mine && b.n < a.n); };
    for (const b of A) { if (!b || b === a || b.hid || b.state === 'safe') continue; const X = b.x - a.x, Z = b.z - a.z, m = Math.hypot(X, Z); if (m > 1.5 || Math.abs(a.y - b.y) > .9 || a.state === 'out' && b.state !== 'out') continue; const f = (X * dx + Z * dz) / (m || 1); if (f < .5) continue; if (b.state === 'wait' && !on) { if (m < 1.1) side += (X * dz - Z * dx > 0 ? -1 : 1) * (1.2 - m) * 2; continue; } if (before(b)) v = Math.min(v, Math.max(0, (m - BODY - .03) * 2.2)); }
    if (side) { const k = Math.max(-1.6, Math.min(1.6, side)), X = dx + dz * k, Z = dz - dx * k, m = Math.hypot(X, Z); dx = X / m; dz = Z / m; }
    const go = (x, z) => { if (a.state === 'go' && !a.via) { const p = cell(a.x, a.z), q = cell(x, z); if (q < 0 || (p !== q && (F.no[q] || !pass(F, p, q)))) return false; } for (const b of A) { if (!b || b === a || b.hid || b.state === 'safe' || Math.abs(a.y - b.y) > .9) continue; const m = Math.hypot(b.x - x, b.z - z); if (m < BODY && m < Math.hypot(b.x - a.x, b.z - a.z) && (a.state !== 'out' || b.state === 'out') && (m < .345 || before(b) || b.state === 'wait')) return false; } const m = Math.hypot(x - a.x, z - a.z); a.dist += m; a.v = m / dt; a.x = x; a.z = z; return true; };
    const m = Math.min(l, v * dt); if (m > 1e-4 && !go(a.x + dx * m, a.z + dz * m) && !(Math.abs(dx) > .05 && go(a.x + Math.sign(dx) * Math.abs(dx) * m, a.z)) && !(Math.abs(dz) > .05 && go(a.x, a.z + dz * m))) { const s = a.n % 2 ? 1 : -1; go(a.x + dz * s * m * .6, a.z - dx * s * m * .6) || go(a.x - dz * s * m * .6, a.z + dx * s * m * .6); }
    { const turn = wrap(Math.atan2(dx, dz) - a.h); a.h = wrap(a.h + Math.sign(turn) * Math.min(Math.abs(turn), 7 * dt)); }
    if (a.state === 'go') {
      if (a.v < top * .5) { a.held += dt; if (a.held > .6) { const i = Math.floor((a.x - GRID.x0) / GRID.s), j = Math.floor((a.z - GRID.z0) / GRID.s), q = label(a.x, a.z) ?? area(a.x, a.z); if (i >= 0 && j >= 0 && i < GRID.w && j < GRID.h) D.wait[j * GRID.w + i] += dt; const P = D.place[q] ??= { sum: 0, top: 0, x: 0, z: 0 }; P.sum += dt; P.x += a.x * dt; P.z += a.z * dt; queue[q] = (queue[q] ?? 0) + 1; } } else a.held = Math.max(0, a.held - dt * 2);
      const c = cell(a.x, a.z), k = a.via ? -1 : to[c]; if (k >= 0 && Math.hypot(a.x - EXITS[k].x, a.z - EXITS[k].z) < .45) { a.state = 'out'; a.to = k; a.slot = D.n[k]++; a.end = D.last[k] = D.t; a.y = 0; D.out++; if (!D.half && D.out >= D.people / 2) D.half = D.t; if (D.out === D.people) D.over = D.t; }
    }
  }
  for (const q in queue) if (queue[q] > D.place[q].top) D.place[q].top = queue[q];
}
const pass = (F, p, q) => { const i = q % W - p % W, j = Math.floor(q / W) - Math.floor(p / W); return Math.abs(i) <= 1 && Math.abs(j) <= 1 && step1(F, p, i, j) >= 0; };
function clear(F, x0, z0, x1, z1) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .12); let p = cell(x0, z0); for (let k = 1; k <= n; k++) { const q = cell(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n); if (q !== p) { if (q < 0 || !pass(F, p, q)) return false; p = q; } } return true; }
export const done = D => D.over > 0 && D.A.every(a => !a || a.state === 'safe');
// Runs a drill by dt real seconds in fixed steps, so the frame rate never changes the result.
export function walk(D, dt, film = false) { D.acc += dt; while (D.acc >= TICK - 1e-9) { D.acc -= TICK; if (film && D.filmed++ % KEEP === 0) D.film.push(Float32Array.from(D.A.flatMap(a => a ? [a.x, a.z, a.y, a.h, a.hid ? 1 : 0] : [0, 0, 0, 0, 1]))); tick(D); if (done(D)) break; } }
export const result = D => ({ people: D.people, size: D.size, shut: D.shut, guide: D.guide, time: D.over, half: D.half, n: D.n, last: D.last, waited: Object.values(D.place).reduce((s, p) => s + p.sum, 0), places: Object.entries(D.place).map(([name, p]) => ({ name, sum: p.sum, top: p.top, x: p.x / p.sum, z: p.z / p.sum })).filter(p => p.sum >= 1).sort((a, b) => b.top - a.top || b.sum - a.sum) });
// A whole drill away from the scene. Returns a function to call until it gives the result, so the page stays smooth.
export function trial(who, extra, o) { const D = openDrill(who, extra, o); return ms => { const stop = performance.now() + ms; while (performance.now() < stop) { for (let i = 0; i < 10 && !D.over; i++) tick(D); if (D.over || D.t > 900) return result(D); } return null; }; }

export const drill = {
  // Who and what is on the floor now.
  drillScene() {
    const who = this.people.map(p => { const [x, z] = this.aside(p); return { x: p.x + x, z: p.z + z, h: p.h, off: !!p.off }; }), extra = this.ground.map(v => { const D = DIM[v.kind], r = q => Math.round(q * 100) / 100; return [r(v.x + Math.sin(v.h) * D.axle), r(v.z + Math.cos(v.h) * D.axle), r(v.h), D.f, D.r, D.w]; });
    if (this.station) extra.push([-18.1, 2.4, 0, .6, .6, .6]); for (const q of this.incidents) if (q.kind === 'boxes') for (const b of q.boxes) extra.push([b.x, b.z, b.ry, .3, .3, .3]); return [who, extra];
  },
  startDrill(o) {
    if (this.drill) return; const D = this.drill = openDrill(...this.drillScene(), o); D.was = this.people.map(p => ({ x: p.x, z: p.z, h: p.h, walking: p.walking, pose: p.pose, dist: p.dist })); D.guests = D.A.slice(D.was.length).map((a, i) => ({ id: `Visitor ${i + 1}`, role: 'guest', x: a.x, z: a.z, h: a.h, y: 0, off: !!a.hid, dist: 0, walking: false, pose: null })); this.note(`Fire drill started with ${D.people} people`, 'info');
  },
  // Everyone walks back the way they came: the recording runs backwards.
  endDrill() { const D = this.drill; if (!D || D.back !== null || !D.over) return; this.lastDrill = { ...result(D), wait: D.wait, n0: (this.lastDrill?.n0 ?? 0) + 1 }; this.drills = [...(this.drills ?? []), result(D)].slice(-8); D.back = D.film.length - 1; this.note(`Fire drill over: ${D.people} people out in ${mmss(D.over)}`, 'info'); },
  stepDrill(dt) {
    const D = this.drill, P = [...this.people, ...D.guests]; if (D.back !== null) {
      this.t += dt * FAST / DISPLAY; D.back -= dt * FAST / (TICK * KEEP); if (D.back <= 0) { this.people.forEach((p, i) => { Object.assign(p, D.was[i]); p.y = 0; }); this.drill = null; return; }
      const i = Math.floor(D.back), k = D.back - i, A = D.film[i], B = D.film[Math.min(i + 1, D.film.length - 1)]; P.forEach((p, n) => { if (!D.A[n]) return; const o = n * 5, x = A[o] + (B[o] - A[o]) * k, z = A[o + 1] + (B[o + 1] - A[o + 1]) * k, m = Math.hypot(x - p.x, z - p.z); p.dist += m; p.walking = m > .004; p.x = x; p.z = z; p.y = A[o + 2] + (B[o + 2] - A[o + 2]) * k; p.h = p.walking ? wrap(A[o + 3] + Math.PI) : p.h; p.pose = null; if (n >= D.was.length) p.off = !!A[o + 4]; }); return;
    }
    if (!done(D)) { this.t += dt / DISPLAY; walk(D, dt, true); } const k = done(D) ? 1 : D.acc / TICK; P.forEach((p, n) => { const a = D.A[n]; if (!a) return; p.x = a.px + (a.x - a.px) * k; p.z = a.pz + (a.z - a.pz) * k; p.y = a.y; p.h = a.h; p.dist = a.dist; p.walking = a.v > .12; p.pose = null; if (n >= D.was.length) p.off = !!a.hid; });
  },
};
export const mmss = t => `${Math.floor(Math.round(t) / 60)}:${String(Math.round(t) % 60).padStart(2, '0')}`;
// For tests: may someone stand here?
export const free = (D, x, z) => { const c = cell(x, z), F = floor(D.extra); return c >= 0 && !F.no[c]; };
