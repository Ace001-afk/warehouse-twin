// Loaded before everything else: the layout and an imported day have to be in place before the simulation and the screens are made.
import { useFeed, setLayout, LAYOUT } from './sim.js';
import { FEED } from './feed.js';
import { isLayout, isBase } from './layout.js';
export const KEY = 'warehouse-day', PLACE = 'warehouse-layout';
export let trouble = '';
// A new worker starts with the usual building and the demo's parcels, so tell it what is in use here.
export const setUp = w => { if (FEED) w.postMessage({ feed: FEED }); if (!isBase(LAYOUT)) w.postMessage({ layout: LAYOUT }); return w; };
const whole = f => f && Array.isArray(f.docks) && f.docks.length === 10 && f.docks.every(n => typeof n === 'string') && f.rows?.t?.length && ['d', 'due', 'id', 'kg', 'type'].every(k => f.rows[k]?.length === f.rows.t.length) && f.rows.d.every(d => Number.isInteger(d) && d >= 0 && d < 10) && [f.start, f.end, f.peak].every(Number.isFinite);
try { const f = JSON.parse(localStorage.getItem(KEY)); if (whole(f)) useFeed(f); else if (f) localStorage.removeItem(KEY); } catch (e) { trouble = e.message; }
try { const l = JSON.parse(localStorage.getItem(PLACE)); if (isLayout(l)) setLayout(l); else if (l) localStorage.removeItem(PLACE); } catch (e) { console.warn(e); }
