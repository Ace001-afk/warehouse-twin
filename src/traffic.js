// How ground vehicles drive. A route is a list of poses 10 cm apart. A vehicle may only move onto floor it has reserved,
// and floor can only be reserved while no other vehicle's reservation overlaps it, so vehicles cannot pass through each other.
// Poses are for the point a vehicle turns about: the front axle of a forklift (it steers with its rear wheels), the middle of a robot.
export const DIM = { Forklift: { f: 1.74, r: 1.65, w: .6, axle: .46 }, Robot: { f: .68, r: .68, w: .5, axle: 0 } }; // metres ahead of, behind and beside that point
export const ACC = 1.5; // metres a second squared, for speeding up and braking
const DS = .1, GAP = .6, SIDE = .15, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Route {
  constructor(v) { this.kind = v.kind; this.D = DIM[v.kind]; this.x = v.x + Math.sin(v.h) * this.D.axle; this.z = v.z + Math.cos(v.h) * this.D.axle; this.h = v.h; this.s = 0; this.P = []; this.todo = []; this.group = 0; this.groups = 0; this.push(0, 1, {}); }
  push(ds, lim, o) { this.s += ds; this.P.push({ x: this.x, z: this.z, h: this.h, s: this.s, lim, g: this.group, hold: this.group > 0, ...o }); }
  // Straight on for d metres, negative to reverse.
  drive(d, lim = 2.4) { const n = Math.max(1, Math.round(Math.abs(d) / DS)), e = d / n; if (Math.abs(d) < 1e-6) return this; for (let i = 0; i < n; i++) { this.x += Math.sin(this.h) * e; this.z += Math.cos(this.h) * e; this.push(Math.abs(e), lim, { rev: d < 0 }); } return this; }
  // Turn on the spot to a heading.
  pivot(h) { const d = wrap(h - this.h), n = Math.round(Math.abs(d) / .05); for (let i = 0; i < n; i++) { this.h += d / n; this.push(Math.abs(d) / n * 1.1, 1.2, { turn: Math.sign(d) }); } this.h = h; if (n) this.P[this.P.length - 1].h = h; return this; }
  // Queue a corner. r: turning radius. merge: joins a lane others drive through, so never stop half-way (a number holds back that much further).
  to(x, z, r = 0, merge = false) { this.todo.push({ x, z, r, merge }); return this; }
  flush() {
    const T = this.todo; this.todo = [];
    T.forEach((p, i) => {
      const dx = p.x - this.x, dz = p.z - this.z, l = Math.hypot(dx, dz); if (l < 1e-6) return; const h = Math.atan2(dx, dz); if (Math.abs(wrap(h - this.h)) > .01) this.pivot(h); this.h = h;
      const n = T[i + 1], r = n ? p.r : 0; this.drive(l - r); if (!n || !r) return;
      const from = this.s - Math.max(.1, this.D.f + GAP + .8 - r) - (p.merge === true ? 0 : p.merge), a = wrap(Math.atan2(n.x - p.x, n.z - p.z) - this.h), k = Math.ceil(Math.abs(a) * r / DS), h0 = this.h, side = Math.sign(a), cx = this.x + Math.sin(h0 + side * Math.PI / 2) * r, cz = this.z + Math.cos(h0 + side * Math.PI / 2) * r, first = this.P.length;
      for (let q = 1; q <= k; q++) { this.h = h0 + a * q / k; this.x = cx - Math.sin(this.h + side * Math.PI / 2) * r; this.z = cz - Math.cos(this.h + side * Math.PI / 2) * r; this.push(Math.abs(a) * r / k, 1.4, {}); }
      if (p.merge) for (let q = this.P.length - 2; q >= 0 && (q >= first || this.P[q].s > from); q--) this.P[q].hold = true;
    });
    return this;
  }
  // Move sideways by d metres (positive: to the left of travel) while driving l metres forward.
  shift(d, l, merge) { this.flush(); const h = this.h, x = this.x, z = this.z, n = Math.round(l / DS), sx = Math.sin(h), sz = Math.cos(h); for (let i = 1; i <= n; i++) { const t = i / n, y = d * t * t * (3 - 2 * t); this.h = h + Math.atan(d * 6 * t * (1 - t) / l); this.x = x + sx * l * t + sz * y; this.z = z + sz * l * t - sx * y; this.push(DS, 1.4, { hold: merge && i < n }); } this.h = h; return this; }
  act(act, slot) { this.flush(); Object.assign(this.P[this.P.length - 1], { act, slot }); this.push(0, 1, {}); return this; }
  // Everything added by f is reserved in one go and kept until it is finished.
  lock(f) { this.flush(); this.group = ++this.groups; f(this); this.flush(); this.group = 0; this.push(0, 1, {}); return this; }
  done() { this.flush(); const P = this.P; P[P.length - 1].cap = .12; for (let i = P.length - 2; i >= 0; i--) P[i].cap = Math.min(P[i].lim, P[i].act || !P[i].turn !== !P[i + 1].turn ? .12 : Math.sqrt(P[i + 1].cap ** 2 + 2 * ACC * (P[i + 1].s - P[i].s))); return P; }
}

// Do two footprints overlap? a and b: pose plus metres ahead, behind, beside.
export function overlap(a, af, ar, aw, b, bf, br, bw) {
  const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > (Math.max(af, ar) + aw + Math.max(bf, br) + bw) ** 2) return false;
  const as = Math.sin(a.h), ac = Math.cos(a.h), bs = Math.sin(b.h), bc = Math.cos(b.h), am = (af - ar) / 2, al = (af + ar) / 2, bm = (bf - br) / 2, bl = (bf + br) / 2, X = dx + bs * bm - as * am, Z = dz + bc * bm - ac * am, c = Math.abs(as * bs + ac * bc), s = Math.abs(as * bc - ac * bs);
  return Math.abs(X * as + Z * ac) < al + bl * c + bw * s && Math.abs(X * ac - Z * as) < aw + bl * s + bw * c && Math.abs(X * bs + Z * bc) < bl + al * c + aw * s && Math.abs(X * bc - Z * bs) < bw + al * s + aw * c;
}

export function setRoute(v, P) { v.path = P; v.k = v.a = v.b = 0; v.s = 0; v.u = 0; v.want = null; v.idle = 0; }
export const arrived = v => !v.path || v.k >= v.path.length - 1;
export const ahead = (v, act) => { for (let i = v.k; v.path && i < v.path.length; i++) if (v.path[i].act === act) return v.path[i].s - v.s; return -1; };

// Is vehicle v at pose p, with its safety distance, too close to vehicle o at pose q?
const near = (v, p, o, q) => { const D = DIM[v.kind], E = DIM[o.kind]; return overlap(p, D.f + (p.rev ? SIDE : GAP), D.r + (p.rev ? GAP : SIDE), D.w + SIDE, q, E.f + .06, E.r + .06, E.w + .05); };

function free(v, i, j, all, stops) {
  const D = DIM[v.kind]; for (const o of stops) if (!o.pass?.includes(v.i)) for (let n = i; n <= j; n++) { const p = v.path[n]; if (overlap(p, D.f + (p.rev ? SIDE : GAP), D.r + (p.rev ? GAP : SIDE), D.w + SIDE, o, o.f, o.r, o.w)) { v.by = o; return false; } } // people, and things lying on the floor
  const P = v.path; let first = null; for (const o of all) if (o.want && (!first || o.idle > first.idle)) first = o;
  for (const o of all) {
    if (o === v || !o.path) continue; const Q = o.path; if (Math.hypot(o.x - v.x, o.z - v.z) > 26) continue;
    if (o === first) { // let the one who has waited longest go first, unless already in their way
      const inWay = p => { for (let m = o.want[0]; m <= o.want[1]; m++) if (near(o, Q[m], v, p)) return true; return false; }; let mine = false; for (let n = v.a; n <= v.b && !mine; n++) mine = inWay(P[n]);
      if (!mine) for (let n = i; n <= j; n++) if (inWay(P[n])) { v.by = o; return false; }
    }
    for (let n = i; n <= j; n++) for (let m = o.a; m <= o.b; m = m === o.b ? m + 1 : Math.min(m + 2, o.b)) if (near(v, P[n], o, Q[m])) { v.by = o; return false; }
  }
  v.by = null; return true;
}

// Steering angle of a forklift's rear axle, for the stretch of path it is on or about to start. 90 degrees: turning on the spot.
const BASE = 1.12, RATE = 2.6; // metres between the axles, radians a second
export function steering(v, dt) {
  const P = v.path; if (!P || v.kind !== 'Forklift') return true; const at = s => { let i = v.k; while (i < P.length - 2 && P[i + 1].s <= s + 1e-6) i++; return i; };
  let i = at(v.s), j = at(v.s + v.u * .25); if (!P[i + 1]) return true; if (!P[i + 1].turn && !P[j + 1].turn) i = j;
  const p = P[i], q = P[i + 1], ds = q.s - p.s, want = q.turn ? -Math.PI / 2 * q.turn : ds > 1e-6 ? -Math.atan(BASE * wrap(q.h - p.h) / ds * (q.rev ? -1 : 1)) : 0, d = want - v.steer;
  v.steer += Math.sign(d) * Math.min(Math.abs(d), RATE * dt); return Math.abs(want - v.steer) < (q.turn ? .02 : v.u < .15 ? .05 : 9);
}

// Advance one vehicle. Returns the action to start when it reaches one.
// top: the most it may drive right now, reached by braking and never by a sudden drop.
export function advance(v, dt, all, stops = [], top = Infinity) {
  const P = v.path, last = P.length - 1, need = v.s + v.u * v.u / (2 * ACC) + .7;
  while (!v.down && v.b < last && P[v.b].s < need) { if (/charge|drop|back|stage/.test(P[v.b].act) && v.k < v.b) break; /* leave the way out to others until the job is done; beside a rack it must stay reserved */ let e = v.b + 1; while (e < last && P[e].hold) e++; if (!free(v, v.b + 1, e, all, stops)) { if (v.by.down || !v.by.path) v.want = null; else if (v.idle > 8 && P[v.b + 1].hold) v.want = [v.b + 1, e]; break; } v.b = e; v.want = null; }
  const room = P[v.b].s - v.s, cap = Math.min(P[v.k].cap, Math.sqrt(2 * ACC * Math.max(0, room))); v.u = Math.min(cap, v.u > top ? Math.max(top, v.u - ACC * dt) : Math.min(top, v.u + ACC * dt)); if (room < .004) v.u = 0; v.idle = v.u > .02 ? 0 : v.idle + dt;
  if (!steering(v, dt)) { v.u = v.v = 0; v.turning = false; return null; } // stand still until the wheels point the right way
  let s = room < .004 ? P[v.b].s : Math.min(v.s + Math.max(v.u, .1) * dt, P[v.b].s), hit = null;
  while (v.k < v.b && P[v.k + 1].s <= s + 1e-9) { v.k++; if (P[v.k].act) { hit = P[v.k]; s = hit.s; break; } }
  v.s = s; const p = P[v.k], q = P[Math.min(v.k + 1, last)], t = q.s > p.s ? (s - p.s) / (q.s - p.s) : 0, D = DIM[v.kind];
  v.h = wrap(p.h + wrap(q.h - p.h) * t); v.x = p.x + (q.x - p.x) * t - Math.sin(v.h) * D.axle; v.z = p.z + (q.z - p.z) * t - Math.cos(v.h) * D.axle; v.v = q.turn ? 0 : v.u; v.rev = !!q.rev; v.turning = !!q.turn && v.u > 0;
  v.a = v.k; if (p.g || q.g) { const g = q.g || p.g; while (v.a > 0 && P[v.a - 1].g === g) v.a--; }
  v.base = p.g || q.g ? P[v.a].h : v.h; // heading for a following camera: steady while the vehicle works at one spot
  return hit;
}
