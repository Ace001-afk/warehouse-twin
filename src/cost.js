// What a shift costs. Only sums, no page: the finder's tests and workers use it too. Wages and rent are left out, since no plan here changes them.
export const PRICES = [['kwh', 'Electricity, per kWh'], ['robot', 'Robot, per hour'], ['forklift', 'Forklift, per hour'], ['late', 'Each late parcel'], ['full', 'Each parcel turned away']];
export const PARTS = [['robots', 'Robots'], ['forklifts', 'Forklifts'], ['late', 'Late parcels'], ['energy', 'Energy'], ['full', 'Parcels turned away']];
export const SAMPLE = { $: { kwh: .2, robot: 4, forklift: 9, late: 5, full: 2 }, '€': { kwh: .25, robot: 4, forklift: 9, late: 5, full: 2 }, '£': { kwh: .25, robot: 3.5, forklift: 8, late: 4, full: 2 }, '₹': { kwh: 9, robot: 250, forklift: 500, late: 150, full: 60 } };
// m: kWh, late parcels and turned away parcels, in an hour or in the whole shift. hours: how long the vehicles are paid for.
export function costs(m, p, hours = 1) { const c = { robots: m.robots * p.robot * hours, forklifts: m.forklifts * p.forklift * hours, late: m.late * p.late, energy: m.kwh * p.kwh, full: m.full * p.full }; c.total = PARTS.reduce((a, [k]) => a + c[k], 0); return c; }
export const costOf = (m, p) => costs(m, p).total;
export function money(v, cur) { const a = Math.abs(v), d = a >= 99.95 ? 0 : 2; return (v < 0 && a >= .005 ? '-' : '') + cur + a.toLocaleString(cur === '₹' ? 'en-IN' : 'en', { minimumFractionDigits: d, maximumFractionDigits: d }); }
