// Near misses between vehicles and people. This only watches: it changes nothing, so a shift goes the same with or without it.
// These are methods of Sim: import them through sim.js only.
import { DIM, ACC } from './traffic.js';
import { AISLES, ROWS_Z, PASS, FACES, RACK_END, RACK_X, DOCKS } from './sim.js';
export const CLOSE = 1.2, SERIOUS = .75, FAST = 1; // metres between them, and metres a second. Slower than that is normal work next to a vehicle.
export const SLOW = .9; // how fast vehicles may pass someone when they are told to be careful
export const stopping = v => v * v / (2 * ACC); // metres it takes to stop from this speed
const BODY = .25, ROOM = 1.3;

export function area(x, z) {
  if (z > .8) return 'Pick station'; if (Math.abs(z + 1.5) < 2.4) return x < -20 ? 'South lane, west end' : x > 38 ? 'South lane, east end' : 'South lane'; if (x < -30) return 'Chargers'; if (x < RACK_X) return 'West lane'; if (x > RACK_END) return 'East lane'; if (PASS && Math.abs(x - PASS.x) < 1.35 && z > ROWS_Z[1] - 1.2) return 'Middle passage';
  return `Aisle ${aisleAt(z)}`;
}
const aisleAt = z => { let a = 0; AISLES.forEach((q, i) => { if (Math.abs(q - z) < Math.abs(AISLES[a] - z)) a = i; }); return `${FACES[2 * a + 1]}/${FACES[2 * a + 2]}`; };
// The same, but close enough to walk to.
export function place(x, z) { const a = area(x, z); return a === 'East lane' || a === 'West lane' || a === 'Middle passage' ? `${a}, by aisle ${aisleAt(z)}` : a === 'South lane' ? `South lane, across from dock ${Math.max(1, Math.min(DOCKS.length, Math.round(x / 6) + 1))}` : a; }

// From someone's side to the nearest side of a vehicle.
export function gapTo(x, z, v) {
  const D = DIM[v.kind], s = Math.sin(v.h), c = Math.cos(v.h), dx = x - v.x - s * D.axle, dz = z - v.z - c * D.axle, a = dx * s + dz * c, b = Math.abs(dx * c - dz * s); return Math.max(0, Math.hypot(Math.max(0, a - D.f, -a - D.r), Math.max(0, b - D.w)) - BODY);
}
// Near misses close together count as one spot, the worst spot first.
export function spots(L, r = 5) {
  const left = [...L], out = []; while (left.length) {
    let best = null; for (const q of left) { const N = left.filter(o => Math.hypot(o.x - q.x, o.z - q.z) <= r), w = N.reduce((a, o) => a + (o.gap < SERIOUS ? 2 : 1), 0); if (!best || w > best.w) best = { N, w }; }
    const { N, w } = best, x = N.reduce((a, o) => a + o.x, 0) / N.length, z = N.reduce((a, o) => a + o.z, 0) / N.length; out.push({ name: place(x, z), n: N.length, serious: N.filter(o => o.gap < SERIOUS).length, x, z, w }); for (const o of N) left.splice(left.indexOf(o), 1);
  } return out;
}

export const safety = {
  startSafety() { this.near = []; this.passing = []; this.gentle = []; },
  // The most a careful vehicle may drive: slow beside a person, and ahead of that no faster than it can brake while the person walks towards it. Someone it has already passed does not count.
  topSpeed(v) {
    let top = Infinity; const way = v.rev ? -1 : 1, s = Math.sin(v.h), c = Math.cos(v.h), D = DIM[v.kind], tail = v.rev ? D.f : D.r;
    for (const p of this.people) { const dx = p.x - v.x - s * D.axle, dz = p.z - v.z - c * D.axle; if (Math.abs(dx) > 7 || Math.abs(dz) > 7 || (dx * s + dz * c) * way < -tail - .3) continue; top = Math.min(top, Math.sqrt(SLOW * SLOW + ACC * Math.max(0, gapTo(p.x, p.z, v) - ROOM))); } return top;
  },
  // Follows everyone who is next to a vehicle, and judges it once they are apart again: by the gap and the speed at the closest moment. Slowing down to stop beside someone is no near miss.
  stepSafety() {
    const people = this.people, P = this.passing; for (const v of this.ground) for (let i = 0; i < people.length; i++) {
      const p = people[i]; if (Math.abs(p.x - v.x) > 4.5 || Math.abs(p.z - v.z) > 4.5) continue; const [ax, az] = p.home ? this.aside(p) : [0, 0], x = p.x + ax, z = p.z + az, gap = gapTo(x, z, v); if (gap >= CLOSE) continue;
      let q = P.find(q => q.veh === v.i && q.who === i); if (!q) P.push(q = { veh: v.i, who: i, gap: Infinity }); q.last = this.t; if (gap < q.gap - 1e-6 || (gap < q.gap + 1e-6 && v.v > q.v)) Object.assign(q, { gap, v: v.v, t: this.t, x, z });
    }
    for (let i = P.length - 1; i >= 0; i--) { const { last, ...q } = P[i]; if (this.t - last < 1) continue; P.splice(i, 1); if (q.v <= FAST) { if (q.v > .3 && people[q.who].role !== 'pick') this.gentle.push({ gap: q.gap, v: q.v }); continue; } this.near.push({ n: this.near.length + 1, ...q }); if (q.gap < SERIOUS) this.note(`${this.fleet[q.veh].id} passed ${people[q.who].id} at ${q.gap.toFixed(1)} m: ${place(q.x, q.z)}`, 'warn', { veh: q.veh }); }
  },
};
