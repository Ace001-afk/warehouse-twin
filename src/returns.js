// The returns area: parcels that customers send back. A truck brings them to the east door, checkers open each one, and it goes to a pallet for the
// racks, to the maker or to recycling. A robot takes the full pallet to an empty location. Methods of Sim: import them through sim.js only.
// Off for imported days, which have no returns in them, and for planning runs about something else. Chance here depends only on the parcel's number.
import { AISLES, EAST, FEED_ON, LANE, U_ROAD, WEST, between, truckPose, DOCK_Z } from './sim.js';
export const BELT = { z: -17, x0: 59.5, x1: 50.5, y: .86, gap: 1, speed: 1.1 }, BENCH = [51.3, 54.1, 56.9], STAND = -18.3, DESK = { z: -19.25, y: .93 }, DOOR_X = 60.9, STACK = 12;
export const MAKER = { x: 46.4, z: -20.7 }, BIN = { x: 48.1, z: -20.7 }, SPOT = { x: 46.35, fill: 48.05, z: -17.8 }; // a pallet is filled at SPOT.fill and rolls on to SPOT.x, beside the east lane. SPOT.z: as far as possible from where aisles join that lane
export function placeSpot() { let best = -9; for (let z = -17.8, i = 0; i < 34; i++, z = -17.8 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .1) { if (z < -18.2 || z > -15.8) continue; const d = Math.min(3, ...AISLES.map(a => Math.abs(a - z))); if (d > best + .001) { best = d; SPOT.z = +z.toFixed(2); } } }
export const REASONS = ['Changed mind', 'Wrong size', 'Ordered twice', 'Not as described', 'Damaged on the way', 'Does not work', 'Wrong item sent'];
export const ENDS = { shelf: 'Back on the shelf', maker: 'Sent to the maker', recycle: 'Recycled' };
const EVERY = 400, CHECK = 24, WAIT = 450, HALF = Math.PI / 2; // EVERY: seconds between trucks. WAIT: when waiting parcels become an alert
const roll = (seed, n, k) => { let t = Math.imul(seed * 7919 + n * 104729 + k * 1299721 | 0, 1597334677) + 0x6D2B79F5 | 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Where the truck is: like the trucks at the docks, turned a quarter, with its own road behind the building.
export const backPose = u => { const p = truckPose(0, u); return { x: DOOR_X + p.z - DOCK_Z, z: BELT.z + p.x, ry: HALF - p.ry }; };
export const stackAt = i => ({ x: SPOT.fill + (i % 2 ? .27 : -.27), z: SPOT.z + (Math.floor(i / 2) % 3 - 1) * .37, y: .16 + Math.floor(i / 6) * .34 });

export const returns = {
  startReturns() {
    const p = this.plans; this.back = null; if (FEED_ON() || p.returns === false || p.team || p.demand || p.halt || !p.robots) return;
    this.back = { n: 0, trucks: 0, checkers: 2, rush: false, truck: { state: 'docked', u: 0, v: 0, left: [], since: 0, timer: 1, due: EVERY }, belt: [], items: [], pallet: null, out: null, pallets: 0, sum: { in: 0, checked: 0, wait: 0, shelf: 0, maker: 0, recycle: 0, repacked: 0, stored: 0, home: 0, why: REASONS.map(() => 0) } }; this.fillTruck();
    BENCH.forEach((x, i) => this.staff.push({ i: this.staff.length, n: 0, busy: 0, rest: 0, dist: 0, walking: false, pose: null, id: `Returns checker ${i + 1}`, role: 'back', bench: i, x, z: STAND, h: 0, base: Math.PI, phase: 'idle', on: null, left: 0, via: 0, off: i >= 2 }));
  },
  fillTruck() {
    const B = this.back, k = ++B.trucks, S = this.seed, many = Math.round((13 + roll(S, k, 1) * 6) * (B.rush ? 2.2 : 1)), cat = [0, 1, 2, 3, 4, 4, 5, 7][Math.floor(roll(S, k, 2) * 8)]; B.truck.id = 'RT-' + String(k).padStart(2, '0'); // carriers bring back one department at a time; food is not taken back
    for (let i = 0; i < many; i++) {
      const n = ++B.n, r = q => roll(S, 1000 + n, q), a = r(1), size = cat === 4 ? .34 : 0, why = a < size ? 1 : a < size + (1 - size) * .32 ? 0 : a < size + (1 - size) * .42 ? 2 : a < size + (1 - size) * .60 ? 3 : a < size + (1 - size) * .78 ? 4 : a < size + (1 - size) * .92 ? 5 : 6, e = r(2);
      const end = why === 4 ? e < .4 ? 'recycle' : e < .7 ? 'maker' : 'shelf' : why === 5 ? e < .75 ? 'maker' : 'recycle' : e < .03 ? 'recycle' : 'shelf', repack = end === 'shelf' && (why === 4 || r(3) < .17), mailer = r(4) < .25;
      B.truck.left.push({ id: 'RET-' + (300 + n), type: mailer ? 'Mailer' : 'Carton', load: cat + 8 * Math.floor(r(5) * 65536), kg: +(.3 + r(6) * 7).toFixed(1), w: .5 + r(7) * .1, h: (.32 + r(8) * .16) * (mailer ? .55 : 1), d: .5 + r(9) * .1, why, end, repack, work: CHECK * (.7 + r(10) * .6) * (repack ? 1.6 : 1), at: 'truck', s: 0, x: 0, y: 0, z: 0, ry: 0, events: [] });
    }
  },
  setCheckers(n) { const B = this.back; if (!B || n === B.checkers || !(n >= 1 && n <= BENCH.length)) return; B.checkers = n; this.note(`${n} ${n > 1 ? 'people check' : 'person checks'} returns now`); },
  setRush(on) { const B = this.back; if (!B || on === B.rush) return; B.rush = on; this.note(on ? 'Returns rush: the next trucks carry twice as many' : 'Returns back to normal'); },
  // How many wait for a check: still in the truck, or on the belt.
  returnsWaiting() { const B = this.back; return B ? (B.truck.state === 'docked' ? B.truck.left.length : 0) + B.belt.length : 0; },
  returnWhere(q) { return { belt: 'On the returns belt', bench: 'Being checked', carry: 'Being sorted', pallet: 'On the pallet for the racks', robot: 'A robot is taking it back', done: q.slot === undefined ? ENDS[q.end] : `Back on the shelf in ${this.slots[q.slot].id}` }[q.at]; },
  returnFault() { const B = this.back, T = B?.truck; if (!B || T.state !== 'docked' || this.t - T.since < WAIT || !T.left.length) return null; return { sev: 'risk', t: T.since, text: `Returns are piling up: ${this.returnsWaiting()} waiting for a check`, sel: { ret: 'area' }, act: B.checkers < BENCH.length ? 'back' : null }; },

  stepReturns(dt) {
    const B = this.back; if (!B) return; const T = B.truck, L = B.belt;
    if (T.state === 'docked') {
      T.timer -= dt; if (T.left.length) { if (T.timer <= 0 && (!L.length || L[L.length - 1].s > BELT.gap)) { const q = T.left.shift(); q.at = 'belt'; q.s = 0; q.born = this.t; q.events.push([this.t, 'Unloaded from ' + T.id]); L.push(q); B.items.push(q); B.sum.in++; B.sum.why[q.why]++; T.timer = 1.4; if (!T.left.length) T.timer = 8; } }
      else if (T.timer <= 0) { T.state = 'leaving'; T.v = 0; }
    } else if (T.state === 'leaving') { // gives way to trucks on the main road
      const busy = T.u > 45 && T.u < U_ROAD + 45 && this.trucks.some(k => k.state === 'leaving' && (x => x > 30 && x < 116)(this.pose(k).x)), room = busy ? U_ROAD + 45 - T.u : 1e9; T.v = Math.min(T.u < U_ROAD ? 8 : 13, T.v + 3 * dt, Math.sqrt(6 * Math.max(0, room))); T.u += T.v * dt; if (T.u > U_ROAD + 190) T.state = 'away';
    } else if (T.state === 'away') { if (this.t > T.due - 22) { T.due = Math.max(T.due, this.t) + EVERY; this.fillTruck(); T.state = 'arriving'; T.back = false; T.u = -170; } }
    else if (!T.back) { T.v = Math.max(1.5, Math.min(14, Math.sqrt(-8 * T.u + 1))); T.u += T.v * dt; if (T.u >= 0) { T.back = true; T.u = U_ROAD; } }
    else { T.v = Math.min(6, Math.sqrt(4 * T.u) + .4); T.u -= T.v * dt; if (T.u <= 0) { T.u = 0; T.state = 'docked'; T.since = this.t; T.timer = 3; this.note(`${T.id} brought ${T.left.length} returns`, 'info', { ret: 'area' }); } }
    let ahead = Infinity; for (const q of L) { q.s = Math.max(q.s, Math.min(q.s + BELT.speed * dt, BELT.x0 - BELT.x1, ahead - BELT.gap)); ahead = q.s; q.x = BELT.x0 - q.s; q.z = BELT.z; q.y = BELT.y; }
    const P = B.pallet; if (P && !P.ready && P.items.length && !P.coming && (P.items.length >= STACK || this.t - P.since > 360)) this.closePallet();
    if (B.pallet?.ready && !B.out) { B.out = B.pallet; B.pallet = null; B.out.x = SPOT.fill; } const O = B.out; if (O && O.x > SPOT.x) { const d = Math.min(O.x - SPOT.x, .5 * dt); O.x -= d; for (const id of O.items) { const q = B.items.find(q => q.id === id); if (q) q.x -= d; } }
    for (const p of this.staff) if (p.role === 'back') this.stepChecker(p, dt);
    if (B.items.length > 90) { const i = B.items.findIndex(q => q.at === 'done'); if (i >= 0) B.items.splice(i, 1); }
  },
  closePallet() { const P = this.back.pallet; P.ready = true; P.t = this.t; this.note(`${P.items.length} returned items are ready to go back to the racks`, 'info', { ret: 'area' }); },
  stepChecker(p, dt) {
    const B = this.back, x = BENCH[p.bench], q = p.on && B.items.find(q => q.id === p.on), hold = f => { q.x = p.x + Math.sin(p.h) * f; q.z = p.z + Math.cos(p.h) * f; q.y = .92; q.ry = p.h; };
    if (p.phase === 'idle') {
      p.off = p.bench >= B.checkers; if (p.off) { p.pose = null; p.walking = false; return; } this.go(p, x, STAND, 0, dt); p.pose = null; if (p.walking) return;
      const i = B.belt.findIndex(q => Math.abs(q.x - x) < .55 && q.s > .8); if (i < 0) return; const n = B.belt.splice(i, 1)[0]; n.at = 'bench'; p.on = n.id; p.phase = 'check'; p.left = n.work; B.sum.wait += this.t - n.born; return;
    }
    if (p.phase === 'check') {
      const there = this.go(p, x, STAND, Math.PI, dt); if (!there) { hold(.5); return; } q.x = x; q.z = DESK.z; q.y = DESK.y; q.ry = 0; p.pose = 'desk'; if ((p.left -= dt) > 0) return;
      if (q.end === 'shelf') { let P = B.pallet; if (P && !P.ready && (P.cat !== q.load % 8 || P.items.length + P.coming >= STACK)) { if (!P.coming) this.closePallet(); return; } if (P?.ready) return; P = B.pallet ??= { cat: q.load % 8, load: q.load, items: [], coming: 0, since: this.t, ready: false, by: null }; P.coming++; }
      B.sum.checked++; p.n++; if (q.repack) B.sum.repacked++; q.events.push([this.t, `Checked: ${q.end === 'shelf' ? q.repack ? 'repacked, good to sell' : 'as new' : q.end === 'maker' ? 'faulty, for the maker' : 'cannot be sold'}`]); q.at = 'carry'; p.phase = 'carry'; p.via = 0; return;
    }
    const to = p.phase === 'carry' ? q.end === 'shelf' ? [SPOT.fill + 1.05, SPOT.z, -HALF] : [(q.end === 'maker' ? MAKER : BIN).x, MAKER.z + 1, Math.PI] : [x, STAND, 0];
    if (!p.via) { this.go(p, 49.2, STAND + (p.phase === 'carry' ? .1 : -.1), p.h, dt); if (!p.walking) p.via = 1; if (q) hold(.45); p.pose = q ? 'lift' : null; return; }
    const there = this.go(p, ...to, dt); if (q) hold(.45); p.pose = q ? 'lift' : null; if (!there) return;
    if (p.phase === 'carry') {
      if (q.end === 'shelf') { const P = B.pallet; Object.assign(q, stackAt(P.items.length), { ry: 0, at: 'pallet' }); P.items.push(q.id); P.coming--; if (P.items.length === 1) P.since = this.t; } else { q.at = 'done'; q.events.push([this.t, ENDS[q.end]]); B.sum[q.end]++; }
      p.on = null; p.phase = 'home'; p.via = 0; p.pose = null;
    } else p.phase = 'idle';
  },

  // ---- the robot's part
  // Round trip for a robot: through a quiet aisle to the east lane, take the pallet there, and on to an empty location. True if it has the job.
  returnTrip(v, R, tools, shut, load) {
    const P = this.back?.out; if (!P || P.by !== null) return false; const through = AISLES.map((_, a) => a).filter(a => !shut.includes(a) && AISLES[a] < SPOT.z - 2.4).sort((a, b) => load[a] - load[b])[0]; if (through === undefined) return false;
    const reach = s => s.l === 0 && s.x > -23 && s.x < 38 && !s.busy && !s.off && s.aisle >= 0 && s.aisle < AISLES.length && !shut.includes(s.aisle), near = s => (s.cat === P.cat ? 0 : 50) + load[s.aisle] * 10 + s.x * .1, to = this.slots.filter(s => reach(s) && !s.full && s.f % 2).sort((a, b) => near(a) - near(b))[0]; if (!to) return false;
    const next = this.slots.filter(s => reach(s) && s.full && s.wrong === undefined && s.aisle === to.aisle && s.x > to.x + between(to.aisle)).sort((a, b) => a.x - b.x)[0]; P.by = v.i; to.busy = true; if (next) { next.busy = true; v.plan.push(next); } v.plan.push(to); v.trips++; v.task = 'Fetching returned goods'; v.aim = through;
    const { beside, out, on, west, home, leave } = tools; leave(); west().to(WEST, AISLES[through], 1); out(through, 1e3); this.fetchStop(R); west().to(WEST, AISLES[to.aisle], 1); beside(to, 'put'); if (next) beside(next, 'take'); out(to.aisle, (next ?? to).x); if (next) home().act('drop'); else on(); return true;
  },
  fetchStop(R) { R.todo.pop(); R.to(EAST, SPOT.z).act('fetch').to(EAST, LANE, 1); }, // instead of driving straight on to the main lane
  handleFetch(v, dt) {
    const B = this.back, P = B.out; if (!v.ph) { if (P.x > SPOT.x + .001 || this.crew.some(c => c.walking && Math.abs(c.x - 44.9) < 1.5 && Math.abs(c.z - v.z) < 4)) return; v.ph = 1; v.reach = 1; v.carry = true; v.cargo = P.load; v.tx = SPOT.x; v.tz = SPOT.z; v.bring = P.items; for (const id of P.items) { const q = B.items.find(q => q.id === id); if (q) q.at = 'robot'; } B.out = null; B.pallets++; }
    v.reach = Math.max(0, v.reach - .4 * dt); if (v.reach) return; const to = v.plan[v.plan.length - 1]; v.aim = to.aisle; v.task = `Taking returned goods to ${to.id}`; v.act = null; v.ph = 0;
  },
  // The pallet is in the racks.
  returnStored(v, s) { const B = this.back; for (const id of v.bring) { const q = B.items.find(q => q.id === id); B.sum.shelf++; if (q) { q.at = 'done'; q.slot = s.i; B.sum.stored++; B.sum.home += this.t - q.born; q.events.push([this.t, `Back on the shelf in ${s.id}`]); } } this.note(`${v.bring.length} returned items are back on the shelf in ${s.id}`, 'good', { slot: s.i }); s.back = v.bring.length; v.bring = null; },
};
