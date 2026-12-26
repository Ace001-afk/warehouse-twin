// The guided tour: a voice explains each feature while the camera flies there and the right page opens. Captions show every word, so it also works without sound.
import { FEED } from './feed.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, KEY = 'warehouse-tour';
const icon = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
// name, seconds of speech, words. What each stop does is in steps below.
export const STOPS = [
  ['Welcome', 15.5, 'Welcome to the Halden warehouse. This is a digital twin: a working copy of a warehouse that you can explore and test. Everything here is simulated, so you can try anything. Let me show you around.'],
  ['Today’s numbers', 7.9, 'These numbers show how the shift is going: parcels on time, parcels per hour, and how full the storage is.'],
  ['Storage', 9.6, 'Over three thousand pallet places fill these aisles. Robots and forklifts bring pallets in and out, while drones check the labels.'],
  ['Sorting', 10.3, 'Parcels arrive on these belts. A scanner reads each label and sends the parcel to the right dock. Tap any parcel to follow its journey.'],
  ['Docks and yard', 6.9, 'Ten docks load trucks for ten cities. The boards show how full each truck is and when it leaves.'],
  ['Ask the warehouse', 7.2, 'Have a question? Just type or say it. Try: which trucks are late?'],
  ['Alerts and autopilot', 12.5, 'When something needs attention, it appears here. The twin looks ahead, tests a fix, and suggests it. You decide, or let the autopilot act alone.'],
  ['Cause a problem', 11.5, 'Now break something. Stop a belt, drop some boxes, or stop a robot. Traffic finds another way, and a worker comes to fix it.'],
  ['Rewind', 6.9, 'Missed what happened? Rewind the shift, watch it again, and carry on from any moment.'],
  ['Weather and traffic', 6.5, 'Rain and busy roads make trucks late. See how the plan copes, and which answer helps most.'],
  ['Safety and fire drill', 9.8, 'The safety view marks where vehicles come too close to people. The fire drill shows how fast everyone gets out, and where they crowd.'],
  ['Better plans', 7.3, 'Set a goal, and the twin searches hundreds of plans for the best one. Or compare two plans side by side.'],
  ['Team, storage and layout', 10.3, 'Find the cheapest team that still loads on time. Move fast sellers closer to the belts. Even move the racks, and test the new layout first.'],
  ['Returns', 8.3, 'Here, returned items are checked. They go back to the shelf, to the maker, or to recycling.'],
  ['Cost, carbon and breakdowns', 7.1, 'See what each parcel costs, in rupees and in carbon, and which machine may fail next.'],
  ['Your own data', 13.9, 'Finally, make it yours. Load your own file or a live link, and save the shift report as a PDF. That’s the tour. Now it’s your turn.'],
];
export const file = i => `tour/${String(i + 1).padStart(2, '0')}.mp3`;
export function makeTour({ sim, past, hud, panel, view, goTo, goAt, select, cam, still }) {
  const box = $('#tour'), ring = $('#tourring'), voice = new Audio(), music = new Audio(); voice.preload = music.preload = 'none'; music.loop = true;
  let at = -1, on = false, paused = false, sound = true, tune = true, clock = 0, said = 0, steps = [], undo = [], last = 0, target = null, mute = false, gap = 0;
  const wide = () => hud.wide(), press = q => $(q)?.click(), ours = () => !FEED && !past.follow; // with real data, the tour leaves the shift alone
  const clean = () => { for (const f of undo.splice(0)) f(); target = null; panel.escape(); panel.sheet(false); select(null); if (!past.isLive) past.goLive(); if (wide() && document.body.classList.contains('sub')) press('#tabs [data-tab=tools]'); };
  const page = n => panel.page(n), scene = n => { panel.sheet(false); view(n); }, far = () => cam.orbit && !cam.orbit.of || view('overview');
  // Each stop: [second, what happens]. On a phone a page covers the scene, so the scene comes first.
  const plan = [
    () => [[0, () => scene('overview')]],
    () => [[0, () => { far(); if (!wide()) page('now'); target = '#kpi'; }]],
    () => [[0, () => scene('racks')], [4.2, () => { const i = sim.fleet.findIndex(v => v.kind === 'Forklift' && v.carry), k = i >= 0 ? i : sim.fleet.findIndex(v => v.kind === 'Forklift'); goTo({ veh: k }); }]],
    () => [[0, () => scene('sorting')], [6.6, () => press('#track')]],
    () => [[0, () => scene('docks')], [3.6, () => view('yard')]],
    () => [[0, () => { scene('overview'); target = '#find'; }], [4.6, () => { panel.ask('Which trucks are late?'); $('#q')?.blur(); }]],
    () => [[0, () => { scene('overview'); page('alerts'); target = wide() ? '#side' : null; }], [5.2, () => { const p = $('#pilot'); const s = $('#side'); s.scrollBy({ top: p.getBoundingClientRect().top - s.getBoundingClientRect().top - 150, behavior: still ? 'auto' : 'smooth' }); target = '#pilot'; }]],
    () => [[0, () => { scene('overview'); page('try'); target = '#t-try .pair'; }], [3.8, () => { target = null; const old = sim.incidents[0]; if (!ours() || old) { panel.sheet(false); return old && select({ inc: old.n }, true); } const r = panel.trouble('boxes'); if (r?.r?.n) steps.push([8.4, () => { if (sim.incidents.some(q => q.n === r.r.n && !q.asked)) panel.ops.sendWorker(r.r.n); }]); }]],
    () => [[0, () => { panel.sheet(false); if (!wide() && !document.body.classList.contains('tl')) { press('#rw'); undo.push(() => document.body.classList.contains('tl') && press('#rw')); } view('overview'); target = '#tl'; }], [1.8, () => { past.seek(Math.max(0, past.end - 60)); past.play(true); }], [5.4, () => past.goLive()]],
    () => [[0, () => { panel.sheet(false); if (ours()) { const { rain, jam } = sim.road; undo.push(() => { if (!past.isLive) past.goLive(); sim.setRoad({ rain, jam }); }); sim.setRoad({ rain: 2, jam: 1 }); } view('yard'); if (wide()) page('road'); }], [3.4, () => { page('road'); target = wide() ? '#t-road' : null; }]],
    () => [[0, () => { scene('overview'); press('#safety'); target = '#safe'; }], [4.6, () => { panel.safety.close(); press('#drills'); target = wide() ? '#t-drill' : null; }]],
    () => [[0, () => { far(); press('#bestplan'); }], [4.4, () => press('#plans')]],
    () => [[0, () => { far(); press('#staffing'); }], [3.1, () => press('#storing')], [6, () => press('#relayout')]],
    () => [[0, () => { panel.sheet(false); if (sim.back) goTo({ ret: 'area' }); if (wide()) press('#backs'); }], [4.6, () => { if (!wide()) press('#backs'); }]],
    () => [[0, () => { far(); press('#cost'); target = wide() ? '#t-cost' : null; }], [3.2, () => { target = null; press('#carbon'); }], [4.9, () => press('#upkeeping')]],
    () => [[0, () => { far(); press('#own'); }], [4.6, () => { panel.data.close(); press('#rep'); }], [8.6, () => { panel.report.close(); scene('overview'); }]],
  ];
  // ---- the bar ----
  const name = el('b'), count = el('span', 'tcount'), text = el('p'), dots = el('div', 'tdots'), row = el('div', 'trow'), btn = (label, ic, f, c = '') => { const b = el('button', c); b.innerHTML = icon(ic); b.setAttribute('aria-label', label); b.title = label; b.onclick = f; return b; };
  const prev = btn('Previous stop', 'prev', () => go(Math.max(0, at - 1))), play = btn('Pause the tour', 'pause', () => hold(!paused), 'tplay'), next = btn('Next stop', 'next', () => at + 1 < STOPS.length ? go(at + 1) : finish()), snd = btn('Voice off', 'sound', () => { sound = !sound; voice.muted = !sound; paint(); }), mus = btn('Music off', 'music', () => { tune = !tune; if (tune && !paused) start(music); else music.pause(); paint(); }), end = el('button', 'tend', 'End tour'); end.onclick = () => stop();
  STOPS.forEach((s, i) => { const b = el('button'); b.setAttribute('aria-label', `Stop ${i + 1}: ${s[0]}`); b.title = s[0]; b.append(el('i')); b.onclick = () => go(i); dots.append(b); });
  const head = el('div', 'thead'); head.append(name, count, end); row.append(prev, play, next, el('span', 'tgrow'), snd, mus);
  const toggle = (b, is, label, ic) => { b.setAttribute('aria-pressed', is); b.setAttribute('aria-label', label); b.title = label; b.classList.toggle('off', !is); b.querySelector('use').setAttribute('href', '#i-' + ic); };
  function paint() { const s = STOPS[at]; if (!s) return; name.textContent = s[0]; count.textContent = `${at + 1} of ${STOPS.length}`; if (text.dataset.at !== String(at)) { text.dataset.at = at; text.textContent = s[2]; } prev.disabled = !at; [...dots.children].forEach((b, i) => { b.className = i < at ? 'done' : i === at ? 'now' : ''; i === at ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); }); toggle(play, true, paused ? 'Carry on' : 'Pause the tour', paused ? 'play' : 'pause'); toggle(snd, sound, sound ? 'Voice off' : 'Voice on', 'sound'); toggle(mus, tune, tune ? 'Music off' : 'Music on', 'music'); }
  // A blocked or missing sound must not stop the tour: the captions then carry on at the pace of the voice.
  const start = a => { const p = a.play(); p?.catch(e => { if (a === voice && e.name !== 'AbortError') mute = true; }); };
  function go(i) {
    clean(); at = i; clock = said = gap = 0; mute = false; paused = false; steps = plan[i]().map(q => [...q]); voice.src = file(i); voice.muted = !sound; start(voice); if (tune && music.paused) start(music); if (i + 1 < STOPS.length) { const n = el('link'); n.rel = 'prefetch'; n.href = file(i + 1); document.head.append(n); } paint(); run(0);
  }
  function run(dt) { clock += dt; for (const s of steps.filter(s => s[0] <= clock)) { steps.splice(steps.indexOf(s), 1); try { s[1](); } catch (e) { console.error(e); } } }
  function hold(v) { paused = v; if (v) { voice.pause(); music.pause(); } else { if (!voice.ended) start(voice); if (tune) start(music); } paint(); }
  function tick(now) {
    if (!on) return; requestAnimationFrame(tick); const dt = Math.min(.25, (now - last) / 1000); last = now; place(); if (paused || document.hidden) return; const len = STOPS[at][1];
    // Steps follow the voice, so a slow connection does not let them run ahead of it.
    const t = mute ? clock + dt : voice.currentTime > 0 ? Math.max(clock, voice.ended ? clock + dt : Math.min(voice.currentTime, len + .2)) : clock; said = t > clock ? 0 : said + dt; if (!mute && !voice.ended && said > 6) mute = true; /* no sound for 6 seconds: captions carry on */ if (t > clock) run(t - clock);
    if (cam.orbit && !cam.orbit.of && !still && !cam.mix) cam.orbit.az += dt * .018; dots.children[at].firstChild.style.width = Math.min(100, clock / len * 100) + '%';
    if (mute ? clock >= len : voice.ended) { gap += dt; if (gap > 1.1) at + 1 < STOPS.length ? go(at + 1) : finish(); }
  }
  // The outline around the part the voice is talking about.
  function place() { const e = target && $(target), r = e?.getBoundingClientRect(), stage = $('#stage').getBoundingClientRect(); if (!r?.width || r.bottom < 0) { ring.hidden = true; return; } const m = 5, y0 = Math.max(4, r.top - stage.top - m), y1 = Math.min(stage.height - 4, r.bottom - stage.top + m), x0 = Math.max(4, r.left - stage.left - m), x1 = Math.min(stage.width - 4, r.right - stage.left + m); ring.hidden = false; Object.assign(ring.style, { left: x0 + 'px', top: y0 + 'px', width: x1 - x0 + 'px', height: Math.max(0, y1 - y0) + 'px' }); }
  const seen = () => { try { localStorage.setItem(KEY, '1'); } catch { /* asks again next time */ } };
  function begin(i = 0) {
    if (sim.drill) return hud.toast('Finish the fire drill first, then take the tour.'); seen(); hud.hintOff(); on = true; document.body.classList.add('touring'); box.className = 'panel'; box.setAttribute('aria-label', 'Guided tour'); box.replaceChildren(head, text, dots, row); box.hidden = false; if (!music.src) music.src = 'tour/music.mp3'; music.currentTime = 0; go(i); last = performance.now(); requestAnimationFrame(tick); play.focus({ preventScroll: true });
  }
  function stop() { if (!on) return; on = false; voice.pause(); music.pause(); clean(); view('overview'); ring.hidden = true; box.hidden = true; document.body.classList.remove('touring'); at = -1; }
  function card(title, words, yes, f, no) { box.className = 'panel tcard'; const b = el('button', 'solid', yes), x = el('button', 'soft', no), r = el('div', 'trow'); b.onclick = f; x.onclick = () => { box.hidden = true; seen(); }; r.append(b, x); box.replaceChildren(el('b', '', title), el('p', '', words), r); box.hidden = false; }
  function finish() { stop(); card('That was the tour', 'Try a tool, or ask the warehouse a question.', 'Start exploring', () => { box.hidden = true; }, 'Close'); const again = el('button', 'soft', 'Watch again'); again.onclick = () => begin(); box.querySelector('.trow').lastChild.replaceWith(again); }
  function invite() { let done = false; try { done = !!localStorage.getItem(KEY); } catch { /* storage is off */ } if (done || on || FEED) return; card('New here?', 'Take a guided tour with voice and music. It lasts about 3 minutes.', 'Take the tour', () => begin(), 'Not now'); }
  // Touching anything else puts the small card away.
  document.addEventListener('pointerdown', e => { if (!on && !box.hidden && !box.contains(e.target)) box.hidden = true; }, true);
  addEventListener('keydown', e => { if (on && e.key === 'Escape') { e.stopImmediatePropagation(); stop(); } }, true); document.addEventListener('visibilitychange', () => { if (on && document.hidden && !paused) hold(true); });
  $('#tours').onclick = () => { panel.sheet(false); begin(); };
  return { begin, stop, go, hold, invite, get on() { return on; }, get at() { return at; }, get paused() { return paused; }, get clock() { return clock; }, get mute() { return mute; }, voice, music };
}
