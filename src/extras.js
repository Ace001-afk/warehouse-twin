// Parts of the viewer that sit on top of the building: rack colouring, vehicle routes, drones, robot shelves, CCTV and the zone map.
import { EXITS } from './drill.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ROWS_Z, RACK_X, RACK_END, LEVEL_H, HALL, AISLES, FACES, CATS, DOCKS, LINES, BAYS, PADS, PASS } from './sim.js';

const tmp = new THREE.Object3D(), col = new THREE.Color();
export const ACTIVITY = ['#dce8f6', '#8fb8e6', '#3f7fc9', '#0d3f7d'], STATUS_COL = { full: '#3b86d8', busy: '#f0a93b', off: '#6b747d', empty: '#d9dde0', wrong: '#f0565b' };

export function zoneAt(x, z) {
  if (z > HALL.z1) return 'Yard';
  if (x > 44.6 && z < -42.8) return 'Office'; if (x > 44.6 && z < -12.6) return 'Bulk goods'; if (x > 44.6 && z < -4) return 'Drone pads';
  if (x < -29 && z < -21) return 'Robot shelves'; if (x < -29 && z < -4) return 'Charging bays';
  if (z < -3.4 && x > RACK_X - 1 && x < RACK_END + 1) { const a = AISLES.findIndex(q => Math.abs(q - z) < 2), r = ROWS_Z.reduce((b, q, i) => Math.abs(q - z) < Math.abs(ROWS_Z[b] - z) ? i : b, 0); return a >= 0 ? `Aisle ${FACES[2 * a + 1]}/${FACES[2 * a + 2]}, ${CATS[r].name.toLowerCase()}` : CATS[r].name; }
  if (z < -3.4) return x < 0 ? 'West lane' : 'East lane'; if (z < 0) return 'Main lane'; if (z < 11) return 'Sorting line'; return x > -4 ? `Dock ${Math.min(10, Math.max(1, Math.round(x / 6) + 1))}` : 'Inbound';
}

// One coloured block per rack location, in place of the goods.
export function makeOverlay(scene, sim) {
  const g = new THREE.BoxGeometry(1.2, 1.4, 1.04).translate(0, .7, 0), n = g.attributes.normal, c = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) c.fill(n.getY(i) > .5 ? 1 : Math.abs(n.getZ(i)) > .5 ? .74 : .55, i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }), sim.slots.length); m.frustumCulled = false; m.visible = false; m.setColorAt(0, col); scene.add(m); const ramp = ACTIVITY.map(h => new THREE.Color(h)), flat = Object.fromEntries(Object.entries(STATUS_COL).map(([k, h]) => [k, new THREE.Color(h)]));
  const rank = []; [...sim.slots].sort((a, b) => a.turns - b.turns).forEach((s, i, all) => { rank[s.i] = i / all.length; }); // colour by rank, so the whole scale is used
  return { mesh: m, update(mode, level) {
    m.visible = mode !== 'goods'; if (!m.visible) return; let k = 0;
    for (const s of sim.slots) {
      if (s.gone || (level >= 0 && s.l !== level)) continue; let h = 1;
      if (mode === 'activity') { if (s.off) continue; const t = rank[s.i] * 2.999, i = Math.floor(t); col.lerpColors(ramp[i], ramp[i + 1], t - i); }
      else { const q = s.off ? 'off' : s.found ? 'wrong' : s.busy ? 'busy' : s.full ? 'full' : 'empty'; col.copy(flat[q]); if (q === 'empty') h = .04; }
      col.multiplyScalar(.62); // tone mapping would wash the colours out
      tmp.position.set(s.x, s.l * LEVEL_H + .02, s.z); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, h, 1); tmp.updateMatrix(); m.setMatrixAt(k, tmp.matrix); m.setColorAt(k++, col);
    }
    tmp.scale.setScalar(1); m.count = k; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  } };
}

// Moving arrows on the floor (or in the air for drones) along the route a vehicle still has to drive.
export function makeRoutes(scene) {
  const s = new THREE.Shape(); s.moveTo(0, .3); s.lineTo(.26, 0); s.lineTo(.26, -.2); s.lineTo(0, .1); s.lineTo(-.26, -.2); s.lineTo(-.26, 0); s.closePath(); const g = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI), MAX = 1700;
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: .92, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6 }), MAX); m.setColorAt(0, col); m.frustumCulled = false; m.visible = false; m.renderOrder = 2; scene.add(m); const hot = new THREE.Color(.01, 1.0, .62), cool = new THREE.Color(.12, 1.1, 3.0);
  return { mesh: m, update(list, chosen, now) {
    let n = 0; for (const v of list) {
      if (v.path) { const P = v.path, gap = v === chosen ? .95 : 1.7; let i = v.k; for (let s = v.s + (now / 900 % 1) * gap; s < P[P.length - 1].s && n < MAX; s += gap) { while (P[i + 1].s < s) i++; const p = P[i]; if (p.turn || p.g) continue; tmp.position.set(p.x, .03, p.z); tmp.rotation.set(0, p.h + (p.rev ? Math.PI : 0), 0); tmp.updateMatrix(); m.setMatrixAt(n, tmp.matrix); m.setColorAt(n++, v === chosen ? hot : cool); } continue; }
      const air = v.kind === 'Drone', gap = v === chosen ? .95 : 1.7; let off = (now / 900 % 1) * gap, a = [v.x, air ? v.y : .03, v.z];
      for (const r of v.route) { const b = air ? r : [r.x, .03, r.z], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); let t = off; if (l > 1e-3) { tmp.rotation.set(0, Math.atan2(dx, dz), 0); for (; t < l && n < MAX; t += gap) { tmp.position.set(a[0] + dx * t / l, a[1] + dy * t / l, a[2] + dz * t / l); tmp.updateMatrix(); m.setMatrixAt(n, tmp.matrix); m.setColorAt(n++, v === chosen ? hot : cool); } off = t - l; } a = b; }
    }
    m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  } };
}

export function makeDrone(look) {
  const g = new THREE.Group(), M = (c, r, m = 0) => look.live(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })), white = M(0xe9ebec, .35), dark = M(0x1c1f22, .5), blades = [];
  const add = (geo, mat, x = 0, y = 0, z = 0, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; }, glow = (r, gg, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, gg, b) });
  add(new RoundedBoxGeometry(.27, .11, .44, 5, .05), white); add(new RoundedBoxGeometry(.2, .06, .3, 4, .028), dark, 0, .065, -.02); add(new RoundedBoxGeometry(.13, .05, .2, 3, .02), dark, 0, -.07, .02);
  const disc = new THREE.MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * .33, z = sz * .33; add(new THREE.CylinderGeometry(.016, .022, .36, 12).rotateX(Math.PI / 2), dark, x * .55, .01, z * .55, Math.atan2(sx, sz)); add(new THREE.CylinderGeometry(.034, .038, .075, 20), dark, x, .03, z); add(new THREE.TorusGeometry(.215, .011, 10, 48).rotateX(Math.PI / 2), white, x, .055, z); add(new THREE.CircleGeometry(.2, 32).rotateX(-Math.PI / 2), disc, x, .075, z);
    for (const a of [0, 1.571]) add(new THREE.BoxGeometry(.42, .006, .012), white, x, .05, z, a); const b = new THREE.Group(); b.position.set(x, .078, z); for (const a of [0, Math.PI]) { const q = new THREE.Mesh(new THREE.BoxGeometry(.185, .004, .024).translate(.095, 0, 0), dark); q.rotation.y = a; b.add(q); } g.add(b); blades.push(b);
    add(new THREE.SphereGeometry(.013, 10, 8), sz > 0 ? glow(.6, 3, 5) : glow(5, .3, .2), x, -.012, z);
  }
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.034, .034, .05, 20).rotateZ(Math.PI / 2), dark, s * .15, -.02, .02); add(new THREE.SphereGeometry(.024, 14, 10), glow(.2, 2.4, 3.2), s * .172, -.02, .02); }
  add(new THREE.SphereGeometry(.042, 18, 12), dark, 0, -.025, .215);
  const F = [], fan = new THREE.BufferGeometry(); for (const s of [-1, 1]) F.push(0, 0, s * .1, 0, .95, s * 2, 0, -.95, s * 2); fan.setAttribute('position', new THREE.Float32BufferAttribute(F, 3));
  const beam = new THREE.Group(); beam.add(new THREE.Mesh(fan, new THREE.MeshBasicMaterial({ color: new THREE.Color(.1, 1.0, 1.5), transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }))); for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.018, 1.9, .012), glow(.4, 3.4, 4.6)); l.position.z = s * 1.99; beam.add(l); }
  return { g, beam, step(v, dt, now) { const fly = v.route.length > 0; g.position.set(v.x, v.y + (fly ? Math.sin(now / 420 + v.i) * .025 : 0), v.z); g.rotation.set(v.v * .045, v.h, 0, 'YXZ'); if (fly) blades.forEach((b, i) => { b.rotation.y += (i % 2 ? 1 : -1) * dt * 47; }); beam.position.copy(g.position); beam.visible = fly && v.x < RACK_END && v.x > RACK_X && Math.abs(v.z - AISLES[v.aisle]) < .1; } };
}

// Robot shelves: small robots lift a shelf and bring it to a picker's desk. Runs on its own timetable.
export function makePods(scene, pod, bot, blob, camera) {
  const X = [-34.7, -33.6, -31.3, -30.2], LANE = -32.45, at = [], K = {}; for (let r = 0; r < 22; r++) for (const x of X) if ((r * 7 + X.indexOf(x) * 5) % 17) at.push({ x, y: 0, z: -52.6 + r * 1.2, r, turn: (r + X.indexOf(x)) % 2 * Math.PI });
  for (const k of ['hi', 'lo']) K[k] = pod[k].map(p => { const m = new THREE.InstancedMesh(p.geo, p.mat, at.length); m.frustumCulled = false; scene.add(m); return m; });
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.35, 1.5).rotateX(-Math.PI / 2), blob, at.length); shade.frustumCulled = false; scene.add(shade); at.forEach((p, i) => { tmp.position.set(p.x, .005, p.z); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); shade.setMatrixAt(i, tmp.matrix); });
  const inner = [...at.keys()].filter(i => Math.abs(at[i].x - LANE) < 1.3), bots = [0, 1].map(k => { const g = new THREE.Group(); for (const p of bot) g.add(new THREE.Mesh(p.geo, p.mat)); scene.add(g); const mine = inner.filter(i => k ? at[i].r > 11 : at[i].r < 10); return { g, mine, n: 0, pod: mine[0], ph: 0, w: 0, desk: k ? -25.2 : -54.3, x: LANE, z: k ? -30 : -48 }; });
  const go = (b, x, z, dt, sp = 1.1) => { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), m = Math.min(d, sp * dt); if (d < .004) return true; b.x += dx / d * m; b.z += dz / d * m; return false; };
  return { bots, step(dt) {
    for (const b of bots) {
      const p = at[b.pod], hx = p.hx ??= p.x, hz = p.hz ??= p.z; let ok = false;
      if (b.ph === 0) ok = go(b, LANE, hz, dt, 1.5); else if (b.ph === 1) ok = go(b, hx, hz, dt); else if (b.ph === 2) { p.y = Math.min(.07, p.y + dt * .08); ok = p.y >= .07; }
      else if (b.ph === 3) ok = go(b, LANE, hz, dt, .8); else if (b.ph === 4) ok = go(b, LANE, b.desk, dt); else if (b.ph === 5) ok = (b.w += dt) > 5; else if (b.ph === 6) ok = go(b, LANE, hz, dt); else if (b.ph === 7) ok = go(b, hx, hz, dt, .8); else { p.y = Math.max(0, p.y - dt * .08); ok = p.y <= 0; }
      if (b.ph > 2 && b.ph < 8) { p.x = b.x; p.z = b.z; } if (ok) { b.w = 0; if (++b.ph > 8) { b.ph = 1 - 1; p.x = hx; p.z = hz; b.pod = b.mine[(b.n += 5) % b.mine.length]; } } b.g.position.set(b.x, 0, b.z); const i = b.pod; tmp.position.set(at[i].x, .005, at[i].z); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); shade.setMatrixAt(i, tmp.matrix); shade.instanceMatrix.needsUpdate = true;
    }
    const n = { hi: 0, lo: 0 }, c = camera(); at.forEach(p => { const k = Math.hypot(p.x - c.x, p.z - c.z, c.y) < 13 ? 'hi' : 'lo'; tmp.position.set(p.x, p.y, p.z); tmp.rotation.set(0, p.turn, 0); tmp.updateMatrix(); for (const m of K[k]) m.setMatrixAt(n[k], tmp.matrix); n[k]++; }); for (const k of ['hi', 'lo']) for (const m of K[k]) { m.count = n[k]; m.visible = n[k] > 0; m.instanceMatrix.needsUpdate = true; }
  } };
}

// Four fixed or following cameras, one refreshed per frame, shown as a 2 x 2 wall.
export function makeCCTV(renderer, scene, sim, lite, seen) {
  const S = lite ? [480, 270] : [960, 540], spot = (x, y, z, a, b, c) => cam => { cam.position.set(x, y, z); cam.lookAt(a, b, c); };
  const chase = pick => cam => { const v = seen(pick().i), h = v.base ?? v.h; if (v.kind === 'Drone') { cam.position.set(v.x - Math.sin(h) * 1.6, v.y + .7, v.z - Math.cos(h) * 1.6); cam.lookAt(v.x + Math.sin(h) * 4, v.y - .3, v.z + Math.cos(h) * 4); return; } cam.position.set(v.x - Math.sin(h) * 3.4, 3.1, v.z - Math.cos(h) * 3.4); cam.lookAt(v.x + Math.sin(h) * 2.4, .7, v.z + Math.cos(h) * 2.4); };
  const drone = () => sim.fleet.filter(v => v.kind === 'Drone').sort((a, b) => b.route.length - a.route.length)[0], list = [{ name: 'Scanner', aim: spot(-14.6, 4.3, 3.6, -7, 1, 9) }, { name: 'Docks 1 to 5', aim: spot(-3.2, 5.2, 11.4, 13, .6, 20) }, { name: 'Forklift FL-01', aim: chase(() => sim.fleet.find(v => v.id === 'FL-01')), veh: () => sim.fleet.findIndex(v => v.id === 'FL-01') }, { name: 'Inventory drone', aim: chase(drone), veh: () => drone().i }];
  const stage = new THREE.Scene(), ortho = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1); let turn = 0;
  for (const q of list) { q.cam = new THREE.PerspectiveCamera(62, 16 / 9, .1, 600); q.rt = new THREE.WebGLRenderTarget(...S, { type: THREE.HalfFloatType, samples: lite ? 0 : 4 }); q.quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: q.rt.texture, depthTest: false })); stage.add(q.quad); }
  return { on: false, list, stage, ortho,
    layout(w, h, left, top, bottom, right = 0) { const g = 6, W = (w - left - right - g) / 2, H = (h - top - bottom - g) / 2; list.forEach((q, i) => { const cw = Math.max(1, W - g), ch = Math.max(1, H - g), a = cw / ch; q.quad.position.set((left + g + (i % 2) * W + cw / 2) / w, 1 - (top + g + (i >> 1) * H + ch / 2) / h, 0); q.quad.scale.set(cw / w, ch / h, 1); q.cam.aspect = a; q.cam.fov = a < 1 ? 78 : 62; q.cam.updateProjectionMatrix(); }); },
    draw(before, all) { for (let k = 0; k < (all ? 4 : 1); k++) { const q = list[turn++ % 4]; q.aim(q.cam); q.cam.updateMatrixWorld(); before(q.cam); renderer.setRenderTarget(q.rt); renderer.clear(); renderer.render(scene, q.cam); renderer.setRenderTarget(null); } } };
}

// Zone map: what is where, what needs attention, and where the camera is.
export function makeMap(canvas, sim, { where, camera, go, seen }) {
  const x0 = -44.5, z0 = -58, sx = 113, sz = 95, W = 300, H = W * sz / sx, D = 2, c = canvas.getContext('2d'), base = document.createElement('canvas'); canvas.width = base.width = W * D; canvas.height = base.height = H * D; const X = x => (x - x0) / sx * W, Z = z => (z - z0) / sz * H, k = W / sx;
  const b = base.getContext('2d'); b.scale(D, D); const R = (a, q, e, f, col) => { b.fillStyle = col; b.fillRect(X(a), Z(q), (e - a) * k, (f - q) * k); };
  R(HALL.x0 - .5, HALL.z0 - .5, HALL.x1 + .5, HALL.z1 + .5, '#59636d'); R(HALL.x0, HALL.z0, HALL.x1, HALL.z1, '#1f242a'); ROWS_Z.forEach((z, i) => { R(RACK_X, z - 1.15, RACK_END, z + 1.15, '#3d4a57'); if (PASS && i) R(PASS.x - 1.35, z - 1.15, PASS.x + 1.35, z + 1.15, '#1f242a'); }); R(49.4, -56.2, 60, -43, '#2a3037'); R(45.6, -42.4, 59.2, -13, '#2f3236'); R(45.8, -21.4, 59.4, -15.3, '#33495a'); R(-35.2, -53.2, -29.7, -26.8, '#2f3236'); BAYS.forEach(p => R(p.x - .7, p.z - .8, p.x + .7, p.z + .8, '#48525c')); PADS.forEach(p => R(p.x - .6, p.z - .6, p.x + .6, p.z + .6, '#48525c'));
  b.strokeStyle = '#6f7b87'; b.lineWidth = 2; for (const n in LINES) { b.beginPath(); LINES[n].pts.forEach(([x, z], i) => b[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); b.stroke(); } b.fillStyle = '#aeb7bf'; b.font = '600 8px "Segoe UI",sans-serif'; b.textAlign = 'center'; b.textBaseline = 'middle'; AISLES.forEach((z, a) => b.fillText(FACES[2 * a + 1] + '/' + FACES[2 * a + 2], X(-26.7), Z(z))); DOCKS.forEach(d => b.fillText(d.i + 1, X(d.x + 2.2), Z(19.4)));
  canvas.onclick = e => { const r = canvas.getBoundingClientRect(); go(x0 + (e.clientX - r.left) / r.width * sx, z0 + (e.clientY - r.top) / r.height * sz); };
  return { draw() {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W * D, H * D); c.drawImage(base, 0, 0); c.scale(D, D); const dot = (x, z, r, f, ring) => { c.beginPath(); c.arc(X(x), Z(z), r, 0, 7); c.fillStyle = f; c.fill(); if (ring) { c.lineWidth = 1.5; c.strokeStyle = ring; c.stroke(); } };
    for (const t of sim.trucks) { if (t.state === 'away') continue; const p = sim.pose(t); if (p.z > 36 || p.x > 61) continue; c.save(); c.translate(X(p.x), Z(p.z)); c.rotate(-p.ry); c.fillStyle = '#8b96a1'; c.fillRect(-1.3 * k, 0, 2.6 * k, 11 * k); c.restore(); }
    for (const a of sim.closed()) { c.fillStyle = '#f0565b88'; c.fillRect(X(RACK_X), Z(AISLES[a] - 1.8), (RACK_END - RACK_X) * k, 3.6 * k); } for (const p of sim.people) dot(p.x, p.z, p.home ? 2.4 : 1.9, p.home ? '#ff8a3c' : '#d3e04a', '#15181c');
    for (const p of sim.drill?.guests ?? []) if (!p.off) dot(p.x, p.z, 1.9, '#d3e04a', '#15181c'); for (const e of EXITS) { c.fillStyle = '#1fbf74'; c.fillRect(X(e.x) - 2.5, Z(e.z) - 2.5, 5, 5); }
    for (const { i } of sim.fleet) { const v = seen(i); dot(v.x, v.z, v.kind === 'Drone' ? 2.4 : 2.9, v.kind === 'Forklift' ? '#f0a93b' : v.lost ? '#a493ff' : v.kind === 'Drone' ? '#eef1f3' : '#5fa8ff', '#15181c'); }
    for (const f of sim.faults()) { if (f.away) continue; const p = f.sel ? where(f.sel)?.p : { x: -10, z: 8 }; if (p) dot(p.x, p.z, 4, f.sev === 'late' ? '#f0565b' : f.sev === 'risk' ? '#f0a93b' : '#a493ff', '#15181c'); }
    const q = camera(), px = X(q.x), pz = Z(q.z); c.save(); c.translate(Math.max(5, Math.min(W - 5, px)), Math.max(5, Math.min(H - 5, pz))); c.rotate(-q.yaw); c.beginPath(); c.moveTo(0, 0); c.lineTo(-13, -22); c.lineTo(13, -22); c.closePath(); c.fillStyle = '#1fd8ae40'; c.fill(); c.beginPath(); c.arc(0, 0, 4.2, 0, 7); c.fillStyle = '#1fd8ae'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#fff'; c.stroke(); c.restore(); return zoneAt(q.x, q.z);
  } };
}
