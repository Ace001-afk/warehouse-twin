// Loaded before everything else: an imported day has to be in place before the simulation and the screens are made.
import { useFeed } from './sim.js';
export const KEY = 'warehouse-day';
export let trouble = '';
const whole = f => f && Array.isArray(f.docks) && f.docks.length === 10 && f.docks.every(n => typeof n === 'string') && f.rows?.t?.length && ['d', 'due', 'id', 'kg', 'type'].every(k => f.rows[k]?.length === f.rows.t.length) && f.rows.d.every(d => Number.isInteger(d) && d >= 0 && d < 10) && [f.start, f.end, f.peak].every(Number.isFinite);
try { const f = JSON.parse(localStorage.getItem(KEY)); if (whole(f)) useFeed(f); else if (f) localStorage.removeItem(KEY); } catch (e) { trouble = e.message; }
