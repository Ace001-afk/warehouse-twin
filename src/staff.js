// The people who work the shift: truck loaders, unloaders, a picker, label checkers, a supervisor and a stock clerk. They follow what the belts and
// trucks really do and never change it, so results stay the same with or without them. They keep off the lanes and aisles, which belong to vehicles.
// These are methods of Sim: import them through sim.js only.
import { DOCKS, LINES } from './sim.js';
const PACE = 1.4, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), W = -Math.PI / 2;
// Where the supervisor stops along the main belt, and the clerk's round between the goods waiting at the inbound and outbound side. look: stop here, facing this way.
const ROUND = [-5, 8, 21, 33, 45, 54].map(x => ({ x, z: 5.5, look: 0 })), COUNT = [{ x: -29.6, z: 15.7, look: 0 }, { x: -26.2, z: 15.7 }, { x: -26.2, z: 18, look: W }, { x: -14.2, z: 15.4, look: -W }, { x: -14.2, z: 12.6 }, { x: -10.6, z: 12.6, look: 0 }];
const PALLET = { x: -18.75, z: 3.6, h: Math.PI }, BELT = { x: -19.2, z: 4.15, h: W };

export const staff = {
  startStaff() {
    const P = [...DOCKS.map((d, i) => ({ id: `Loader ${i + 1}`, role: 'load', dock: i, x: d.x + .88, z: 20.85, h: W, base: 0, seen: 0 })),
      ...[['in0', 1.05, 0], ['main', 8.95, Math.PI], ['in2', 14.95, Math.PI]].map(([line, z, h], i) => ({ id: `Unloader ${i + 1}`, role: 'unload', line, x: -34.6, z, h, face: h, base: h, seen: null })),
      { id: 'Picker 1', role: 'pick', ...PALLET, base: 0, seen: null, side: 0 },
      ...[2.4, -.8].map((z, i) => ({ id: `Checker ${i + 1}`, role: 'check', x: 57.25, z, h: W, base: i ? 0 : Math.PI, on: null })),
      { id: 'Supervisor', role: 'lead', x: 21, z: 5.5, h: 0, base: 0, at: 2, way: 1 }, { id: 'Stock clerk', role: 'stock', x: -29.6, z: 15.7, h: 0, base: 0, at: 0, way: 1 }];
    this.staff = P.map((p, i) => ({ i, n: 0, busy: 0, rest: 6 + i % 4, dist: 0, walking: false, pose: null, ...p }));
  },
  // Everyone on the floor in one list: the two who fix incidents first.
  get people() { return [...this.crew, ...this.staff]; },
  doing(p) {
    if (this.drill) return p.off ? 'Not on shift' : this.drill.back !== null ? 'Walking back to work' : ({ wait: 'Hears the alarm', go: 'Walking to an exit', out: 'Leaving the building', safe: 'Safe outside' })[this.drill.A[this.people.indexOf(p)]?.state] ?? 'Hears the alarm';
    if (p.home) { const q = this.incidents.find(q => q.n === p.inc); return q ? `${p.state === 'working' ? 'Fixing' : 'On the way'}: ${q.kind === 'belt' ? 'the jammed scanner' : q.kind === 'robot' ? this.fleet[q.veh].id : 'the fallen boxes'}` : p.state === 'home' ? 'Ready for the next incident' : 'Walking back'; }
    if (p.role === 'load') { const t = this.trucks[p.dock]; return t.state !== 'docked' ? 'Waiting for the next truck' : p.busy > 0 ? `Loading ${t.id}` : `Ready to load ${t.id}`; }
    if (p.role === 'unload') return p.busy > 0 ? 'Putting parcels on the belt' : this.jam ? 'Waiting for the belt to start' : 'Waiting for the next parcel';
    if (p.role === 'pick') return p.pose ? 'Moving goods to the pick belt' : 'Waiting for the next pallet';
    if (p.role === 'check') return p.on ? `Checking ${p.on}` : 'No labels to check';
    if (p.role === 'back') return p.off ? 'Not on shift' : p.phase === 'check' ? `Checking ${p.on}` : p.phase === 'carry' ? `Sorting ${p.on}` : p.phase === 'home' ? 'Walking back to the bench' : 'Waiting for returns';
    if (p.role === 'lead') return this.jam ? 'At the stopped belt' : p.walking ? 'Walking along the main belt' : 'Checking the main belt';
    return p.walking ? 'Walking to the next pallets' : 'Counting pallets';
  },
  // One step towards a point. True once there and turned the right way.
  go(p, x, z, h, dt) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), m = Math.min(d, PACE * dt), turn = wrap((d > .02 ? Math.atan2(dx, dz) : h) - p.h); p.h = wrap(p.h + Math.sign(turn) * Math.min(Math.abs(turn), 6 * dt)); p.walking = d > .02;
    if (!p.walking) return Math.abs(turn) < .05; if (Math.abs(turn) < 1) { p.x += dx / d * m; p.z += dz / d * m; p.dist += m; } return false;
  },
  stepStaff(dt) {
    for (const p of this.staff) {
      if (p.role === 'back') continue; // see returns.js
      p.busy = Math.max(0, p.busy - dt);
      if (p.role === 'load') { // beside the end of the dock lane, further back while there is no truck
        const t = this.trucks[p.dock], x = DOCKS[p.dock].x, here = t.state === 'docked' || (t.state === 'arriving' && t.back); if (t.load > p.seen) { p.n += t.load - p.seen; p.busy = 1.1; } p.seen = t.load;
        const there = here ? this.go(p, x + .88, 20.85, p.busy > 0 && p.busy < .75 ? -.45 : W, dt) : this.go(p, x + 1.45, 18, 0, dt); p.pose = p.busy > 0 && !p.walking && (there || here) ? 'lift' : null;
      } else if (p.role === 'unload') { // each new parcel on this belt has just come off the trailer outside
        const L = this.lines[p.line], q = L[L.length - 1]; if (q && q.s < 2 && q.id !== p.seen && q.born > this.t - 1) { p.seen = q.id; p.n++; p.busy = 1.6; } this.go(p, p.x, p.z, p.busy > 1 ? W : p.face, dt); p.pose = p.busy > 0 ? 'lift' : null;
      } else if (p.role === 'pick') {
        const L = this.lines.pick, q = L[L.length - 1]; if (q && q.id !== p.seen) { p.seen = q.id; p.n++; } if (!p.busy && (this.pickQueue > 0 || (q && q.s < .6))) p.busy = 2.4;
        if (p.busy > 0 || p.side) { const s = p.side ? BELT : PALLET; if (this.go(p, s.x, s.z, s.h, dt)) { p.hold = (p.hold ?? .5) - dt; if (p.hold <= 0) { p.side = p.side ? 0 : 1; p.hold = .5; } } p.pose = 'lift'; } else { this.go(p, PALLET.x, PALLET.z, 0, dt); p.pose = null; }
      } else if (p.role === 'check') {
        const Q = this.lines.qa; if (p.on && !Q.some(q => q.id === p.on)) { p.on = null; p.n++; } p.on ??= Q.find(q => q.s > LINES.qa.len * .15 && !this.staff.some(o => o.on === q.id))?.id ?? null; p.pose = p.on ? 'desk' : null;
      } else {
        const R = p.role === 'lead' ? ROUND : COUNT; if (p.role === 'lead' && this.jam) { p.pose = this.go(p, -6.4, 5.5, 0, dt) ? 'note' : null; p.at = 0; p.way = 1; continue; } // stands with whoever clears the scanner
        const g = R[p.at], there = this.go(p, g.x, g.z, g.look ?? p.h, dt); p.pose = p.walking || g.look === undefined ? null : 'note'; if (g.look !== undefined) { if (!there || (p.rest -= dt) > 0) continue; p.n++; } else if (p.walking) continue;
        p.rest = 7 + (p.n * 5) % 6; if (!R[p.at + p.way]) p.way = -p.way; p.at += p.way;
      }
    }
  },
};
