// Things that go wrong on the floor: fallen boxes, a broken-down vehicle, a jammed belt. A closed aisle gets no new traffic, vehicles on their way
// to it are sent through another one, and a floor worker walks over to put it right. These are methods of Sim: import them through sim.js only.
import { Route, DIM, overlap } from './traffic.js';
import { SPOT } from './returns.js';
import { AISLES, PASS, between, keepClear, RACK_X, WEST, EAST, LANE, FACES, DISPLAY } from './sim.js';
const SOUTH = .15, WALK = 44.9, SIDE = -1.55, PACE = 1.9, MOUTH = 40.6; // painted walkways, the side of an aisle people keep to, walking speed, where an aisle meets the east lane
export const WORK = { boxes: 40, robot: 45, belt: 25 }, NOTICE = 90; // seconds to put it right, and until staff notice by themselves
export const CREW = [{ id: 'Worker 1', x: 6, z: 4, h: Math.PI }, { id: 'Worker 2', x: 47.6, z: -43.8, h: -Math.PI / 2 }];
const SCANNER = { x: -9, z: 6.95 }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), name = a => `${FACES[2 * a + 1]}/${FACES[2 * a + 2]}`;
// Walking along an aisle from a to b: stop beside the passage and take the whole crossing.
const past = (a, b, z) => !PASS || (a - PASS.x) * (b - PASS.x) >= 0 ? [] : [1, -1].map((k, i) => ({ x: PASS.x + k * 2 * Math.sign(a - PASS.x), z, cross: i > 0 })), clearOf = (x, m) => !PASS || Math.abs(x - PASS.x) > m; // nothing falls or breaks down on it
const inAisle = (v, a) => Math.abs(v.z - AISLES[a]) < 2.1 && v.x > RACK_X - 1.5 && v.x < EAST - 1.2;

export const incidents = {
  startCrew() { this.incidents = []; this.solved = []; this.incN = 0; this.risky = false; this.nextInc = Infinity; this.ir = this.seed * 7919 + 13; this.stops = []; this.retry = 0; this.crew = CREW.map((c, i) => ({ ...c, i, home: { x: c.x, z: c.z, h: c.h }, state: 'home', path: [], inc: null, wait: 0, dist: 0, walking: false, working: 0 })); },
  chance() { const r = this.r; this.r = this.ir; const x = this.rnd(); this.ir = this.r; this.r = r; return x; }, // separate from the shift's own chance, so an incident does not change which parcels arrive
  one(L) { return L[Math.floor(this.chance() * L.length)]; },
  closed() { return this.incidents.filter(q => q.aisle >= 0).map(q => q.aisle); },
  aisleName: name,
  incidentText(q) { return q.kind === 'belt' ? 'A parcel is jammed in the scanner' : q.kind === 'robot' ? `${this.fleet[q.veh].id} broke down in aisle ${name(q.aisle)}` : `Boxes fell in aisle ${name(q.aisle)}`; },
  setRisk(on, quiet) { if (on === this.risky) return; this.risky = on; this.nextInc = on ? this.t + 120 + this.chance() * 80 : Infinity; if (!quiet) this.note(on ? 'Random incidents turned on' : 'Random incidents turned off'); },

  // kind: boxes, robot or belt. id: a vehicle to break down. Returns the incident, or the vehicle that will stop in the next aisle, or null.
  incident(kind, id) {
    if (kind === 'belt') { if (this.jam) return null; this.jam = { t: this.t }; return this.open({ kind, aisle: -1, x: SCANNER.x - 1, z: 8 }); }
    if (kind === 'robot') {
      const v = id !== undefined ? this.fleet[id] : null; if (v && (v.kind === 'Drone' || v.down || v.act === 'charge')) return null; if (this.closed().length >= 3 || this.fleet.some(o => o.failing)) return null;
      const L = this.ground.filter(o => this.canStop(o) && (!v || v === o)); if (L.length) return this.breakDown(this.one(L));
      const w = v ?? this.ground.filter(o => !o.down && o.aim >= 0 && !this.closed().includes(o.aim)).sort((a, b) => b.x - a.x)[0]; if (!w) return null; w.failing = true; this.note(`${w.id} reports a motor fault and will stop in the next aisle`, 'warn', { veh: w.i }); return w;
    }
    const shut = this.closed(); if (shut.length >= 3) return null; const A = AISLES.map((_, a) => a).filter(a => a && !shut.includes(a) && !this.crew.some(c => inAisle(c, a)));
    while (A.length) { // somewhere no vehicle is, or is about to drive
      const a = A.splice(Math.floor(this.chance() * A.length), 1)[0], S = this.slots.filter(s => s.aisle === a && s.l > 0 && s.full && !s.busy && s.x > -8 && s.x < 32 && clearOf(s.x, 5.5));
      for (let n = 0; n < 12 && S.length; n++) {
        const s = this.one(S), box = { x: s.x, z: AISLES[a], h: 0 }; if (this.ground.some(v => this.over(v, box, 2, 2.2, .5))) continue;
        const boxes = []; for (let i = 0; i < 13; i++) { const top = i > 9; boxes.push({ x: s.x + (top ? (i - 11) * .55 : (i % 4 - 1.5) * .74 + (this.chance() - .5) * .3), z: AISLES[a] + (top ? 0 : (Math.floor(i / 4) - 1) * .88 + (this.chance() - .5) * .3), y: top ? .36 : 0, ry: this.chance() * 6.3, tip: this.chance() < .3 && !top ? 1 : 0, wait: this.chance() * .9, w: .56 + this.chance() * .16, h: .4 + this.chance() * .14, id: 'HN-' + (1000 + i * 7 + Math.floor(this.chance() * 900)) }); }
        return this.open({ kind, aisle: a, x: s.x, z: AISLES[a], slot: s.i, boxes });
      }
    }
    return null;
  },
  open(q) {
    Object.assign(q, { n: ++this.incN, t: this.t, state: 'open', asked: false, lost: 0, rerouted: [], done: 0, late: 0, late0: this.made.late, crew: null }); this.incidents.push(q); this.note(this.incidentText(q), 'alert', { inc: q.n }); this.retry = 0; return q;
  },
  over(v, box, f, w, extra = 0) { const D = DIM[v.kind], P = v.path; if (!P) return false; for (let i = v.a; i <= v.b; i++) if (overlap(P[i], D.f + extra, D.r + extra, D.w + .1, box, f, f, w)) return true; return false; }, // does the floor a vehicle has reserved touch this box?
  canStop(v) { // driving straight along an open aisle, with nothing started
    if (v.down || v.act || !v.path || v.kind === 'Drone' || !clearOf(v.x, 6) || v.x < -18 || v.x > 33 || Math.abs(wrap(v.h - Math.PI / 2)) > .01) return false; const a = AISLES.findIndex(z => Math.abs(z - v.z) < .05); if (a < 0 || this.closed().includes(a)) return false;
    for (let i = v.k; i <= v.b; i++) { const p = v.path[i]; if (p.g || p.hold || p.act || p.turn) return false; } return true;
  },
  breakDown(v) { v.failing = false; v.down = true; v.want = null; v.was0 = v.task; v.task = 'Broken down, waiting for a worker'; return this.open({ kind: 'robot', veh: v.i, aisle: AISLES.findIndex(z => Math.abs(z - v.z) < .05), x: v.path[v.b].x - DIM[v.kind].axle, z: v.z }); }, // x: where it will have rolled to
  send(n) { const q = this.incidents.find(q => q.n === n); if (!q || q.asked) return false; q.asked = this.t || true; this.assign(); this.note(q.crew === null ? `${this.incidentText(q)}: next free worker will go` : `${this.crew[q.crew].id} is on the way to ${q.kind === 'belt' ? 'the scanner' : `aisle ${name(q.aisle)}`}`); return true; },

  // ---- people
  walkTo(c, x, z) { const P = []; if (c.x < WALK - .5) P.push({ x: c.x, z: SOUTH }); if (x >= WALK - .5) { if (c.x < WALK - .5) P.push({ x: WALK, z: SOUTH }); else P.push({ x: WALK, z: c.z }); P.push({ x: WALK, z }, { x, z }); } else { if (c.x >= WALK - .5) P.push({ x: WALK, z: c.z }, { x: WALK, z: SOUTH }); P.push({ x, z: SOUTH }, { x, z }); } return P; },
  // Two workers meeting on a walkway each keep to their right. How far to the side, in x and z.
  aside(c) {
    if (this.drill) return [0, 0];
    const o = c.home && this.crew.find(o => o !== c); if (!o || !c.walking) return [0, 0]; const d = Math.hypot(o.x - c.x, o.z - c.z), t = Math.max(0, Math.min(1, (2.2 - d) / 1.4)), k = t * t * (3 - 2 * t);
    return o.walking ? [-Math.cos(c.h) * .27 * k, Math.sin(c.h) * .27 * k] : c.x > WALK - .5 ? [.5 * k, 0] : [-Math.cos(c.h) * .5 * k, Math.sin(c.h) * .5 * k];
  },
  way(c, P) { let d = 0, a = c; for (const b of P) if (b.x !== undefined) { d += Math.hypot(b.x - a.x, b.z - a.z); a = b; } return d; },
  toIncident(c, q) { if (q.kind === 'belt') return [...this.walkTo(c, SCANNER.x, SCANNER.z), { work: q.n }]; const z = AISLES[q.aisle] + SIDE, at = q.x + (q.kind === 'boxes' ? 2.1 : this.fleet[q.veh].kind === 'Robot' ? 1.3 : 2.9); return [...this.walkTo(c, WALK, z), { clear: q.n }, { x: MOUTH, z, cross: true }, ...past(MOUTH, at + 1, z), { x: at + 1, z }, { x: at, z: AISLES[q.aisle] }, { work: q.n }]; },
  goHome(c, z) { const h = c.home; if (c.z > SOUTH - .5 || c.x > WALK - .5) { c.path = this.walkTo(c, h.x, h.z); return; } c.path = [{ x: c.x + 1.4, z }, { finish: c.inc }, ...past(c.x + 1.4, MOUTH, z), { x: MOUTH, z }, { x: WALK, z, cross: true }]; const from = { x: WALK, z }; c.path.push(...this.walkTo(from, h.x, h.z)); },
  assign() {
    const Q = this.incidents.filter(q => q.asked && q.crew === null).sort((a, b) => a.asked - b.asked);
    for (const q of Q) { const F = this.crew.filter(c => c.inc === null && (c.x > WALK - .5 || c.z > SOUTH - .5)); if (!F.length) return; const c = F.map(c => ({ c, d: this.way(c, this.toIncident(c, q)) })).sort((a, b) => a.d - b.d)[0].c; c.inc = q.n; q.crew = c.i; q.state = 'coming'; c.state = 'going'; c.path = this.toIncident(c, q); c.wait = 0; c.claim = null; if (q.kind === 'robot') this.fleet[q.veh].task = `Broken down, ${c.id} is coming`; }
  },
  // Displayed minutes until it is put right, if nothing holds the worker up.
  minutes(q) { const c = this.crew[q.crew]; return c ? Math.max(1, Math.round((this.way(c, c.path.slice(0, c.path.findIndex(p => p.work) + 1)) / PACE + WORK[q.kind] - q.done) * DISPLAY / 60)) : null; },
  walk(c, dt) {
    const p = c.path[0]; c.walking = false; if (!p) { if (c.state === 'back') { c.state = 'home'; c.h = c.home.h; } return; } const q = c.inc !== null && this.incidents.find(q => q.n === c.inc);
    if (p.work) { c.state = 'working'; if (!q) { c.path = []; c.inc = null; c.state = 'back'; this.goHome(c); return; } q.state = 'work'; q.done += dt; c.h = q.kind === 'belt' ? 0 : -Math.PI / 2; if (q.kind === 'robot' && this.fleet[q.veh].task[0] === 'B') this.fleet[q.veh].task = 'Being repaired by ' + c.id; if (q.done < WORK[q.kind]) return; c.state = 'back'; if (q.kind === 'belt') { this.finish(q); c.inc = null; } this.goHome(c, AISLES[q.aisle] + SIDE); return; }
    if (p.clear) { if (q && this.ground.some(v => v.i !== q.veh && inAisle(v, q.aisle) && v.x > q.x)) return; c.path.shift(); return; }
    if (p.finish) { if (q) this.finish(q); c.path.shift(); return; }
    if (p.cross && !c.claim) { // the east lane: take the whole crossing or wait beside it. After 10 s vehicles let the worker go first.
      const box = { x: (c.x + p.x) / 2, z: p.z, h: 0 }, w = Math.abs(p.x - c.x) / 2 + .3, busy = this.ground.filter(v => this.over(v, box, .5, w, .15)); c.wait += dt;
      if (busy.length && !(c.wait > 60 && busy.every(v => v.u < .02))) { c.ask = c.wait > 10 ? { ...box, id: c.id, f: .5, r: .5, w, pass: busy.map(v => v.i) } : null; return; } c.claim = { ...box, id: c.id, f: .5, r: .5, w }; c.ask = null; c.wait = 0;
    }
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = Math.min(d, PACE * dt); if (d > .01) {
      if (!c.claim && c.x < WALK - .5 && c.z < SOUTH - .5 && !q) { const k = Math.min(d, .5), box = { x: c.x + dx / d * k, z: c.z + dz / d * k, h: 0 }; if (this.ground.some(v => !v.down && this.over(v, box, .3, .3, .1))) return; }
      c.x += dx / d * m; c.z += dz / d * m; c.dist += m; c.walking = true; const turn = wrap(Math.atan2(dx, dz) - c.h); c.h = wrap(c.h + Math.sign(turn) * Math.min(Math.abs(turn), 6 * dt));
    }
    if (d - m < .01) { c.path.shift(); c.claim = null; }
  },
  finish(q) {
    this.incidents.splice(this.incidents.indexOf(q), 1); for (const c of this.crew) if (c.inc === q.n) c.inc = null; q.late = this.lateNow() - q.late0; q.end = this.t; const min = Math.max(1, Math.round((this.t - q.t) * DISPLAY / 60)); if (q.kind === 'belt') this.jam = null;
    if (q.kind === 'robot') { const v = this.fleet[q.veh]; v.down = false; v.task = v.was0; v.idle = 0; } delete q.boxes; q.rerouted = q.rerouted.length; this.solved.push(q); if (this.solved.length > 80) this.solved.shift();
    this.note(q.kind === 'belt' ? `Scanner cleared after ${min} min` : q.kind === 'robot' ? `${this.fleet[q.veh].id} repaired, aisle ${name(q.aisle)} open after ${min} min` : `Aisle ${name(q.aisle)} cleared and open after ${min} min`, 'good');
  },
  lateNow() { let n = this.made.late; for (const p of this.parcels.values()) if (p.state === 'belt' && p.promise < this.t) n++; return n; },

  // ---- traffic
  stepIncidents(dt) {
    if (this.t > this.nextInc) { this.nextInc = this.t + 200 + this.chance() * 160; if (!this.incidents.length) { const k = this.one(['boxes', 'boxes', 'robot', 'robot', 'belt']); this.incident(k); } }
    for (const v of this.ground) if (v.failing && (v.act === 'charge' ? !(v.failing = false) : this.canStop(v))) this.breakDown(v);
    if (!this.incidents.length && this.crew.every(c => c.state === 'home')) { if (this.stops.length) this.stops = []; return; }
    for (const q of [...this.incidents]) {
      if (!q.asked && this.t - q.t > NOTICE) { this.note(`Staff noticed: ${this.incidentText(q)[0].toLowerCase() === 'a' ? 'the scanner is jammed' : this.incidentText(q)}`); this.send(q.n); }
      if (q.aisle >= 0) { if (q.veh !== undefined && this.ground.length) q.lost += dt; for (const v of this.ground) if (!v.down && !v.act && v.idle > .6 && inAisle(v, q.aisle) && v.x < q.x) q.lost += dt; }
    }
    this.assign(); for (const c of this.crew) this.walk(c, dt);
    this.stops = this.incidents.filter(q => q.kind === 'boxes').map(q => ({ id: 'the fallen boxes', x: q.x, z: q.z, h: 0, f: 1.7, r: 1.7, w: 1.75 })); for (const c of this.crew) { if (c.claim) this.stops.push(c.claim); else if (c.x < WALK - .5 && c.z < SOUTH - .5) this.stops.push({ id: c.id, x: c.x, z: c.z, h: 0, f: .3, r: .3, w: .3 }); if (c.ask) this.stops.push(c.ask); }
    if ((this.retry -= dt) <= 0) { this.retry = .5; const shut = this.closed(); if (shut.length) for (const v of this.ground) if (!v.down) this.reroute(v, shut); }
  },
  // Give a vehicle that is heading for a closed aisle a new way, from the last point where it can still choose. The west lane runs north, so only aisles further on will do.
  reroute(v, shut) {
    const P = v.path; if (!P) return false; let e = -1; for (let i = v.b + 1; i < P.length; i++) { const p = P[i]; if (p.x > WEST + 1.5 && p.x < WEST + 3 && shut.some(a => Math.abs(p.z - AISLES[a]) < .05)) { e = i; break; } } if (e < 0) return false;
    const north = p => Math.abs(p.x - WEST) < .01 && Math.abs(wrap(p.h - Math.PI)) < .01 && !p.act && !p.g && !p.turn, was = AISLES.findIndex(z => Math.abs(P[e].z - z) < .05); let hi = e; while (hi > v.b && !north(P[hi])) hi--; if (!north(P[hi])) return false; let lo = hi; while (lo > v.b && north(P[lo - 1])) lo--; let c = lo; while (c <= hi && P[c].hold) c++; if (c > hi) return false;
    const lift = v.kind === 'Forklift', r = lift ? 2 : 1, busy = a => this.fleet.filter(o => o !== v && o.aim === a).length, can = AISLES.map((_, a) => a).filter(a => !shut.includes(a) && AISLES[a] < P[c].z - r - .3).sort((a, b) => busy(a) - busy(b)); if (!can.length) return false;
    const jobs = P.slice(c + 1).filter(p => p.act === 'put' || p.act === 'take'), take = jobs.find(p => p.act === 'take'), put = jobs.find(p => p.act === 'put'), S = p => this.slots[p.slot.i], free = s => can.includes(s.aisle) && !s.busy && !s.off, reach = s => s.l === 0 && s.x > -23 && s.x < 38, pick = L => L.length ? this.one(L) : null, load = s => this.fleet.filter(o => o !== v && o.aim === s.aisle).length, calm = L => { const m = Math.min(...L.map(load)); return L.filter(s => load(s) === m); };
    const fetch = P.slice(c + 1).some(p => p.act === 'fetch'), by = fetch ? can.filter(q => AISLES[q] < SPOT.z - 2.4)[0] : null; if (by === undefined) return false; // on its way to the returns area first
    let a = can[0], A = null, B = null;
    if (lift && take) { const s = S(take); if (s.wrong === undefined) return false; this.moves.unshift(s.i); v.task = 'Going around, the aisle is closed'; }
    else if (put) { const s = S(put), L = fetch && !shut.includes(s.aisle) ? [s] : this.slots.filter(q => free(q) && !q.full && (lift || (reach(q) && q.x < 28 && ((!v.bring && !fetch) || q.f % 2)))); A = pick(calm(L.filter(q => q.cat === s.cat))) ?? pick(calm(L)); if (!A) return false; a = A.aisle; s.busy = false; A.busy = true; for (const q of this.slots) if (q.wrong === s.i) q.wrong = A.i; }
    if (!lift && take) { B = pick(this.slots.filter(q => free(q) && q.full && reach(q) && q.wrong === undefined && (A ? q.aisle === a && q.x > A.x + between(a) : true)).filter((q, _, L) => A || load(q) === Math.min(...L.map(load)))); if (B) { B.busy = true; a = B.aisle; } S(take).busy = false; }
    const R = Object.create(Route.prototype), at = P[c]; Object.assign(R, { kind: v.kind, D: DIM[v.kind], x: at.x, z: at.z, h: at.h, s: at.s, P: P.slice(0, c + 1).map(p => ({ ...p })), todo: [], group: 0, groups: P.reduce((m, p) => Math.max(m, p.g || 0), 0) }); R.push(0, 1, {}); const T = this.tools(R, lift);
    if (fetch) { R.to(WEST, AISLES[by], r); T.out(by, 1e3); this.fetchStop(R); T.west(); }
    R.to(WEST, AISLES[a], r); if (lift) { if (A) T.serve(A, 'put'); } else { if (A) T.beside(A, 'put'); if (B) T.beside(B, 'take'); } T.out(a, (B ?? A)?.x); if (B) T.home().act('drop'); else T.on();
    v.path = keepClear(R.done(), v.kind); v.want = null; v.aim = by ?? a; v.plan = (fetch ? [B, A] : [A, B]).filter(Boolean); v.detour = this.t; if (fetch) v.task = 'Going around to the returns area'; else if (A) v.task = `Going around to ${A.id}`; else if (B) v.task = `Going around to ${B.id}`; const q = this.incidents.find(q => q.aisle === was); if (q && !q.rerouted.includes(v.i)) q.rerouted.push(v.i); return true;
  },
};
