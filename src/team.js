// A team whose size matters, for planning only: loaders walk between docks, pickers and checkers take time for each parcel. Without plans.team
// nothing here runs, and the live shift stays as it is. People work in displayed time, so a parcel that takes 15 s takes 15 s on the clock.
// Also here: robots that follow customer orders (plans.demand) and one belt standing still (plans.halt). Methods of Sim: import through sim.js only.
import { LINES, DISPLAY, CAP } from './sim.js';
export const TEAM = { load: 10, pick: 1, check: 2 }, OTHERS = { unload: 3, more: 4, back: 2 }; // more: supervisor, stock clerk and the two who fix incidents. back: people who check returns
export const TIMES = { load: 15, pick: 25, check: 180 }; // displayed seconds for each parcel
const WALK = 6 / 1.2 / 6, RESTOCK = 250; // one dock further (6 m) at 1.2 m/s, in simulated seconds of 6 displayed ones. RESTOCK: seconds until a picked location is filled again from the levels above

export const team = {
  startTeam() {
    const p = this.plans.team; this.team = null; if (!p) return; const c = { ...TIMES, ...p.times }, many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), t = {}; for (const k in TIMES) t[k] = c[k] / DISPLAY;
    this.team = { t, load: many(p.load, i => ({ at: Math.floor((i + .5) * 10 / p.load), go: 0, busy: 0 })), pick: many(p.pick, () => ({ busy: 0, has: false })), check: many(p.check, () => ({ busy: 0, on: null })), work: { load: 0, pick: 0, check: 0 }, missed: 0, n: 0 };
  },
  waiting(i) { const k = this.trucks[i], L = this.lines['d' + i]; return k.state === 'docked' && k.load < CAP && L.length && L[0].s > LINES['d' + i].len - 1.5 ? L.length + (k.cutoff < 30 ? 3 : 0) : 0; },
  put() { return this.day(-1e6 - ++this.team.n, () => this.add('pick')); }, // an imported parcel already waits at the gate, so there the picker only does the work: see feed() in sim.js
  hand(i) { const l = this.team.load.find(l => l.at === i && l.go <= 0 && l.busy <= 0); if (!l) return false; l.busy += this.team.t.load; return true; },
  drop() { this.pickQueue += 2; if (this.pickQueue > 8) { this.team.missed += this.pickQueue - 8; this.pickQueue = 8; } }, // a pallet brought to pickers who have no room left
  stepTeam(dt) {
    const { load, pick, check, t, work } = this.team, Q = this.lines.qa;
    for (const l of load) {
      if (l.busy > 0) { l.busy -= dt; work.load += dt; continue; } if (l.go > 0) { l.go -= dt; work.load += dt; continue; } if (this.waiting(l.at)) continue;
      let to = -1, top = 0; for (let i = 0; i < 10; i++) { const n = this.waiting(i); if (!n || load.some(o => o !== l && o.at === i)) continue; const v = n - Math.abs(i - l.at) * .3 + 3; if (v > top) { top = v; to = i; } } if (to >= 0) { l.go = Math.abs(to - l.at) * WALK; l.at = to; }
    }
    for (const p of pick) { if (p.busy > 0) { p.busy -= dt; work.pick += dt; if (p.busy > 0) continue; } if (p.has) { if (!this.put()) continue; p.has = false; } if (this.pickQueue > 0) { this.pickQueue--; p.has = true; p.busy += t.pick; } }
    for (const c of check) {
      if (c.on) { c.busy -= dt; work.check += dt; if (c.busy > 0) continue; const p = this.parcels.get(c.on); if (p) p.fixed = true; c.on = null; }
      const p = Q.find(p => !p.fixed && !check.some(o => o.on === p.id)); if (p) { c.on = p.id; c.busy = p.fault === 'Dock lane full' ? t.check / 3 : t.check; }
    }
  },

  // The next order a robot can pick. where: the location of each product, by its original location. Orders that have to wait keep their place.
  order(load, shut) {
    const D = this.plans.demand; if (!this.orders) { this.orders = []; this.refill = []; let a = 0; this.sum = D.weight.map(w => a += w); }
    this.refill = this.refill.filter(q => { const s = this.slots[q.i]; if (this.t < q.t || s.busy) return true; if (!s.full) { s.full = true; this.dirtySlots.add(q.i); } return false; });
    const ok = i => { const s = this.slots[i]; return s.full && !s.busy && !s.off && !shut.includes(s.aisle) && load[s.aisle] < 3; }, take = i => { this.refill.push({ i, t: this.t + RESTOCK }); return this.slots[i]; };
    for (let k = 0; k < this.orders.length; k++) if (ok(D.where[this.orders[k]])) return take(D.where[this.orders.splice(k, 1)[0]]);
    while (this.orders.length < 40) { const r = this.chance() * this.sum[this.sum.length - 1]; let a = 0, b = this.sum.length - 1; while (a < b) { const m = (a + b) >> 1; if (this.sum[m] > r) b = m; else a = m + 1; } if (ok(D.where[a])) return take(D.where[a]); this.orders.push(a); } return null;
  },
};
