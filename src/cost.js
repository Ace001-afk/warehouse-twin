// What a shift costs. Only sums, no page: the finder's tests and workers use it too. Rent is left out, since no plan here changes it.
import { TEAM, OTHERS } from './team.js';
export const PRICES = [['kwh', 'Electricity, per kWh'], ['robot', 'Robot, per hour'], ['forklift', 'Forklift, per hour'], ['late', 'Each late parcel'], ['full', 'Each parcel turned away'],
  // set on the improvement pages: pay by the hour, upkeep, and carbon
  ['wload', 'Loader or unloader, per hour', 'pay'], ['wpick', 'Picker, per hour', 'pay'], ['wcheck', 'Checker, per hour', 'pay'], ['wmore', 'Other staff, per hour', 'pay'],
  ['vehserve', 'Planned service, vehicle', 'fix'], ['vehfix', 'Repair after a breakdown, vehicle', 'fix'], ['beltserve', 'Planned service, belt motor', 'fix'], ['beltfix', 'Repair after a breakdown, belt motor', 'fix'],
  ['co2', 'CO₂ from grid power, per kWh', 'air', 'kg'], ['sun', 'Own solar power, share of use', 'air', '%']];
export const PARTS = [['wages', 'Wages'], ['robots', 'Robots'], ['forklifts', 'Forklifts'], ['late', 'Late parcels'], ['energy', 'Energy'], ['full', 'Parcels turned away']];
export const SAMPLE = { $: { kwh: .2, robot: 4, forklift: 9, late: 5, full: 2, wload: 18, wpick: 18, wcheck: 19, wmore: 24, vehserve: 150, vehfix: 600, beltserve: 300, beltfix: 1200, co2: .37, sun: 0 }, '€': { kwh: .25, robot: 4, forklift: 9, late: 5, full: 2, wload: 16, wpick: 16, wcheck: 17, wmore: 21, vehserve: 150, vehfix: 600, beltserve: 300, beltfix: 1200, co2: .21, sun: 0 }, '£': { kwh: .25, robot: 3.5, forklift: 8, late: 4, full: 2, wload: 13, wpick: 13, wcheck: 14, wmore: 18, vehserve: 130, vehfix: 500, beltserve: 250, beltfix: 1000, co2: .18, sun: 0 }, '₹': { kwh: 9, robot: 250, forklift: 500, late: 150, full: 60, wload: 110, wpick: 120, wcheck: 130, wmore: 160, vehserve: 3000, vehfix: 12000, beltserve: 6000, beltfix: 25000, co2: .71, sun: 0 } };
export const wages = (p, t = TEAM) => (t.load + OTHERS.unload) * p.wload + t.pick * p.wpick + t.check * p.wcheck + OTHERS.more * p.wmore; // everyone on shift, for an hour
// m: kWh, late parcels and turned away parcels, in an hour or in the whole shift. hours: how long the vehicles are paid for.
export function costs(m, p, hours = 1) { const c = { wages: wages(p) * hours, robots: m.robots * p.robot * hours, forklifts: m.forklifts * p.forklift * hours, late: m.late * p.late, energy: m.kwh * p.kwh, full: m.full * p.full }; c.total = PARTS.reduce((a, [k]) => a + c[k], 0); return c; }
export const costOf = (m, p) => costs(m, p).total;
export function money(v, cur) { const a = Math.abs(v), d = a >= 99.95 ? 0 : 2; return (v < 0 && a >= .005 ? '-' : '') + cur + a.toLocaleString(cur === '₹' ? 'en-IN' : 'en', { minimumFractionDigits: d, maximumFractionDigits: d }); }
