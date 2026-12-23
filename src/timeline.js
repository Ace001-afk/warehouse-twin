// The time bar: drag back through the shift, replay it, or carry on from an earlier moment.
const $ = s => document.querySelector(s), MARK = { alert: '#f0565b', good: '#1fd8ae', info: '#98a1aa' };
export function makeTimeline(A) {
  const { past, sim, hud } = A, bar = $('#track2'), tip = $('#ttip'); let drag = false, queued = null, sig = '';
  const pc = t => t / Math.max(1, past.end) * 100, at = e => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * past.end; };
  const seek = (t, rough) => past.seek(t, rough);
  bar.onpointerdown = e => { drag = true; bar.setPointerCapture(e.pointerId); seek(at(e), true); update(); };
  bar.onpointermove = e => { const t = at(e); hint(t); if (!drag) return; if (queued === null) requestAnimationFrame(() => { if (drag && queued !== null) { seek(queued, true); update(); } queued = null; }); queued = t; };
  bar.onpointerup = bar.onpointercancel = e => { if (!drag) return; drag = false; queued = null; if (e.pointerType !== 'mouse') tip.hidden = true; const t = at(e); if (t > past.end - 1.5) past.goLive(); else { seek(t); past.play(true); } update(); };
  bar.onpointerleave = () => { if (!drag) tip.hidden = true; };
  bar.onkeydown = e => { const d = { ArrowLeft: -10, ArrowRight: 10, PageDown: -50, PageUp: 50, Home: -1e9, End: 1e9 }[e.key]; if (!d) return; e.preventDefault(); if (d > 0 && sim.t + d >= past.end) past.goLive(); else seek(sim.t + d); update(); };
  function hint(t) { let m = null; const near = past.end * 9 / bar.clientWidth; for (const q of past.marks) if (Math.abs(q.t - t) < near && (!m || Math.abs(q.t - t) < Math.abs(m.t - t) || (q.kind === 'alert' && m.kind !== 'alert'))) m = q; const c = past.curve.findLast?.(c => c[0] <= t); tip.hidden = false; tip.textContent = m ? `${A.clock(m.t)}  ${m.text}` : `${A.clock(t)}  ${c ? c[1] : 0} at risk or late`; const w = bar.clientWidth, x = pc(t) / 100 * w, h = tip.offsetWidth / 2; tip.style.left = Math.max(h, Math.min(w - h, x)) + 'px'; }
  $('#tplay').onclick = () => { past.play(past.isLive ? false : undefined); update(); }; $('#tback').onclick = () => { seek(sim.t - 50); past.play(true); update(); };
  $('#tspeed').onclick = () => { if (past.isLive) return; past.setSpeed(past.speed === 1 ? 4 : past.speed === 4 ? 16 : 1); update(); }; $('#tlive').onclick = () => { past.goLive(); update(); }; $('#tgo').onclick = () => { past.resume(); hud.toast(`Carrying on from ${A.clock(sim.t)}. What came after has been cleared.`); update(); };
  function draw() { // the curve and event marks, at most twice a second
    const end = past.end, C = past.curve, k = [C.length, past.marks.length, Math.round(end / 3), bar.clientWidth].join(); if (k === sig) return; sig = k; const top = Math.max(10, ...C.map(c => c[1])), step = Math.max(1, Math.floor(C.length / 300)); let p = 'M0,40', x = 0;
    for (let i = 0; i < C.length; i += step) { let m = 0; for (let j = i; j < Math.min(C.length, i + step); j++) m = Math.max(m, C[j][1]); x = C[i][0] / end * 1000; p += `L${x.toFixed(1)},${(40 - m / top * 32).toFixed(1)}`; } $('#tarea').setAttribute('d', p + `L${x.toFixed(1)},40Z`);
    const M = past.marks.filter(m => m.kind === 'alert' || /raised|cleared|normal/.test(m.text)).slice(-60); $('#tmarks').replaceChildren(...M.map(m => { const i = document.createElement('i'); i.style.left = pc(m.t) + '%'; i.style.background = MARK[m.kind]; return i; }));
  }
  function update() {
    const live = past.isLive, p = live ? 100 : pc(sim.t); document.body.classList.toggle('past', !live); $('#tfill').style.width = p + '%'; $('#thead').style.left = p + '%'; bar.setAttribute('aria-valuenow', Math.round(p)); bar.setAttribute('aria-valuetext', live ? 'Live' : A.clock(sim.t));
    const on = live || past.playing; $('#tplay').setAttribute('aria-label', on ? 'Pause' : 'Play'); $('#tplay use').setAttribute('href', on ? '#i-pause' : '#i-play'); $('#tspeed').textContent = past.speed + '×'; $('#tspeed').disabled = live; $('#tlive').setAttribute('aria-pressed', live); $('#tgo').hidden = live; $('#tnow').textContent = A.clock(sim.t); $('#tstart').textContent = A.clock(0); draw();
  }
  past.changed = update; past.blocked = () => hud.toast('You are watching the past. Choose "Continue from here" to change what happens.');
  return { update };
}
