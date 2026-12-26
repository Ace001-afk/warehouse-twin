// The loading screen: a wire drawing of the warehouse that is scanned in from left to right, as far as the loading has come.
const $ = s => document.querySelector(s), X = -47.0, W = 132.3, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let goal = 0, now = 0, last = 0, on = false, dead = false;
function draw() { const n = Math.round(now * 100); if (!$('#load')) return; $('#lcut').setAttribute('width', (now * W).toFixed(2)); $('#lscan').setAttribute('transform', `translate(${(now * W).toFixed(2)})`); $('#lnum b').textContent = n; $('#lnum').setAttribute('aria-valuenow', n); }
function step(t) { const dt = Math.max(0, Math.min(.1, (t - last) / 1000)); last = t; now = Math.min(goal, now + Math.max(.12, (goal - now) * 5) * dt); draw(); on = now < goal && !!$('#load'); if (on) requestAnimationFrame(step); }
// part: 0 to 1, never backwards. The number runs after it smoothly.
export function loaded(part, say) { if (dead) return; if (say && $('#load p')) $('#load p').textContent = say; goal = Math.max(goal, Math.min(1, part)); if (still) { now = goal; draw(); } else if (!on) { on = true; last = performance.now(); requestAnimationFrame(step); } }
// Lets the screen show the last step before the page is busy again. Gives up waiting in a hidden tab.
export const shown = async (most = 600) => { const end = performance.now() + most; do await new Promise(r => setTimeout(r, 20)); while (now < goal && performance.now() < end); };
export function failed(say) { dead = true; goal = now; $('#load')?.classList.add('bad'); if ($('#load p')) $('#load p').textContent = say; }
draw();
