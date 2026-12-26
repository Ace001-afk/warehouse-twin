// Where things stand: rack rows, a passage through the racks, chargers, and which destination has which dock door. No page and no simulation here.
// Positions are metres on the floor: x runs west to east, z north to south.
export const BASE = { rows: [-49.8, -43.4, -37, -30.6, -24.2, -17.8, -11.4, -5], pass: null, bays: { z: -7.5, n: 6 }, docks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] };
// What fits. ROOM: between the middles of two rows, so that a forklift can turn in the aisle. pass: the rack bay (2.7 m) that is taken out of every row but the northern one.
export const ROOM = 6.2, NORTH = -54.6, SOUTH = -5, PASS_FROM = 5, PASS_TO = 18, BAY_TOP = -7.5, BAY_END = -23.4, BAY_GAP = 2.4, BAY_MIN = 2, BAY_MAX = 7;
const r1 = v => +v.toFixed(1), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const baysLow = n => r1(BAY_END + (n - 1) * BAY_GAP); // the furthest north the first of n chargers can stand
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const isBase = L => same(tidy(L), BASE);

// Makes any layout one that fits: a row that is moved too close pushes the next ones along.
export function tidy(L, held = -1) {
  const rows = L.rows.map(r1), n = clamp(Math.round(L.bays.n), BAY_MIN, BAY_MAX), N = rows.length; if (held >= 0) rows[held] = clamp(rows[held], NORTH + held * ROOM, SOUTH - (N - 1 - held) * ROOM);
  const from = held < 0 ? 0 : held; for (let i = from + 1; i < N; i++) rows[i] = Math.max(rows[i], rows[i - 1] + ROOM); for (let i = N - 1; i >= 0; i--) rows[i] = Math.min(rows[i], i === N - 1 ? SOUTH : rows[i + 1] - ROOM); for (let i = 0; i < N; i++) rows[i] = r1(Math.max(rows[i], i ? rows[i - 1] + ROOM : NORTH));
  return { rows, pass: L.pass === null || L.pass === undefined ? null : clamp(Math.round(L.pass), PASS_FROM, PASS_TO), bays: { z: r1(clamp(L.bays.z, baysLow(n), BAY_TOP)), n }, docks: [...L.docks] };
}
// Something read from storage or a link: is it a layout at all?
export const isLayout = L => !!L && Array.isArray(L.rows) && L.rows.length === 8 && L.rows.every(Number.isFinite) && L.rows.every((z, i) => !i || z > L.rows[i - 1]) && (L.pass === null || Number.isFinite(L.pass)) && Number.isFinite(L.bays?.z) && Number.isFinite(L.bays?.n) && Array.isArray(L.docks) && [...L.docks].sort((a, b) => a - b).join() === BASE.docks.join();
