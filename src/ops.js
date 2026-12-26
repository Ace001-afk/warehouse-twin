// Floor heatmaps, predictions with tested fixes, and energy and maintenance.
import * as THREE from 'three';
import { makePilot } from './pilot.js';
import { FEED } from './feed.js';
import { setUp } from './start.js';
import { area, SERIOUS } from './safety.js';
import { DOCKS, AISLES, GRID, RACK_X, DISPLAY, KWH } from './sim.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
const n0 = v => Math.round(v).toLocaleString('en'), plural = (n, w) => `${n0(n)} ${w}${Math.round(n) === 1 ? '' : 's'}`;
export const HEAT = { go: ['Traffic', 'driving'], jam: ['Jams', 'stuck in queues'], wait: ['Waiting', 'robots standing still'] }, RAMP = ['#ffd98a', '#ff9a3d', '#f0503c', '#b3123a'];

// The areas with most of one kind of activity: name, displayed minutes, and the busiest spot in it.
export function hotspots(sim, kind) {
  const H = sim.heat[kind], M = {}; for (let i = 0; i < H.length; i++) { if (H[i] < .05) continue; const x = GRID.x0 + (i % GRID.w + .5) * GRID.s, z = GRID.z0 + (Math.floor(i / GRID.w) + .5) * GRID.s, m = M[area(x, z)] ??= { sum: 0, top: 0 }; m.sum += H[i]; if (H[i] > m.top) Object.assign(m, { top: H[i], x, z }); }
  return Object.entries(M).map(([name, m]) => ({ name, min: m.sum * DISPLAY / 60, x: m.x, z: m.z })).filter(m => m.min >= .2).sort((a, b) => b.min - a.min);
}

export function makeHeat(scene, sim, near) {
  const { w, h, s, x0, z0 } = GRID, N = w * h, data = new Uint8Array(N * 4), blur = new Float32Array(N), tex = new THREE.DataTexture(data, w, h); tex.magFilter = tex.minFilter = THREE.LinearFilter; const cols = RAMP.map(c => new THREE.Color(c));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * s, h * s).rotateX(-Math.PI / 2).translate(x0 + w * s / 2, .05, z0 + h * s / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: tex }, c: { value: cols }, box: { value: new THREE.Vector4(x0, z0, w * s, h * s) } },
    vertexShader: 'uniform vec4 box;varying vec2 u;void main(){vec4 p=modelMatrix*vec4(position,1.);u=(p.xz-box.xy)/box.zw;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: 'uniform sampler2D t;uniform vec3 c[4];varying vec2 u;void main(){float v=texture2D(t,u).r;if(v<.03)discard;float k=v*3.;vec3 q=k<1.?mix(c[0],c[1],k):k<2.?mix(c[1],c[2],k-1.):mix(c[2],c[3],k-2.);gl_FragColor=vec4(q*.85,smoothstep(.03,.22,v)*.86);}' }));
  m.visible = false; m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  return { mesh: m, update(kind, own) {
    m.visible = !!kind; if (!kind) return; if (kind === 'crowd') { // where people had to wait in a fire drill
      blur.fill(0); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = own[j * w + i]; if (q > .2) for (let b = Math.max(0, j - 2); b <= Math.min(h - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(w - 1, i + 2); a++) blur[b * w + a] += q * Math.exp(-((a - i) ** 2 + (b - j) ** 2) / 1.1); }
      let top = 12; for (const v of blur) top = Math.max(top, v); for (let i = 0; i < N; i++) data[i * 4] = Math.min(255, Math.sqrt(blur[i] / top) * 255 * (blur[i] > .3)); tex.needsUpdate = true; return;
    } if (kind === 'near') { // each near miss is a soft spot about 3 m wide, a serious one twice as strong
      blur.fill(0); for (const q of near()) { const w0 = q.gap < SERIOUS ? 2 : 1, X = (q.x - x0) / s - .5, Z = (q.z - z0) / s - .5; for (let j = Math.max(0, Math.floor(Z - 4)); j <= Math.min(h - 1, Z + 5); j++) for (let i = Math.max(0, Math.floor(X - 4)); i <= Math.min(w - 1, X + 5); i++) blur[j * w + i] += w0 * Math.exp(-((i - X) ** 2 + (j - Z) ** 2) / 2.4); }
      let top = 3; for (const v of blur) top = Math.max(top, v); for (let i = 0; i < N; i++) data[i * 4] = Math.min(255, Math.sqrt(blur[i] / top) * 255 * (blur[i] > .04)); tex.needsUpdate = true; return;
    } const H = sim.heat[kind]; let top = 0;
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { let a = 0, b = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i, Z = z + j; if (X < 0 || Z < 0 || X >= w || Z >= h) continue; const k = (i ? 1 : 2) * (j ? 1 : 2); a += H[Z * w + X] * k; b += k; } blur[z * w + x] = a / b; }
    const S = Float32Array.from(blur).sort(); top = Math.max(kind === 'go' ? 3 : 1.5, kind === 'go' ? S[Math.floor(N * .985)] : S[N - 5]); for (let i = 0; i < N; i++) data[i * 4] = Math.min(255, Math.sqrt(blur[i] / top) * 255); tex.needsUpdate = true;
  } };
}

export function makeOps(A) {
  const { sim, past, hud } = A; let kind = '', level = '-1', P = null, busy = false, sent = [0, 0], era = 0, due = 0, asked = 0, sig = '', seen = new Map(), osig = '', beat = 0, ended = sim.shiftEnd, failed = false;
  // ---- heatmaps
  function heat(k) {
    if (k === kind) return; if (!kind) level = document.querySelector('#levels [aria-pressed=true]').dataset.o; const was = kind; kind = k; document.querySelectorAll('#floor button').forEach(b => b.setAttribute('aria-pressed', b.dataset.o === k)); A.option('heat', k);
    $(`#levels [data-o="${k ? 0 : level}"]`).click(); $('#heatbox').hidden = !k || k === 'near'; if (k && !was) A.above(); if (k && k !== 'near') spots();
  }
  function spots() {
    const L = hotspots(sim, kind); $('#heatramp').style.background = `linear-gradient(90deg,${RAMP.join()})`;
    $('#heatlist').replaceChildren(...(L.length ? L.slice(0, 3).map((q, i) => { const li = el('li'), b = el('button', '', ''); b.append(el('b', '', q.name), el('span', '', `${q.min < 10 ? q.min.toFixed(1) : n0(q.min)} min`)); b.onclick = () => { A.sheet(false); A.goAt(q.x, q.z); }; li.append(b); return li; }) : [el('li', 'none', kind === 'jam' ? 'No jams in the last while. Traffic is flowing.' : 'Nothing recorded yet.')]));
  }
  document.querySelectorAll('#floor button').forEach(b => { b.onclick = () => heat(b.dataset.o); });

  // ---- predictions
  const worker = new Worker('ahead.js', { type: 'module' }); setUp(worker, true); worker.onerror = e => { console.error(e.message); failed = true; busy = false; };
  worker.onmessage = e => { if (!e.data.result) return; busy = false; if (e.data.era !== past.era) return; P = e.data.result; P.ms = e.data.ms; draw(); };
  function look() { if (sim.drill) return; busy = true; asked = sim.t; due = Infinity; const m = { seed: sim.seed, look: A.lite ? 2 : 3, era: past.era }; if (era !== past.era) { era = past.era; m.state = { ...sim }; sent = past.place; m.at = sent[0]; } else { const d = past.since(...sent); Object.assign(m, { steps: d.steps, acts: d.acts }); sent = [d.at, d.act]; } worker.postMessage(m); }
  if (A.data?.link.on) A.data.link.sender = keep => { const rows = {}; for (const k in FEED.rows) rows[k] = FEED.rows[k].slice(keep); worker.postMessage({ rows, keep }); };
  past.acted = k => { pilot.acted(k); due = Math.min(due, performance.now() + 500); };
  const city = i => DOCKS[i].city, num = v => v < 9.5 && Math.abs(v - Math.round(v)) > .2 ? v.toFixed(1) : n0(v);
  const held = q => sim.ground.filter(v => q.aisle >= 0 && !v.down && !v.act && v.idle > 2 && Math.abs(v.z - AISLES[q.aisle]) < 2.1 && v.x < q.x && v.x > RACK_X - 2).length;
  function say(p) {
    if (p.kind === 'inc') {
      const q = sim.incidents.find(q => q.n === p.n), n = q.rerouted.length, stuck = held(q), less = p.inc === 'belt' ? p.late : p.lost, w = p.inc === 'belt' ? 'late parcels' : 'vehicle minutes lost', where = q.aisle < 0 ? 'the scanner' : 'aisle ' + sim.aisleName(q.aisle), now = [n && `${plural(n, 'vehicle')} sent around`, stuck && `${n0(stuck)} waiting behind it`].filter(Boolean).join(', ');
      return { head: sim.incidentText(q), more: q.aisle < 0 ? 'Nothing passes until it is cleared.' : now ? now + '.' : 'No other vehicle is held up yet.', test: p.works ? `Tested: solved in ${n0(p.after)} min instead of ${n0(p.before)}${less[0] - less[1] > .5 ? `, ${w} ${num(less[0])} down to ${num(less[1])}` : ''}.` : 'Sending someone now would not be faster.', fix: p.acts ? 'Send worker' : '', did: `Sent a worker to ${where}`, key: 'inc' + p.n, sel: { inc: p.n } };
    }
    const by = A.clock(P.until), test = p.kind === 'slow' ? `Tested: late parcels stay at about ${num(p.after)}, with about 20% less belt energy.` : p.works ? p.kind === 'yard' ? `Tested: it leaves ${p.after < .5 ? 'on time' : `about ${plural(p.after, 'min')} late`}.` : `Tested: ${p.by === 'full' ? 'parcels turned away' : 'late parcels'} ${num(p.before)} down to ${num(p.after)}.` : 'No fix that was tested helps here.';
    const T = {
      jam: () => [`The stopped belt will make about ${plural(p.before, 'parcel')} late by ${by}`, '', 'Restart belt'],
      dock: () => [`Dock ${p.dock + 1} will miss its departure by ${p.min} min`, `${plural(Math.max(1, p.miss), 'parcel')} for ${city(p.dock)} would be left behind and late.`, `Leave ${p.min} min later`],
      full: () => [`The truck at dock ${p.dock + 1} will fill up at ${A.clock(p.at)}`, `About ${plural(Math.max(1, p.miss), 'parcel')} for ${city(p.dock)} would have to wait and be late.`, 'Send it now'],
      yard: () => [`Dock ${p.dock + 1} will miss its departure by ${p.min} min`, `Another truck will be using the yard at ${A.clock(p.at)}.`, p.acts?.[0][1] === p.dock ? `Leave ${Math.round(-p.acts[0][2] / 10)} min earlier` : p.acts ? `Send dock ${p.acts[0][1] + 1} earlier` : ''],
      belt: () => p.by === 'full' ? [`The belts will fill up`, `About ${plural(p.before, 'inbound parcel')} will be turned away by ${by}.`, 'Run belts at 125%'] : [`About ${plural(p.before, 'parcel')} will be late by ${by}`, 'The belts are the slowest part right now.', 'Run belts at 125%'],
      slow: () => ['The rush is over, the belts can slow down', '', 'Belts to normal speed'],
      label: () => ['Parcels at the label check will be late', `${plural(p.count, 'parcel')} waiting for a new label.`, 'Fix labels'],
    }[p.kind](); const did = { dock: () => `Let the truck to ${city(p.dock)} wait ${p.min} min`, full: () => `Sent the full truck to ${city(p.dock)}`, yard: () => p.acts?.[0][1] === p.dock ? `Sent the truck to ${city(p.dock)} earlier` : p.acts ? `Sent dock ${p.acts[0][1] + 1} earlier to clear the yard` : '', belt: () => 'Set the belts to 125%', slow: () => 'Set the belts back to normal speed', label: () => 'Fixed the labels at the label check', jam: () => 'Restarted the belt' }[p.kind]();
    return { head: T[0], more: T[1], fix: p.acts ? T[2] : '', test, did, key: p.kind + (p.dock ?? ''), sel: p.dock !== undefined ? { dock: p.dock } : null, view: 'sorting' };
  }
  const open = () => !P || !past.isLive ? [] : P.list.filter(p => (p.kind !== 'inc' || sim.incidents.some(q => q.n === p.n && !q.asked)) && (p.kind !== 'slow' || sim.plans.belt > 1) && (p.kind !== 'belt' || sim.plans.belt < 1.25) && (p.dock === undefined || (sim.trucks[p.dock].state === 'docked' && !sim.trucks[p.dock].go && !sim.trucks[p.dock].held)) && (p.kind !== 'jam' || sim.jam) && (p.kind !== 'label' || sim.lines.qa.some(q => !q.fixed)) && !p.done).map(p => ({ p, ...say(p) }));
  function apply(q) { seen.set(q.key, sim.t); pilot.decide(q, 'you'); draw(); }
  function sendWorker(n) { // help right away, tested or not
    const i = sim.incidents.find(i => i.n === n && !i.asked), q = open().find(q => q.p.n === n && q.fix); if (!past.isLive) return past.blocked(); if (!i) return; if (q) return apply(q);
    pilot.decide({ p: { kind: 'inc', n, acts: [['send', n]] }, head: sim.incidentText(i), fix: 'Send worker', did: `Sent a worker to ${i.aisle < 0 ? 'the scanner' : 'aisle ' + sim.aisleName(i.aisle)}` }, 'you'); draw();
  }
  function go(q) { A.sheet(false); q.sel ? A.select(q.sel, true) : A.view(q.view); }
  function draw() {
    const L = open(), J = [...L, ...pilot.routine()], k = past.isLive + '|' + failed + '|' + (P ? P.t : '') + J.map(q => q.head + q.more + q.fix + q.test).join('|') + sim.incidents.map(q => q.n + '' + !!q.asked); if (k !== sig) {
      sig = k; set($('#aheadsum'), failed ? 'Predictions are not available in this browser.' : !past.isLive ? 'Predictions are for the live shift. Go back to live to see them.' : !P ? 'Looking ahead.' : sim.incidents.some(i => !i.asked && !P.list.some(p => p.n === i.n)) ? 'Something happened. Testing what helps.' : L.length ? `Until ${A.clock(P.until)}, from ${P.runs} simulated futures.` : `Nothing is expected to go wrong before ${A.clock(P.until)}.`);
      $('#ahead').replaceChildren(...J.map(q => { const li = el('li'), t = el('button', 'link', ''), b = q.fix && el('button', 'sm', q.fix); t.append(el('b', '', q.head), el('span', '', [q.more, q.test].filter(Boolean).join(' '))); t.onclick = () => go(q); li.append(t); if (b) { b.onclick = () => apply(q); li.append(b); } return li; })); set($('#nahead'), J.length ? String(J.length) : ''); $('#nahead').hidden = !J.length;
    }
    // the most urgent one with a working fix also shows over the scene, until it is used or closed
    const q = L.find(q => q.fix && !/jam|inc|slow/.test(q.p.kind) && !(sim.t - (seen.get(q.key) ?? -1e9) < 100)), box = $('#soon'); if (!q || pilot.alone || !$('#alert').hidden) { box.hidden = true; document.body.classList.remove('soon'); osig = ''; return; }
    if (osig !== q.key + q.head) { osig = q.key + q.head; set($('#soon b'), q.head); set($('#soon span'), q.test); set($('#soonfix'), q.fix); const was = box.hidden; box.hidden = false; document.body.classList.add('soon'); if (was) hud.pop(box); } $('#soongo').onclick = () => go(q); $('#soonfix').onclick = () => { box.hidden = true; apply(q); }; $('#soonx').onclick = () => { seen.set(q.key, sim.t); draw(); };
  }

  // ---- energy, charging and service
  const LOW = () => sim.smart ? 45 : 20, DRAIN = .058, FILL = 2.6;
  function charging() { // when each vehicle is expected to charge, from its battery and how fast it is being used
    const V = sim.ground.map(v => v.act === 'charge' ? { v, a: 0, b: (96 - v.battery) / FILL } : { v, a: v.wantCharge || v.bay !== undefined ? 0 : Math.max(0, (v.battery - LOW()) / DRAIN) }).sort((a, b) => a.a - b.a), bays = Array(sim.smart ? 2 : 6).fill(0);
    for (const q of V) if (q.b !== undefined) { bays.sort((a, b) => a - b); bays[0] = q.b; } for (const q of V) if (q.b === undefined) { bays.sort((a, b) => a - b); const w = q.a; q.a = Math.max(q.a, bays[0]); q.b = q.a + 14 + (96 - Math.max(6, q.v.battery - q.a * DRAIN)) / FILL; bays[0] = q.b; q.late = q.a - w > 60; }
    let most = 0; for (const q of V) most = Math.max(most, V.filter(o => o.a <= q.a && o.b > q.a).length); return { list: V.sort((a, b) => a.a - b.a), most };
  }
  const service = () => [...sim.motors.map(m => ({ m, id: m.id, name: m.name, left: m.life - m.run })), ...sim.fleet.map(v => ({ m: v, id: v.id, name: v.kind, left: v.life - v.run, veh: v.i }))].sort((a, b) => a.left - b.left);
  const leftText = q => q.left <= 0 ? 'Service overdue' : `Due in ${q.left < 10 ? q.left.toFixed(1) : n0(q.left)} running hours`, energy = () => ({ vehicles: sim.used.vehicles, belts: sim.used.belts, each: (sim.used.vehicles + sim.used.belts) * 1000 / Math.max(1, sim.made.loaded) });
  const rows = []; for (let i = 0; i < 6; i++) { const li = el('li'), n = el('b'), p = el('span', 'num'), t = el('span', 'lane'), b = el('i'), w = el('time'); t.append(b); li.append(n, p, t, w); $('#cplan').append(li); rows.push({ n, p, b, w }); }
  function gear() {
    const E = energy(); set($('#e-veh'), E.vehicles.toFixed(1) + ' kWh'); set($('#e-belt'), E.belts.toFixed(1) + ' kWh'); set($('#e-each'), n0(E.each) + ' Wh'); document.querySelectorAll('#speed button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.o === sim.plans.belt)); $('#turns').setAttribute('aria-pressed', sim.smart);
    const C = charging(), W = 1200; rows.forEach((r, i) => { const q = C.list[i], a = Math.min(1, q.a / W), b = Math.min(1, q.b / W); set(r.n, q.v.id); set(r.p, Math.round(q.v.battery) + '%'); r.b.style.left = a * 100 + '%'; r.b.style.width = Math.max(a < 1 ? 2 : 0, (b - a) * 100) + '%'; r.b.className = q.v.act === 'charge' ? 'now' : ''; set(r.w, q.v.act === 'charge' ? 'Charging' : q.a < 5 ? 'Next' : A.clock(sim.t + q.a)); });
    set($('#cp0'), A.clock(sim.t)); set($('#cp1'), A.clock(sim.t + W)); set($('#cpsum'), sim.smart ? `Topped up in turns at 45%. At most ${C.most} charging at once.` : `Charged when below 20%. Up to ${C.most} charging at once.`);
    const S = service().slice(0, 5), k = S.map(q => q.id + q.m.booked + leftText(q)).join(); if ($('#service').dataset.k === k) return; $('#service').dataset.k = k;
    $('#service').replaceChildren(...S.map(q => { const li = el('li'), t = el(q.veh !== undefined ? 'button' : 'div', q.veh !== undefined ? 'link' : ''), u = q.left / q.m.life, bar = el('span', 'bar' + (q.left <= 0 ? ' low' : u < .03 ? ' near' : '')), f = el('i'), b = el('button', 'sm', q.m.booked ? 'Booked' : 'Book'); f.style.width = Math.min(100, q.m.run / q.m.life * 100) + '%'; bar.append(f); t.append(el('b', '', `${q.id} ${q.name}`), el('span', '', q.m.booked ? `Service at ${A.clock(sim.shiftEnd)}` : leftText(q))); if (q.veh !== undefined) t.onclick = () => { A.sheet(false); A.select({ veh: q.veh }, true); }; b.disabled = q.m.booked; b.setAttribute('aria-label', `Book service for ${q.id}`); b.onclick = () => { sim.service(q.id); gear(); }; li.append(t, b, bar); return li; }));
  }
  document.querySelectorAll('#speed button').forEach(b => { b.onclick = () => { sim.setBelt(+b.dataset.o); gear(); }; }); $('#turns').onclick = () => { sim.setSmart(!sim.smart); gear(); };

  const pilot = makePilot(A, { open, service, leftText, redraw: () => draw(), get result() { return P; } }); let incs = 0;
  return { heat, pilot, sendWorker, held, get kind() { return kind; }, open, apply, energy, charging, service, leftText, get result() { return P; }, update(tab) {
    if (past.isLive && !failed && !busy && (sim.t - asked >= 60 || !P || performance.now() > due)) look(); if (sim.t < asked) asked = sim.t;
    if (sim.incN !== incs) { incs = sim.incN; due = Math.min(due, performance.now() + 300); } if (sim.drill) return; pilot.update(); draw(); if (tab === 'equipment') gear(); if (kind && kind !== 'near' && beat++ % 5 === 0) spots(); if (past.isLive && sim.shiftEnd > ended) { ended = sim.shiftEnd; hud.toast('The shift has ended. Its report is ready: choose Shift report.'); }
  } };
}
