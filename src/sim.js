// Warehouse simulation. No rendering code here. Parcels and truck times are random, or come from an imported day (feed.js).
import { FEED, setFeed } from './feed.js';
import { Route, DIM, setRoute, advance, arrived, steering } from './traffic.js';
import { incidents } from './incidents.js';
import { staff } from './staff.js';
import { safety } from './safety.js';
import { team } from './team.js';
import { returns, placeSpot } from './returns.js';
import { drill } from './drill.js';
import { road } from './road.js';
import { BASE, BAY_GAP, tidy } from './layout.js';
export const DOCKS = [
  { code: 'LIS', city: 'Lisbon' }, { code: 'LYS', city: 'Lyon' }, { code: 'MXP', city: 'Milan' }, { code: 'VIE', city: 'Vienna' }, { code: 'PRG', city: 'Prague' },
  { code: 'OSL', city: 'Oslo' }, { code: 'HAM', city: 'Hamburg' }, { code: 'GDN', city: 'Gdansk' }, { code: 'ATH', city: 'Athens' }, { code: 'DUB', city: 'Dublin' },
].map((d, i) => ({ ...d, i, x: i * 6 }));
const CITIES = DOCKS.map(d => ({ code: d.code, city: d.city })), DOOR = BASE.docks.slice(); // DOOR: destination to dock door
const signs = () => LAYOUT.docks.forEach((c, i) => { DOOR[c] = i; DOCKS[i].code = CITIES[c].code; DOCKS[i].city = FEED ? FEED.docks[c] : CITIES[c].city; });
export const useFeed = (f, day) => { setFeed(f, day); signs(); }, doorOf = c => DOOR[c], FEED_ON = () => !!FEED;

export const DISPLAY = 6; // displayed seconds per simulated second
export const FORK = 1.62; // forklift centre to load centre
export const CAP = 32, SPEED = 1.8, GAP = 1.15, BELT_Y = 1.0;
export const ROAD_Z = 60, TURN_R = 12, DOCK_Z = 22.7;
export const HALL = { x0: -36, x1: 60, z0: -56.2, z1: 22 }; // inside faces of the building
export const ROWS_Z = [...BASE.rows], RACK_X = -24, POS = 48, POS_W = 1.35, LEVELS = 4, LEVEL_H = 1.75, RACK_END = RACK_X + POS * POS_W;
export const AISLES = [];
export const FACES = 'ABCDEFGHJKLMNPQR';
export const WEST = -27.4, EAST = 43.1, LANE = -1.5;
const QA_X = 58, CARRY = .08;
export const STAGE_X = -33.2; // where inbound pallets wait for a forklift
export const BAYS = [], PADS = [{ x: 46, z: -7.6 }, { x: 46, z: -10.0 }];
// The layout in use. PASS: the passage through the racks, or null. These lists are changed in place, so everything that reads them follows. Only before a Sim is made.
export let LAYOUT = BASE, PASS = null;
export function setLayout(L) {
  LAYOUT = tidy(L ?? BASE); ROWS_Z.splice(0, ROWS_Z.length, ...LAYOUT.rows); AISLES.splice(0, AISLES.length, ...ROWS_Z.slice(1).map((z, i) => +((z + ROWS_Z[i]) / 2).toFixed(2)));
  BAYS.splice(0, BAYS.length, ...Array.from({ length: LAYOUT.bays.n }, (_, i) => ({ x: -34.2, z: LAYOUT.bays.z - i * BAY_GAP }))); PASS = LAYOUT.pass === null ? null : { bay: LAYOUT.pass, x: +(RACK_X + (LAYOUT.pass * 2 + 1) * POS_W).toFixed(2) }; signs(); placeSpot();
}
setLayout(BASE);
// How far a robot moves to the side to stop beside a rack in this aisle, and the metres it takes for that.
const pullUp = a => { const wide = Math.min(1.5, +((AISLES[a] - ROWS_Z[a]) - 1.95).toFixed(2)); return [wide, Math.max(3, wide * 2.4)]; };
export const between = a => 2 * pullUp(a)[1] + .5; // two stops in one aisle are at least this far apart
// Vehicles on the passage cross the aisles and join the main lane. Nobody may stop where two ways cross, or they could block each other for good.
export function keepClear(P, kind) {
  if (!PASS) return P; const D = DIM[kind], lo = D.f + 1.45, hi = D.r + 1, on = (at, mid) => at > mid - lo && at < mid + hi, faces = (p, h) => Math.abs(Math.atan2(Math.sin(p.h - h), Math.cos(p.h - h))) < .02;
  for (const p of P) { if (p.act || p.turn) continue; if (Math.abs(p.x - PASS.x) < .05 && faces(p, 0)) { if (AISLES.some(z => on(p.z, z))) p.hold = true; } else if (Math.abs(p.z - LANE) < .05 && faces(p, -Math.PI / 2)) { if (on(-p.x, -PASS.x)) p.hold = true; } else if (on(p.x, PASS.x) && AISLES.some(z => Math.abs(p.z - z) < 1.8)) p.hold = true; } return P;
}
// One department per double rack row, north to south. Position in the list is the product number.
export const CATS = [
  { name: 'Garden and tools', goods: ['Power drills', 'Garden hoses', 'Plant pots', 'Paint', 'Tool sets', 'Plant feed', 'Work gloves', 'Ladders'] },
  { name: 'Furniture', goods: ['Flat-pack desks', 'Bookshelves', 'Office chairs', 'Bed frames', 'Side tables', 'Mattresses', 'Wardrobes', 'Bar stools'] },
  { name: 'Books and office', goods: ['Novels', 'Printer paper', 'Notebooks', 'School packs', 'Cookbooks', 'Desk lamps', 'Pens', 'Calendars'] },
  { name: 'Toys and sport', goods: ['Board games', 'Building bricks', 'Footballs', 'Yoga mats', 'Bike lights', 'Puzzles', 'Dumbbells', 'Scooters'] },
  { name: 'Fashion', goods: ['Running shoes', 'T-shirts', 'Jeans', 'Rain jackets', 'Backpacks', 'Socks', 'Handbags', 'Winter coats'] },
  { name: 'Home and kitchen', goods: ['Bath towels', 'Kitchen scales', 'Pans', 'Bed linen', 'Kettles', 'Storage boxes', 'Candles', 'Mugs'] },
  { name: 'Food and drink', goods: ['Coffee beans', 'Bottled water', 'Soft drinks', 'Rice', 'Olive oil', 'Pasta', 'Pet food', 'Tea'] },
  { name: 'Electronics', goods: ['Headphones', 'Phone cases', 'Televisions', 'Laptops', 'Smart speakers', 'Game consoles', 'Chargers', 'Cameras'] },
];
export const catOf = load => load % 8, prodOf = load => (load >> 3) % 8, goodsOf = load => CATS[catOf(load)].goods[prodOf(load)];
const TYPES = ['Carton', 'Carton', 'Carton', 'Tote', 'Mailer'];

const poly = pts => {
  const seg = []; let len = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
    seg.push({ ax, az, dx: (bx - ax) / l, dz: (bz - az) / l, l, s: len }); len += l;
  }
  return { pts, len, seg, at(s) { let g = seg[0]; for (const q of seg) if (s >= q.s) g = q; const t = s - g.s; return { x: g.ax + g.dx * t, z: g.az + g.dz * t, ry: Math.atan2(g.dx, g.dz) }; } };
};
export const MAIN_S = x => x + 35;
export const LINES = {
  main: poly([[-35, 8], [QA_X, 8]]),
  in0: poly([[-35, 2], [-27, 2], [-27, 8]]),
  in2: poly([[-35, 14], [-24, 14], [-24, 8]]),
  pick: poly([[-20, 4], [-20, 8]]),
  qa: poly([[QA_X, 8], [QA_X, -3]]),
};
DOCKS.forEach(d => { LINES['d' + d.i] = poly([[d.x, 8], [d.x, 21.4]]); });
const MERGE = { in0: MAIN_S(-27), in2: MAIN_S(-24), pick: MAIN_S(-20) }, LATER = { in0: 2, in2: 1, pick: 0 }; // LATER: side belts that join further on
// Parcels keep GAP between centres. Where belts meet they pass sideways, so: SIDE is the distance at which a parcel is clear of the crossing belt,
// TURN is where the next one waits for that, and PUSH is the speed of the transfer across.
const SIDE = .95, TURN = .72, PUSH = 3.6, CARRIED = 1.6;
export const SCAN_S = MAIN_S(-10);

export function truckPose(dx, u) {
  const straight = ROAD_Z - TURN_R - DOCK_Z, arc = TURN_R * Math.PI / 2;
  if (u < straight) return { x: dx, z: DOCK_Z + u, ry: 0 };
  if (u < straight + arc) { const a = (u - straight) / TURN_R; return { x: dx + TURN_R * (1 - Math.cos(a)), z: ROAD_Z - TURN_R + TURN_R * Math.sin(a), ry: a }; }
  return { x: dx + TURN_R + u - straight - arc, z: ROAD_Z, ry: Math.PI / 2 };
}
// Floor activity is kept on a grid of 1.5 m squares; it fades with a half-life of 18 displayed minutes, so the picture shows recent traffic.
export const GRID = { s: 1.5, w: 64, h: 53, x0: HALL.x0, z0: HALL.z0 }, SHIFT = 4800; // a shift is 8 displayed hours
const own = n => { const x = Math.sin(n * 91.7 + 2.3) * 43758.5453; return x - Math.floor(x); }; // fixed per machine, apart from the shift's own chance
export const KWH = { Forklift: 24, Robot: 2.4, Drone: .3 }; // battery size
export const U_ROAD = ROAD_Z - TURN_R - DOCK_Z + TURN_R * Math.PI / 2;

export class Sim {
  // plan: the settings a what-if run may change. sameDay: parcels and trucks no longer depend on what the vehicles do, so two plans meet the same shift.
  constructor(seed = 7, plan = {}) {
    this.plans = { robots: 11, forklifts: 5, volume: 1, belt: 1, dwell: 1, sameDay: false, team: null, demand: null, halt: null, road: null, ...plan }; this.seed = seed; this.arrivals = 0; this.made = { loaded: 0, late: 0, time: 0, picks: 0, stored: 0, full: 0 };
    const N = GRID.w * GRID.h; this.heat = { go: new Float32Array(N), jam: new Float32Array(N), wait: new Float32Array(N) }; this.tens = []; this.tenN = 0; this.left = []; this.used = { vehicles: 0, belts: 0 }; this.smart = false; this.careful = !!plan.careful; this.shiftEnd = FEED ? FEED.end : SHIFT;
    if (FEED) { this.from = plan.from ?? 0; this.feedAt = FEED.rows.t.findIndex(t => t >= this.from); if (this.feedAt < 0) this.feedAt = FEED.rows.t.length; this.gate = []; this.share = 0; } // from: where in the imported day this run starts
    this.motors = [['main', 'Main belt motor', 1987.5, 'M-01'], ['in0', 'Inbound belt 1 motor', 1402, 'M-02'], ['in2', 'Inbound belt 2 motor', 866, 'M-03'], ['pick', 'Pick belt motor', 1931, 'M-04'], ['qa', 'Label check belt motor', 540, 'M-05'], ['dock', 'Dock lane motors', 1255, 'M-06']].map(([line, name, run, id]) => ({ line, name, id, run, was: run, life: 2000, booked: false, kwh: 0 }));
    this.r = seed; this.t = 0; this.next = 48210; this.parcels = new Map(); this.done = [];
    this.lines = {}; for (const k in LINES) this.lines[k] = [];
    this.surge = false; this.jam = null; this.spawnIn = 0; this.laneTurn = 0; this.yard = null;
    this.giveWay = []; this.results = []; this.buckets = []; this.bucketT = 0; this.bucketN = 0; this.shipped = 0; this.trucksOut = 0; this.lateBy = DOCKS.map(() => 0); this.startCrew(); this.startStaff(); this.startSafety(); this.startTeam(); this.startReturns(); this.startRoad();
    this.log = []; this.dirtySlots = new Set(); this.pickQueue = 0; this.moves = []; this.scans = []; this.nextWrong = 20;
    this.trucks = DOCKS.map((d, i) => ({ i, id: 'TR-' + (301 + i), state: 'docked', u: 0, x: 0, load: 0, cutoff: this.leaves(i, 45 + (i * 7 % 10) * 26), held: false, go: false, timer: 0, ids: [] }));
    this.truckNo = 311;
    this.slots = [];
    for (let f = 0; f < ROWS_Z.length * 2; f++) for (let p = 0; p < POS; p++) for (let l = 0; l < LEVELS; l++) {
      const off = this.rnd() < .012;
      this.slots.push({
        i: this.slots.length, f, p, l, id: `${FACES[f]}-${String(p + 1).padStart(2, '0')}-${l + 1}`, cat: f >> 1, aisle: f % 2 ? (f - 1) / 2 : f / 2 - 1,
        ...(PASS && f > 1 && p >> 1 === PASS.bay && { gone: true }), x: RACK_X + POS_W * (p + .5), y: .2 + l * LEVEL_H, z: ROWS_Z[f >> 1] + (f % 2 ? .62 : -.62), off, full: !off && this.rnd() < .87, load: this.newLoad(f >> 1), busy: false,
        turns: Math.min(1, Math.max(.02, (1 - p / POS) * .5 + (l === 0 ? .28 : 0) + (f >> 1) * .035 + this.rnd() * .24 - .16)), days: 1 + Math.floor(this.rnd() * 40),
      });
      const s = this.slots[this.slots.length - 1]; if (s.gone) { s.off = true; s.full = false; } // taken out for the passage. The dice above are thrown all the same, so the rest of the racks stay as they were.
    }
    this.fleet = [];
    const want = { Robot: this.plans.robots, Forklift: this.plans.forklifts }, have = { Robot: 0, Forklift: 0 };
    for (let q = 0; this.fleet.length < want.Robot + want.Forklift; q++) {
      let lift = q % 8 > 5 || q === 3; if (have[lift ? 'Forklift' : 'Robot'] >= want[lift ? 'Forklift' : 'Robot']) { if (q < 16) continue; lift = !lift; } have[lift ? 'Forklift' : 'Robot']++; const i = this.fleet.length, extra = i - 16; // the first 16 start along the main lane, more of them on the east lane
      const n = this.fleet.filter(v => (v.kind === 'Forklift') === lift).length + 1;
      const v = { i, id: (lift ? 'FL-' : 'AMR-') + String(n).padStart(2, '0'), kind: lift ? 'Forklift' : 'Robot', x: extra < 0 ? 42 - i * 4.1 : EAST, z: extra < 0 ? LANE : -6 - extra * 4.6, h: extra < 0 ? -Math.PI / 2 : 0, v: 0, late: extra >= 0, aim: -1, wait: 0, carry: false, steer: 0, lift: 0, reach: 0, ph: 0, cargo: this.newLoad(0), battery: 38 + this.rnd() * 58, trips: 3 + Math.floor(this.rnd() * 14), task: '' };
      v.life = 500; v.run = v.was = i === 3 ? 494.2 : i === 9 ? 488 : 40 + own(i) * 410; v.dist = 0; v.used = 0; v.lifts = 0; v.booked = false; if (i === 6) v.battery = 24; this.fleet.push(v);
    }
    this.ground = [...this.fleet]; for (const v of this.ground) this.plan(v);
    PADS.forEach((p, k) => this.fleet.push({ i: this.ground.length + k, id: 'DR-0' + (k + 1), kind: 'Drone', x: p.x, y: .62, z: p.z, h: Math.PI, v: 0, pad: p, battery: 88 - k * 30, trips: 2 + k, route: [], task: 'Charging on pad', aisle: -1, seen: 0, life: 200, run: 61 + k * 88, was: 61 + k * 88, dist: 0, used: 0, lifts: 0, booked: false }));
  }
  rnd() { this.r = (this.r + 0x6D2B79F5) | 0; let t = Math.imul(this.r ^ (this.r >>> 15), 1 | this.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  day(n, f) { if (!this.plans.sameDay) return f(); const r = this.r; this.r = Math.imul(this.seed + 1, 7919) + Math.imul(n, 104729) | 0; const x = f(); this.r = r; return x; }
  pickOf(a) { return a[Math.floor(this.rnd() * a.length)]; }
  newLoad(cat) { return cat + 8 * Math.floor(this.rnd() * 65536); } // carries department, product and pallet layout
  note(text, kind = 'info', ref = null) { this.log.unshift({ t: this.t, text, kind, ref, n: (this.logN = (this.logN || 0) + 1) }); this.log.length = Math.min(this.log.length, 40); }

  add(line, extra = {}) {
    const L = this.lines[line]; if (L.length && L[L.length - 1].s < GAP) return null;
    const type = this.pickOf(TYPES), tight = this.rnd() < .02;
    const big = type === 'Mailer' ? .55 : 1;
    const p = {
      id: 'HN-' + this.next++, dest: DOOR[Math.floor(this.rnd() * DOCKS.length)], type, line, s: 0, born: this.t, load: this.newLoad(Math.floor(this.rnd() * 8)),
      promise: this.t + (tight ? 50 : 150 + this.rnd() * 160), fault: this.rnd() < .018 ? 'Unreadable label' : null,
      kg: +(0.4 + this.rnd() * 13).toFixed(1), w: .5 + this.rnd() * .22, h: (.3 + this.rnd() * .3) * big, d: .5 + this.rnd() * .25,
      scanned: false, state: 'belt', events: [], ...extra,
    };
    p.events.push([this.t, line === 'pick' ? 'Picked from storage' : 'Unloaded from inbound trailer']);
    L.push(p); this.parcels.set(p.id, p); this.place(p); return p;
  }
  // Imported parcels wait at the gate until a belt is free. After half a displayed hour there, one counts as turned away.
  feed() {
    const R = FEED.rows, G = this.gate, much = this.plans.volume * (this.surge ? 1.35 : 1); while (this.feedAt < R.t.length && R.t[this.feedAt] <= this.t + this.from) { const i = this.feedAt++; this.share += much; for (let c = 1; this.share >= .999; c++) { this.share -= 1; G.push([i, c, this.t]); } }
    while (G.length && this.t - G[0][2] > (this.road.rain || this.road.jam ? 600 : 300)) { G.shift(); this.made.full++; }
    const go = line => { if (!G.length || this.awaited(line) || (this.lines[line].length && this.lines[line].at(-1).s < GAP)) return false; const [i, c, born] = G.shift(), more = { id: c > 1 ? `${R.id[i]}/${c}` : R.id[i], dest: DOOR[R.d[i]], born }; if (R.due[i]) more.promise = R.due[i] - this.from; if (R.type[i]) more.type = R.type[i]; if (R.kg[i]) more.kg = R.kg[i]; this.day(++this.arrivals, () => this.add(line, more)); return true; };
    if (this.team) this.put = () => { go('pick'); return true; }; else if (this.pickQueue > 0 && go('pick')) this.pickQueue--; if (this.spawnIn <= 0) { for (let k = 0; k < 3; k++) if (go(['main', 'in0', 'in2'][this.laneTurn++ % 3])) { this.spawnIn = .8; break; } }
  }
  leaves(i, usual) { // seconds until the truck now at dock i leaves: at the next time on the imported list, if there is one
    const T = (this.times ?? FEED?.trucks)?.[LAYOUT.docks[i]], now = this.t + (this.from ?? 0), t = T?.find(t => t > now + 10); return t === undefined ? usual : Math.max(5, t - now + (this.plans.dwell - 1) * 280);
  }
  planned(k) { const T = (this.times ?? FEED?.trucks)?.[LAYOUT.docks[k.i]], from = this.from ?? 0, t = T?.find(t => t > k.due + from + 10); return t && t - this.t - from; } // for a late truck with a time on the list
  place(p) { const q = LINES[p.line].at(p.s); p.x = q.x; p.z = q.z; p.ry = q.ry; }
  where(p) {
    if (p.state === 'loaded') return `On trailer, dock ${p.dest + 1}`;
    if (p.state === 'departed') return `On the road to ${DOCKS[p.dest].city}`;
    if (p.line === 'main') return p.s < SCAN_S ? 'Main belt, before scanner' : 'Main belt, sorted';
    if (p.line === 'qa') return 'Label check station';
    if (p.line === 'pick') return 'Pick station';
    if (p.line[0] === 'd') return `Waiting at dock ${p.dest + 1}`;
    return 'Inbound belt';
  }
  eta(p) { // seconds until loaded, from the parcel's position and what is blocking it
    if (p.state !== 'belt') return 0;
    let m = 0; const L = LINES[p.line];
    if (p.line === 'main') m = Math.max(0, MAIN_S(DOCKS[p.dest].x) - p.s) + 13.4;
    else if (p.line === 'qa') m = 110;
    else if (p.line[0] === 'd') m = L.len - p.s;
    else m = L.len - p.s + MAIN_S(DOCKS[p.dest].x) - MERGE[p.line] + 13.4;
    let t = m / (SPEED * this.plans.belt);
    if ((this.jam || this.rates?.main === 0) && !(p.line[0] === 'd' || p.line === 'qa') && !(p.line === 'main' && p.s > SCAN_S)) t += 75;
    const k = this.trucks[p.dest]; if (k.state !== 'docked') t += 18 + (k.state === 'away' ? Math.max(0, k.eta - this.t) : 0);
    return t;
  }
  status(p) {
    if (p.state !== 'belt') return p.late ? 'late' : 'ok';
    if (p.line === 'qa') return 'check';
    const slack = p.promise - this.t - this.eta(p);
    return slack < 0 ? 'late' : slack < 22 ? 'risk' : 'ok';
  }

  setJam(on) {
    if (on && !this.jam) { this.jam = { t: this.t }; this.note('Belt stopped at the scanner', 'alert', 'jam'); }
    else if (!on && this.jam) { this.note(`Scanner cleared after ${Math.max(1, Math.round((this.t - this.jam.t) / 10))} min`, 'good'); this.jam = null; const q = this.incidents.find(q => q.kind === 'belt'); if (q) { this.incidents.splice(this.incidents.indexOf(q), 1); q.end = this.t; q.late = this.lateNow() - q.late0; q.rerouted = 0; this.solved.push(q); } }
  }
  setSurge(on) { if (on !== this.surge) { this.surge = on; this.note(on ? 'Inbound volume raised to peak' : 'Inbound volume back to normal'); } }
  // Live data: a new list of departures. Trucks at the dock keep to it as well.
  setTimes(T) { const old = this.times ?? FEED?.trucks; this.times = T; for (const k of this.trucks) { const c = LAYOUT.docks[k.i], next = q => q?.[c]?.find(t => t > this.t); if (k.state !== 'docked' || k.go || next(old) === next(T)) continue; k.cutoff = this.leaves(k.i, k.cutoff); this.note(`${k.id} to ${DOCKS[k.i].city} has a new leaving time`); } }
  hold(i) { const k = this.trucks[i]; k.held = !k.held; this.note(`${k.id} to ${DOCKS[i].city} ${k.held ? 'held at dock' : 'released'}`); }
  dispatch(i) { const k = this.trucks[i]; if (k.state === 'docked') { k.go = true; k.held = false; } }
  extend(i, s) { const k = this.trucks[i]; if (k.state !== 'docked' || k.go) return; k.cutoff += s; this.note(`${k.id} to ${DOCKS[i].city} leaves ${Math.abs(Math.round(s * DISPLAY / 60))} min ${s < 0 ? 'earlier' : 'later'}`); }
  setBelt(f) { if (f === this.plans.belt) return; this.plans.belt = f; this.note(`Belt speed set to ${Math.round(f * 100)}%`); }
  // What a belt's motor sensor says: 0 stands still, 1 runs as set. See sensors.js.
  setLine(line, f) { const m = this.motors.find(m => m.line === line), old = this.rates?.[line] ?? 1; if (!m || f === old) return; this.rates = { ...this.rates, [line]: f }; if (!f) { this.stopT = { ...this.stopT, [line]: this.t }; this.note(`${m.name} stopped`, 'alert'); } else if (!old) this.note(`${m.name} runs again`, 'good'); }
  setSmart(on) { this.smart = on; this.note(on ? 'Charging in turns, before batteries run low' : 'Charging only when a battery is low'); }
  setCare(on) { if (on === this.careful) return; this.careful = on; this.note(on ? 'Vehicles now slow down near people' : 'Vehicles no longer slow down near people'); }
  service(id) { const m = this.motors.find(m => m.id === id) ?? this.fleet.find(v => v.id === id); if (!m || m.booked) return; m.booked = true; this.note(`Service booked for ${m.id} at the end of the shift`); }
  // What the machines did: floor activity, energy and running hours.
  meter(dt) {
    const G = GRID, H = this.heat, h = dt * DISPLAY / 3600, cell = v => { const x = Math.floor((v.x - G.x0) / G.s), z = Math.floor((v.z - G.z0) / G.s); return x < 0 || z < 0 || x >= G.w || z >= G.h ? -1 : z * G.w + x; }, stuck = v => !v.act && v.idle > .6 && v.path && v.u < .05;
    for (const v of this.fleet) {
      v.dist += v.v * dt; if (v.act !== 'charge' && (v.kind !== 'Drone' || v.route.length)) v.run += h; if (v.kind === 'Drone') continue; const c = cell(v); if (c < 0) continue; if (v.v > .1) H.go[c] += dt;
      if (stuck(v)) { if (v.kind === 'Robot') H.wait[c] += dt; if (v.by && stuck(v.by)) { H.jam[c] += dt; const b = cell(v.by); if (b >= 0) H.jam[b] += dt; } }
    }
    for (const m of this.motors) { const n = m.line === 'dock' ? DOCKS.reduce((a, d) => a + this.lines['d' + d.i].length, 0) / 3 : this.lines[m.line].length, f = this.plans.belt; m.run += h * f * f * (.6 + n / 45); const e = (m.line === 'main' ? 5.5 : m.line === 'dock' ? 4 : 1.1) * f * (.45 + n / 60) * h; m.kwh += e; this.used.belts += e; }
    if (this.t >= this.shiftEnd) { this.shiftEnd += SHIFT; for (const m of [...this.motors, ...this.fleet]) if (m.booked) { m.booked = false; m.run = m.was = 0; this.note(`${m.id} serviced`, 'good'); } this.note('Shift ended, the next one has started'); }
  }
  relabel(id) {
    const ids = id ? [id] : this.lines.qa.map(p => p.id);
    for (const k of ids) { const p = this.parcels.get(k); if (!p || p.line !== 'qa') continue; p.fault = null; p.fixed = true; }
  }

  // A pallet stored in the wrong rack location. The system does not know until a drone scan reads its label.
  misplace() {
    const usable = s => !s.busy && !s.off && s.aisle >= 0 && s.aisle < AISLES.length, from = this.pickOf(this.slots.filter(s => usable(s) && s.full));
    const to = this.pickOf(this.slots.filter(s => usable(s) && !s.full && s.cat !== from.cat)); if (!to) return null;
    from.load = this.newLoad(to.cat); from.wrong = to.i; from.found = false; from.busy = to.busy = true; this.dirtySlots.add(from.i); this.scans.push(from.aisle); return from;
  }
  fixPallet(i) { const s = this.slots[i]; if (s.wrong === undefined || s.fixing) return; s.fixing = true; this.moves.push(i); this.note(`Forklift requested to move the pallet in ${s.id}`); }
  charge(i) { const v = this.fleet[i]; v.wantCharge = true; }

  step(dt) {
    if (this.drill) return this.stepDrill(dt); // the shift waits until everyone is back
    this.t += dt;
    this.spawnIn -= dt;
    if (FEED) this.feed(); else if (this.spawnIn <= 0) {
      this.day(++this.arrivals, () => { this.spawnIn += (this.surge ? .78 : 1.05) / this.plans.volume * (.7 + this.rnd() * .6) - (this.plans.sameDay ? 0 : this.spawnIn);
        const lane = ['main', 'in0', 'in2'][this.laneTurn++ % 3]; if (!this.owe(lane, this.arrivals) && !this.add(lane)) this.made.full++; });
    }
    if (!FEED && !this.team && this.pickQueue > 0 && this.add('pick')) this.pickQueue--;
    if (this.t > this.nextWrong) { this.nextWrong = this.t + 420; if (!this.slots.some(s => s.wrong !== undefined)) this.misplace(); }
    // parcels moving across onto the main belt, as places on that belt that others must leave free
    const joining = []; for (const k in MERGE) { const p = this.lines[k][0]; if (p?.join) joining.push(MERGE[k] - (LINES[k].len - p.s) * SPEED / PUSH); }
    // belts
    const still = this.plans.halt, R = this.rates; for (const k in this.lines) {
      const L = this.lines[k], line = LINES[k], bend = line.seg.length > 1 ? line.seg[1].s : 0, lane = k[0] === 'd', Q = this.lines.qa;
      let ahead = Infinity;
      for (let i = 0; i < L.length; i++) {
        const p = L[i]; let lim = Math.min(line.len, ahead - GAP), ns = p.s + (p.join || (lane && p.s < SIDE) ? PUSH : SPEED) * this.plans.belt * (still && !p.join && (k === still || (lane && still === 'dock')) ? 0 : 1) * (R && !p.join ? R[lane ? 'dock' : k] ?? 1 : 1) * dt;
        if (k in MERGE && !p.join) lim = Math.min(lim, line.len - SIDE);
        if (bend && p.s <= bend - TURN && ahead < bend + SIDE) lim = Math.min(lim, bend - TURN);
        if (k === 'main') { for (const j of joining) if (j > p.s) lim = Math.min(lim, j - GAP); for (const j of this.giveWay) if (p.s <= j) lim = Math.min(lim, j); if (i === 0 && Q.length && Q[Q.length - 1].s < SIDE) lim = Math.min(lim, line.len - TURN); }
        if (k === 'main' && this.jam && p.s <= SCAN_S) lim = Math.min(lim, SCAN_S);
        ns = Math.max(p.s, Math.min(ns, lim));
        if (k === 'main') {
          if (!p.scanned && ns >= SCAN_S + .1) { p.scanned = true; p.events.push([this.t, p.fault ? 'Scan failed, label unreadable' : 'Scanned and assigned to dock ' + (p.dest + 1)]); this.flash = this.t; this.lastScan = p; }
          const sx = MAIN_S(DOCKS[p.dest].x);
          if (!p.fault && p.s < sx && ns >= sx) {
            const D = this.lines['d' + p.dest];
            if (!D.length || (D[D.length - 1].s > GAP && LINES['d' + p.dest].len - D.length * GAP > CARRIED)) { L.splice(i--, 1); D.push(p); p.line = 'd' + p.dest; p.s = 0; this.place(p); continue; }
          }
          if (ns >= line.len) {
            if (Q.length < 9 && (!Q.length || Q[Q.length - 1].s > GAP)) {
              L.splice(i--, 1); Q.push(p); p.line = 'qa'; p.s = 0; p.qaT = this.t; if (!p.fault) p.fault = 'Dock lane full';
              p.events.push([this.t, 'Sent to label check: ' + p.fault.toLowerCase()]); this.note(`${p.id} needs a check: ${p.fault.toLowerCase()}`, 'warn', p.id); this.place(p); continue;
            }
          }
        }
        p.s = ns; ahead = ns; this.place(p);
      }
    }
    // merges onto the main belt; after a 6 s wait the main belt gives way
    this.giveWay = [];
    for (const k in MERGE) {
      const L = this.lines[k], p = L[0], M = this.lines.main, s = MERGE[k], len = LINES[k].len; if (!p) continue;
      if (!p.join) { // wait beside the main belt for a gap, and for room further on in case that belt stops
        const j = s - SIDE * SPEED / PUSH; if (p.s < len - SIDE - .01) continue; p.asked ??= this.t; if (this.t - p.asked > 6) this.giveWay.push(j - GAP - .03); if ( !M.every(q => Math.abs(q.s - j) > GAP + .02) || !joining.every(q => Math.abs(q - j) > GAP + .02)) continue;
        if (SCAN_S - (M.filter(q => q.s > j && q.s <= SCAN_S).length + joining.filter(q => q > j).length + LATER[k]) * GAP > s) { p.join = true; joining.push(j); } continue;
      }
      if (p.s >= len - .001) { L.shift(); p.join = false; p.line = 'main'; p.s = s; let i = M.findIndex(q => q.s < s); if (i < 0) i = M.length; M.splice(i, 0, p); this.place(p); }
    }
    // label check: corrected parcels go to their dock; anything unattended is fixed by staff in time
    const Q = this.lines.qa;
    for (let i = 0; i < Q.length; i++) {
      const p = Q[i];
      if (p.fixed || (!this.team && this.t - p.qaT > (p.fault === 'Dock lane full' ? 25 : 120))) {
        const I = this.lines['d' + p.dest]; if (I.length > 10 || (I.length && I[I.length - 1].s < CARRIED + GAP)) continue;
        Q.splice(i--, 1); p.fault = null; p.fixed = false; p.scanned = true; p.line = 'd' + p.dest; p.s = CARRIED; I.push(p);
        p.events.push([this.t, `Corrected and carried to dock ${p.dest + 1}`]); this.note(`${p.id} corrected and sent to dock ${p.dest + 1}`, 'good', p.id); this.place(p);
      }
    }
    if (this.team) this.stepTeam(dt); this.stepRoad(); this.stepTrucks(dt); this.stepIncidents(dt); this.stepFleet(dt); this.stepStaff(dt); this.stepReturns(dt); this.stepSafety(); this.meter(dt);
    this.bucketT += dt; if (this.bucketT >= 10) { this.buckets.push(this.bucketN); if (this.buckets.length > 30) this.buckets.shift(); this.tenN += this.bucketN; this.bucketN = 0; this.bucketT -= 10; this.beat = (this.beat || 0) + 1; if (this.beat % 10 === 0) { this.tens.push(this.tenN); this.tenN = 0; } for (const k in this.heat) { const a = this.heat[k]; for (let i = 0; i < a.length; i++) a[i] *= .9622; } }
  }

  stepTrucks(dt) {
    for (const k of this.trucks) {
      const d = DOCKS[k.i];
      if (k.state === 'docked') {
        k.cutoff -= dt; k.timer -= dt;
        const L = this.lines['d' + k.i], p = L[0];
        if (p && p.s >= LINES['d' + k.i].len - .05 && k.timer <= 0 && k.load < CAP && (!this.team || this.hand(k.i))) {
          L.shift(); k.load++; k.timer = .7; k.ids.push(p.id); p.state = 'loaded'; p.late = this.t > p.promise; p.truck = k.id;
          p.events.push([this.t, `Loaded on ${k.id}`]); this.results.push(!p.late); if (this.results.length > 150) this.results.shift(); this.bucketN++; this.shipped++; this.made.loaded++; this.made.late += p.late ? 1 : 0; this.lateBy[p.dest] += p.late ? 1 : 0; this.made.time += this.t - p.born;
        }
        if ((k.go || (!k.held && (k.cutoff <= 0 || k.load >= CAP))) && !this.yard) {
          k.state = 'leaving'; k.go = false; this.yard = k; k.v = 0; this.trucksOut++; this.left.push({ t: this.t, id: k.id, i: k.i, load: k.load, late: k.ids.reduce((a, id) => a + (this.parcels.get(id)?.late ? 1 : 0), 0) }); if (this.left.length > 200) this.left.shift(); this.note(`${k.id} left for ${d.city} with ${k.load} parcels`, 'info');
          for (const id of k.ids) { const q = this.parcels.get(id); if (!q) continue; q.state = 'departed'; q.events.push([this.t, `Departed for ${d.city}`]); this.done.push(q); }
          while (this.done.length > 60) this.parcels.delete(this.done.shift().id);
        }
      } else if (k.state === 'leaving') {
        k.v = Math.min(14 * this.grip(), k.v + 3.2 * dt); if (k.u < U_ROAD) k.v = Math.min(k.v, 9); k.u += k.v * dt;
        if (this.yard === k && k.u > U_ROAD + 12) this.yard = null;
        if (k.u > U_ROAD + 130) { k.state = 'away'; k.ids = []; k.load = 0; this.nextTruck(k); }
      } else if (k.state === 'away') {
        if (!this.yard && this.t >= (k.eta ?? 0)) { this.yard = k; k.state = 'arriving'; k.id = 'TR-' + this.truckNo++; k.u = -(d.x + 120); k.held = false; k.back = false; k.v = 14; }
      } else { // arriving: drive along the road past the dock, then reverse in
        if (!k.back) {
          const left = -k.u; k.v = Math.max(1.5, Math.min(15 * this.grip(), Math.sqrt(2 * 4 * left + 1))); k.u += k.v * dt; if (k.u >= 0) { k.back = true; k.u = U_ROAD; }
        } else {
          k.v = Math.min(6.5, Math.sqrt(2 * 2 * k.u) + .4); k.u -= k.v * dt;
          if (k.u <= 0) { k.u = 0; k.state = 'docked'; k.back = false; k.trip = (k.trip || 0) + 1; { const usual = this.day(-k.trip * 10 - k.i, () => (250 + this.rnd() * 60) * this.plans.dwell); k.cutoff = this.stay(k, this.leaves(k.i, usual), this.planned(k)); } k.timer = 2; if (this.yard === k) this.yard = null; this.note(`${k.id} docked at ${k.i + 1} for ${d.city}`); }
        }
      }
    }
  }
  pose(k) { const dx = DOCKS[k.i].x; if (k.state === 'arriving' && !k.back) return { x: dx + TURN_R + k.u, z: ROAD_Z, ry: Math.PI / 2 }; return truckPose(dx, k.u); }

  // ---------- vehicles ----------
  // The pieces routes are made of.
  tools(R, lift) {
    const r = lift ? 2 : 1, short = x => PASS && x < PASS.x - (lift ? 3 : 5.2);
    // out: leave aisle a after a stop at x, through the passage if that comes later, else round the east end. on: a little further along the main lane.
    let last = EAST; const out = (a, x = -99) => { last = short(x) ? PASS.x : EAST; return R.to(last, AISLES[a], r, true).to(last, LANE, r, last !== EAST); }, on = () => R.to(last - 5, LANE), west = () => R.to(WEST, LANE, r, lift);
    // A forklift stops in the aisle, turns to face the rack, raises the forks, drives in, and backs out again.
    const serve = (s, act) => { const h = s.f % 2 ? Math.PI : 0, d = Math.abs(s.z - AISLES[s.aisle]) - FORK + DIM.Forklift.axle; R.to(s.x, AISLES[s.aisle]).lock(() => R.pivot(h).act('raise', { ...s, put: act === 'put' }).drive(d, .7).act(act, s).drive(-d, .7).act('lower', s).pivot(Math.PI / 2)); };
    // A robot pulls up beside the rack and the pallet slides across.
    const beside = (s, act) => { const [wide, l] = pullUp(s.aisle), d = Math.sign(AISLES[s.aisle] - s.z) * wide; R.to(s.x - l, AISLES[s.aisle]).shift(d, l).act(act, s).shift(-d, l, true); };
    return { out, on, west, serve, beside, home: () => R.to(-20, LANE, 1).to(-20, 2.4) };
  }
  // One-way traffic: west along LANE, north up WEST, east through an aisle, back south down EAST. See traffic.js for the driving.
  plan(v) {
    const lift = v.kind === 'Forklift', R = new Route(v), r = lift ? 2 : 1, spur = !lift && v.z > 1, shut = this.closed(); v.plan = []; v.aim = -1; v.detour = undefined;
    const { serve, beside, home, out, on, west } = this.tools(R, lift), into = a => { v.aim = v.aim < 0 ? a : v.aim; return R.to(WEST, AISLES[a], r); }, go = () => setRoute(v, keepClear(R.done(), v.kind));
    if (spur) R.to(-23.4, 2.4);
    if (v.late) { v.late = false; R.to(EAST, LANE, r, true); }
    const leave = () => { if (spur) { R.flush(); R.to(-23.4, LANE, 1, true); } };
    if (v.wantCharge || v.battery < 20 || (this.smart && v.battery < 45 && this.fleet.filter(o => o.bay !== undefined).length < 2)) {
      const bay = BAYS.findIndex((_, i) => !this.fleet.some(o => o.bay === i));
      if (bay >= 0) { const b = BAYS[bay], near = [0, 1, 2, 3].filter(q => !shut.includes(q) && AISLES[q] < b.z - 3.4), a = near[Math.floor(this.rnd() * 3) % near.length]; v.bay = bay; v.task = `Going to charger ${bay + 1}`; leave(); west().to(WEST, b.z, lift ? 1.5 : 1).to(b.x + (lift ? .7 : 0), b.z).act('charge').lock(() => R.drive(b.x + (lift ? .7 : 0) - WEST, 1).pivot(Math.PI).act('clear')); into(a); out(a); on(); return go(); }
    }
    const job = lift ? this.moves.findIndex(i => !shut.includes(this.slots[i].aisle) && !shut.includes(this.slots[this.slots[i].wrong].aisle)) : -1;
    if (job >= 0) {
      const A = this.slots[this.moves.splice(job, 1)[0]], B = this.slots[A.wrong]; v.trips++; v.task = `Moving pallet from ${A.id} to ${B.id}`;
      west(); into(A.aisle); serve(A, 'take'); out(A.aisle, A.x); west(); into(B.aisle); serve(B, 'put'); out(B.aisle, B.x); on(); return go();
    }
    const load = AISLES.map((_, a) => shut.includes(a) ? 1e9 : this.fleet.filter(o => o !== v && o.aim === a).length), quiet = Math.min(...load); let a = this.pickOf(AISLES.map((_, i) => i).filter(i => load[i] === quiet)); const open = s => s.aisle === a && !s.busy && !s.off, claim = s => { s.busy = true; v.plan.push(s); return s; };
    if (lift) {
      let c = this.slots.filter(s => open(s) && !s.full); const low = c.filter(s => s.l < 2); if (low.length && this.rnd() < .4) c = low;
      if (!c.length || this.fill() > .9) { west(); into(a); out(a); on(); v.task = 'Aisle check'; return go(); }
      const s = claim(this.pickOf(c)); v.next = this.newLoad(s.cat); v.trips++; v.task = `Putting away to ${s.id}`;
      R.to(STAGE_X + FORK - DIM.Forklift.axle, LANE).lock(() => R.act('stage').pivot(Math.PI)).to(STAGE_X + FORK - DIM.Forklift.axle, -4.2, 1.5).to(WEST, -4.2, 1.5, .7); into(a); serve(s, 'put'); out(a, s.x); on(); return go();
    }
    if (this.returnTrip(v, R, { beside, out, on, west, home, leave }, shut, load)) return go();
    const reach = s => s.l === 0 && s.x > -23 && s.x < 38, s = this.plans.demand ? this.order(load, shut) : this.pickOf(this.slots.filter(s => open(s) && s.full && reach(s))); if (!s) { v.wait = 3; return; } a = s.aisle;
    claim(s); v.trips++; const e = spur && this.fill() < .86 && this.pickOf(this.slots.filter(q => open(q) && !q.full && reach(q) && q.x < s.x - between(a)));
    if (e) { claim(e); v.next = this.newLoad(e.cat); R.act('back'); v.task = `Returning a pallet to ${e.id}`; } else v.task = `Picking from ${s.id}`;
    leave(); west(); into(a); if (e) beside(e, 'put'); beside(s, 'take'); out(a, s.x); home().act('drop'); go();
  }
  fill() { let n = 0, m = 0; for (const s of this.slots) if (!s.off) { m++; if (s.full) n++; } return n / m; }
  stepFleet(dt) {
    for (const v of this.fleet) {
      if (v.kind === 'Drone') { this.stepDrone(v, dt); continue; }
      if (v.down) { v.turning = false; if (v.act || v.path[v.b].s - v.s < .004) { v.v = v.u = 0; v.idle += dt; continue; } } // rolls to a stop on the floor it has reserved
      if (v.act !== 'charge') { const was = v.battery; v.battery = Math.max(4, was - dt * (v.v > .1 ? .07 : .03)); v.used += was - v.battery; this.used.vehicles += (was - v.battery) / 100 * KWH[v.kind]; if (was >= 20 && v.battery < 20) { v.lowAt = this.t; this.note(`${v.id} battery below 20%`, 'alert', { veh: v.i }); } }
      if (v.act) { v.v = 0; v.turning = false; steering(v, dt); this.handle(v, dt); continue; }
      if (v.wait > 0) { v.wait -= dt; v.v = 0; continue; }
      if (arrived(v)) { this.plan(v); continue; }
      const p = advance(v, dt, this.ground, this.stops, this.careful ? this.topSpeed(v) : Infinity); if (p) { v.act = p.act; v.slot = p.slot ?? v.slot; v.ph = 0; v.u = 0; v.hold = v.kind === 'Forklift' ? .3 : .7; }
      if (v.aim >= 0 && (v.x > RACK_END || (PASS && Math.abs(v.x - PASS.x) < 1 && v.z > AISLES[v.aim] + 1.5))) v.aim = -1;
    }
  }
  // Moves a pallet between a vehicle and a rack location, the inbound stage, the returns spot or the pick station.
  // lift: fork height. reach (robots): 0 = on the vehicle, 1 = at the target (tx, tz).
  handle(v, dt) {
    const s = v.slot, fork = v.kind === 'Forklift', go = (k, to, sp) => { const d = to - v[k]; v[k] += Math.sign(d) * Math.min(Math.abs(d), sp * dt); return Math.abs(to - v[k]) < 1e-4; };
    const end = () => { v.act = null; v.ph = 0; };
    if (v.act === 'clear') { v.bay = undefined; return end(); }
    if ((v.hold -= dt) > 0) return;
    if (v.act === 'charge') { v.task = `Charging at charger ${v.bay + 1}`; v.wantCharge = false; if (go('battery', 96, 2.6)) { v.task = 'Back to work'; this.note(`${v.id} charged and back to work`, 'good', { veh: v.i }); end(); } return; }
    if (v.act === 'stage') { v.carry = true; v.cargo = v.next; if (go('lift', CARRY, .3)) end(); return; }
    if (v.act === 'back') { if (!v.ph) { v.ph = 1; v.reach = 1; v.carry = true; v.cargo = v.next; v.tx = v.x - 1.8; v.tz = v.z; } if (go('reach', 0, .5)) end(); return; }
    if (v.act === 'fetch') return this.handleFetch(v, dt);
    if (v.act === 'drop') {
      v.tx = v.x + 1.9; v.tz = v.z;
      if (go('reach', 1, .5)) { v.carry = false; v.reach = 0; this.station = { load: v.cargo }; this.made.picks++; this.pickQueue = Math.min(8, this.pickQueue + 2); end(); }
      return;
    }
    const up = s.l * LEVEL_H, put = v.act === 'put';
    if (v.act === 'raise') { // not into the path of a drone
      if (s.l && this.fleet.some(o => o.kind === 'Drone' && o.aisle === s.aisle && Math.abs(o.x - s.x) < 2.6 && Math.abs(o.z - AISLES[s.aisle]) < 1)) return;
      if (go('lift', s.put ? up + .12 : up, 1)) { v.lifts++; end(); } return;
    }
    if (v.act === 'lower') { if (go('lift', v.carry ? CARRY : 0, 1.2)) end(); return; }
    const S = this.slots[s.i], store = () => { v.carry = false; S.full = true; S.load = v.cargo; S.days = 0; S.busy = false; this.dirtySlots.add(S.i); S.back = 0; if (v.bring) this.returnStored(v, S); }, fetch = () => { v.carry = true; v.cargo = S.load; v.from = S.i; S.full = S.busy = false; if (S.wrong !== undefined) { S.wrong = undefined; S.found = S.fixing = false; } this.dirtySlots.add(S.i); };
    if (fork) {
      if (put) { if (go('lift', up - .06, .3)) { store(); this.made.stored++; v.task = 'Returning for next pallet'; end(); } return; }
      if (!v.ph) { v.ph = 1; fetch(); } if (go('lift', up + .12, .3)) end(); return;
    }
    v.tx = s.x; v.tz = s.z;
    if (put) { if (go('reach', 1, .4)) { store(); v.reach = 0; v.task = v.plan[1] ? `Picking from ${v.plan[0].id}` : v.task; end(); } return; }
    if (!v.ph) { v.ph = 1; v.reach = 1; fetch(); }
    if (go('reach', 0, .4)) { v.task = 'Carrying to pick station'; end(); }
  }
  // Inventory drones fly one aisle low and high, reading every pallet label they pass.
  stepDrone(v, dt) {
    if (!v.route.length) {
      v.v = 0; v.aisle = -1; v.battery = Math.min(97, v.battery + dt * 1.1); v.task = v.battery < 96 ? 'Charging on pad' : 'Ready on pad'; v.rest = (v.rest ?? 6 + v.i % 2 * 22) - dt; const call = this.scans.length && v.battery > 35;
      if (!call && (v.rest > 0 || v.battery < 70)) return;
      const busy = new Set(this.fleet.filter(o => o.kind === 'Forklift' && o.act).map(o => o.slot?.aisle)), a = call ? this.scans.shift() : this.pickOf(AISLES.map((_, i) => i).filter(i => !busy.has(i) && !this.fleet.some(o => o.aisle === i))); if (a === undefined) return;
      const z = AISLES[a], { x, z: pz } = v.pad; v.rest = 14 + this.rnd() * 14; v.aisle = a; v.trips++; v.seen = 0; v.task = `Scanning aisle ${FACES[2 * a + 1]}/${FACES[2 * a + 2]}`;
      v.route = [[x, 3.3, pz], [x, 3.3, z], [-25.6, 3.3, z], [-25.6, 5.4, z], [x, 5.4, z], [x, 5.4, pz], [x, .62, pz]]; return;
    }
    { const was = v.battery; v.battery = Math.max(6, was - dt * .55); v.used += was - v.battery; this.used.vehicles += (was - v.battery) / 100 * KWH.Drone; } const g = v.route[0], dx = g[0] - v.x, dy = g[1] - v.y, dz = g[2] - v.z, d = Math.hypot(dx, dy, dz);
    if (d < .05) { [v.x, v.y, v.z] = g; v.route.shift(); if (!v.route.length || v.route.length === 4) this.air = null; return; }
    // One drone at a time between the pads and the aisles; hover short of a forklift with its mast up.
    if ((v.route.length === 7 || (v.route.length === 3 && v.x > RACK_END - 2)) && this.air !== v) { if (this.air) { v.v = 0; return; } this.air = v; }
    if (v.route.length < 6 && this.ground.some(o => o.kind === 'Forklift' && o.slot && o.slot.aisle === v.aisle && o.slot.l && (o.lift > .6 || o.act === 'raise') && Math.sign(dx) * (o.x - v.x) > 2.6 && Math.sign(dx) * (o.x - v.x) < 3.4)) { v.v = 0; return; }
    const inside = v.x < RACK_END && Math.abs(v.z - AISLES[v.aisle]) < .1, max = Math.min(inside ? 3.4 : 2.4, .3 + d * 1.1); v.v += Math.max(-5 * dt, Math.min(2 * dt, max - v.v)); const m = Math.min(d, v.v * dt); v.x += dx / d * m; v.y += dy / d * m; v.z += dz / d * m;
    if (Math.hypot(dx, dz) > .3) { const want = Math.atan2(dx, dz), dh = Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h)); v.h += Math.sign(dh) * Math.min(Math.abs(dh), 2.4 * dt); }
    const p = Math.floor((v.x - RACK_X) / POS_W); if (!inside || p < 0 || p >= POS || p === v.p) return; v.p = p;
    for (const f of [2 * v.aisle + 1, 2 * v.aisle + 2]) for (let l = v.y < 4 ? 0 : 2; l < (v.y < 4 ? 3 : 4); l++) {
      const s = this.slots[(f * POS + p) * LEVELS + l]; if (s.gone) continue; s.seen = this.t; v.seen++;
      if (s.wrong !== undefined && !s.found) { s.found = true; s.foundAt = this.t; this.note(`${v.id} found a misplaced pallet in ${s.id}`, 'alert', { slot: s.i }); }
    }
  }

  // Everything that needs attention now, most urgent first.
  faults() {
    const F = [];
    for (const q of this.incidents) F.push({ sev: q.asked ? 'risk' : 'late', t: q.t, text: this.incidentText(q), sel: { inc: q.n }, act: q.asked ? null : 'send' });
    if (this.jam && !this.incidents.some(q => q.kind === 'belt')) F.push({ sev: 'late', t: this.jam.t, text: 'Belt stopped at the scanner', act: 'jam' });
    for (const m of this.motors) if (this.rates?.[m.line] === 0) F.push({ sev: 'late', t: this.stopT[m.line], text: `${m.name} stopped` });
    for (const s of this.slots) if (s.found) F.push({ sev: 'late', t: s.foundAt, text: `Pallet in ${s.id} belongs in ${this.slots[s.wrong].id}`, sel: { slot: s.i }, act: s.fixing ? null : 'move' });
    for (const v of this.fleet) if (v.kind !== 'Drone' && v.battery < 20 && v.act !== 'charge' && !v.down) F.push({ sev: 'risk', t: v.lowAt ?? 0, text: `${v.id} battery at ${Math.round(v.battery)}%`, sel: { veh: v.i }, act: v.bay === undefined && !v.wantCharge ? 'charge' : null });
    const back = this.returnFault(); if (back) F.push(back); F.push(...this.roadFaults());
    for (const p of this.lines.qa) F.push({ sev: 'check', t: p.qaT, text: `${p.id}: ${p.fault?.toLowerCase() ?? 'corrected'}`, sel: { parcel: p.id }, act: p.fixed ? null : 'label' });
    for (const p of this.parcels.values()) if (p.state === 'belt' && this.status(p) === 'late') F.push({ sev: 'late', t: p.promise, text: `${p.id} will miss its due time`, sel: { parcel: p.id } });
    return F;
  }
  stats() {
    let risk = 0, late = 0, belt = 0; for (const p of this.parcels.values()) if (p.state === 'belt') { belt++; const s = this.status(p); if (s === 'late') late++; if (s === 'risk') risk++; }
    const recent = this.buckets.slice(-6), n = recent.length || 1, loc = { full: 0, empty: 0, busy: 0, off: 0 }; for (const s of this.slots) if (!s.gone) loc[s.off ? 'off' : s.busy ? 'busy' : s.full ? 'full' : 'empty']++;
    return { belt, risk, late, loc, qa: this.lines.qa.length, perHour: Math.round(recent.reduce((a, b) => a + b, 0) / n * 60), onTime: this.results.length ? this.results.filter(Boolean).length / this.results.length : 1, docked: this.trucks.filter(k => k.state === 'docked').length, fill: this.fill(), moving: this.fleet.filter(v => v.v > .05).length };
  }
}
Object.assign(Sim.prototype, incidents, safety, team, returns, drill, road); Object.defineProperties(Sim.prototype, Object.getOwnPropertyDescriptors(staff));
