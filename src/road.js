// Weather and traffic. Rain and busy roads delay the trucks that come to load here and the trailers that bring goods in.
// The delays depend only on the shift and the trip, never on the shift's own dice, so with dry, clear roads everything runs exactly as it does without this file.
import { DOCKS } from './sim.js';
export const RAIN = ['Dry', 'Rain', 'Storm'], TRAFFIC = ['Clear', 'Busy', 'Jammed'], EARLY = [0, 10, 20], SPARES = [0, 2, 4];
const MIN = 10; // seconds of simulation in a displayed minute
const TRAILER = 420, LANES = ['main', 'in0', 'in2']; // an inbound trailer is emptied in 42 minutes
const LEAST = 80; // a late truck gets at least 8 minutes to load
const dice = (...a) => { let h = 2166136261; for (const x of a) { h = Math.imul(h ^ x, 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 16), 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Minutes of delay for one trip: [chance, least, most] for each step of rain and traffic.
const WET = [[0, 0, 0], [.6, 2, 7], [.9, 5, 16]], SLOW = [[0, 0, 0], [.65, 3, 10], [.75, 9, 32]];
export function delay(road, seed, ...trip) { let m = 0; [[WET, road.rain], [SLOW, road.jam]].forEach(([T, k], i) => { const [chance, a, b] = T[k]; if (dice(seed, i, 1, ...trip) < chance) m += a + (b - a) * dice(seed, i, 2, ...trip) ** 1.5; }); return Math.round(m); }
export const roadText = r => !r.rain && !r.jam ? 'Dry, clear roads' : [r.rain && RAIN[r.rain], r.jam && `${TRAFFIC[r.jam].toLowerCase()} roads`].filter(Boolean).join(' and ').replace(/^./, c => c.toUpperCase());

export const road = {
  startRoad() { this.road = { rain: 0, jam: 0, early: 0, spares: 0, fill: false, out: [], sum: { trucks: 0, late: 0, minutes: 0, most: 0, spare: 0, trailers: 0, short: 0 }, lanes: LANES.map((line, i) => ({ line, n: 0, next: 60 + i * 140, until: 0, min: 0, owed: [] })), ...this.plans.road }; },
  // o: what changes. rain and jam: 0 to 2. early: minutes that trucks are booked ahead. spares: trucks that stand ready in the yard. fill: late trucks leave later instead of part empty.
  setRoad(o) {
    const R = this.road, was = roadText(R); Object.assign(R, o); if (roadText(R) !== was) this.note(R.rain || R.jam ? `${roadText(R)}: trucks may be late` : 'The roads are dry and clear again');
    if ('early' in o) this.note(o.early ? `Trucks are booked ${o.early} minutes early` : 'Trucks are booked for the usual time'); if ('spares' in o) this.note(o.spares ? `${o.spares} spare trucks stand ready` : 'No spare trucks'); if ('fill' in o) this.note(o.fill ? 'Late trucks wait until they are loaded' : 'Late trucks keep their leaving time');
  },
  grip() { return [1, .85, .7][this.road.rain]; }, // trucks drive slower in the rain
  sparesLeft() { return Math.max(0, this.road.spares - this.road.out.length); },
  // A truck has left, so the next one is due at this dock now.
  nextTruck(k) {
    const R = this.road; k.due = k.eta = this.t; k.delay = 0; k.spare = false; if (!R.rain && !R.jam) return; R.sum.trucks++;
    const m = Math.max(0, delay(R, this.seed, k.i, k.trip ?? 0) - R.early); if (m < 1) return;
    if (m >= 5 && this.sparesLeft() > 0) { R.out.push(this.t + m * MIN); R.sum.spare++; k.spare = true; this.note(`A spare truck takes over for ${DOCKS[k.i].city}, the usual one is ${m} min late`, 'good', { dock: k.i }); return; }
    k.delay = m; k.eta = this.t + m * MIN; R.sum.late++; R.sum.minutes += m; R.sum.most = Math.max(R.sum.most, m); if (m >= 5) this.note(`Truck for ${DOCKS[k.i].city} is ${m} min late`, 'warn', { dock: k.i });
  },
  // Seconds a truck that has just docked stays. A late one keeps its leaving time, unless it may wait.
  stay(k, usual, planned) { if (!k.delay || this.road.fill) return usual; const s = Math.max(LEAST, planned ?? usual - k.delay * MIN); if (s < usual - 30) this.road.sum.short++; return s; },
  // Inbound: is the trailer for this belt still on the road?
  awaited(line) { return this.t < (this.road.lanes.find(q => q.line === line)?.until ?? 0); },
  owe(line, n) { const q = this.road.lanes.find(q => q.line === line); if (this.t >= q.until && !q.owed.length || q.owed.length > 160) return false; q.owed.push([n, this.t]); return true; },
  stepRoad() {
    const R = this.road; if (R.out.length) R.out = R.out.filter(t => t > this.t);
    for (const [i, q] of R.lanes.entries()) {
      if (this.t >= q.next) { q.next = this.t + TRAILER; q.n++; const m = R.rain || R.jam ? delay(R, this.seed, 100 + i, q.n) : 0; if (m > 1) { q.until = this.t + m * MIN; q.next = Math.max(q.next, q.until + 60); q.min = m; R.sum.trailers++; if (m >= 5) this.note(`Inbound trailer ${i + 1} is ${m} min late`, 'warn'); } }
      if (q.owed.length && this.t >= q.until) { const L = this.lines[q.line]; if (!L.length || L.at(-1).s > 1.4) { const [n, born] = q.owed[0]; this.day(n, () => { if (this.plans.sameDay) this.rnd(); const p = this.add(q.line); if (p) { q.owed.shift(); p.promise -= this.t - born; } }); } } // the late goods come off as fast as the belt takes them, but are still due when they were
    }
  },
  roadFaults() {
    const F = []; for (const k of this.trucks) if (k.state === 'away' && k.delay >= 5 && k.eta - this.t > MIN) F.push({ sev: 'late', away: true, t: k.due, text: `Truck for ${DOCKS[k.i].city} is ${k.delay} min late`, sel: { dock: k.i } });
    this.road.lanes.forEach((q, i) => { if (this.t < q.until && q.min >= 5) F.push({ sev: 'late', away: true, t: q.until - q.min * MIN, text: `Inbound trailer ${i + 1} is ${q.min} min late` }); }); return F;
  },
};
