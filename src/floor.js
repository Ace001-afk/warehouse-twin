// People, fallen boxes, closed aisles and warning lights: draws what src/incidents.js reports.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { AISLES, RACK_X, RACK_END } from './sim.js';
import { WORK } from './incidents.js';
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export function makePeople(scene, look, sim, blob) {
  const M = (c, r = .8) => look.live(new THREE.MeshStandardMaterial({ color: c, roughness: r })), vest = [M(0xf26a12), M(0xc9dc1c)], navy = M(0x1c2636), boot = M(0x17181a), skin = [M(0xb98062), M(0x7d5238)], hat = [M(0xf4f4f0, .35), M(0xf2b90f, .35)], band = M(0xe4e8ea, .3), glove = M(0x34383c);
  return sim.crew.map((c, k) => {
    const g = new THREE.Group(), body = new THREE.Group(), add = (to, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; }, limb = (to, x, y, z = 0) => { const q = new THREE.Group(); q.position.set(x, y, z); to.add(q); return q; };
    body.position.y = .9; g.add(body); add(body, new RoundedBoxGeometry(.33, .2, .21, 4, .07), navy, 0, .03); add(body, new RoundedBoxGeometry(.41, .52, .25, 5, .09), vest[k], 0, .33); for (const y of [.2, .36]) add(body, new RoundedBoxGeometry(.418, .045, .258, 4, .02), band, 0, y); for (const s of [-1, 1]) add(body, new THREE.BoxGeometry(.045, .26, .262), band, s * .11, .46);
    add(body, new THREE.CylinderGeometry(.055, .065, .1, 14), skin[k], 0, .62); const head = limb(body, 0, .66); add(head, new THREE.SphereGeometry(.105, 22, 16), skin[k], 0, .1, .005).scale.set(.88, 1.12, 1); add(head, new THREE.SphereGeometry(.128, 24, 12, 0, 7, 0, 1.5), hat[k], 0, .135, 0).scale.set(.95, .95, 1.08); add(head, new THREE.CylinderGeometry(.135, .14, .014, 24), hat[k], 0, .142, .02).scale.set(.95, 1, 1.15);
    const arms = [-1, 1].map(s => { const a = limb(body, s * .245, .54), f = limb(a, 0, -.27); add(a, new THREE.CapsuleGeometry(.052, .2, 5, 12), navy, 0, -.12); add(f, new THREE.CapsuleGeometry(.043, .18, 5, 12), navy, 0, -.11); add(f, new THREE.SphereGeometry(.05, 12, 10), glove, 0, -.25); return { a, f, s }; });
    const legs = [-1, 1].map(s => { const a = limb(g, s * .095, .9), f = limb(a, 0, -.42); add(a, new THREE.CapsuleGeometry(.078, .3, 5, 12), navy, 0, -.2); add(f, new THREE.CapsuleGeometry(.062, .28, 5, 12), navy, 0, -.18); add(f, new RoundedBoxGeometry(.105, .09, .27, 3, .035), boot, 0, -.435, .05); return { a, f, s }; });
    g.add(blob(.5, .5)); scene.add(g); let w = 0, b = 0;
    return { g, step(dt, now) {
      const c = sim.crew[k], go = c.walking ? 1 : 0, at = c.state === 'working' ? 1 : 0; w += (go - w) * (1 - Math.exp(-dt * 9)); b += (at - b) * (1 - Math.exp(-dt * 5)); const q = c.dist * 3.3, s = Math.sin(q) * w, t = now / 1000, low = b * (.5 + .5 * Math.sin(t * 1.5 + k)); g.position.set(c.x, 0, c.z); g.rotation.y = c.h;
      for (const l of legs) { l.a.rotation.x = -s * l.s * .55 - b * .5 * low; l.f.rotation.x = Math.max(0, Math.sin(q * 1 + (l.s > 0 ? 2.2 : 5.34))) * .8 * w + b * 1.0 * low; }
      body.position.y = .9 + Math.abs(Math.cos(q)) * .025 * w - .09 * low * b; for (const l of legs) l.a.position.y = body.position.y; body.rotation.x = .05 * w + b * (.25 + .55 * low); head.rotation.x = -body.rotation.x * .4; head.rotation.y = (1 - w) * (1 - b) * Math.sin(t * .5 + k * 2) * .5;
      for (const a of arms) { a.a.rotation.x = s * a.s * .5 - b * (.7 + .5 * Math.sin(t * 3.1 + a.s)); a.a.rotation.z = a.s * .07; a.f.rotation.x = -.25 - .25 * w - b * (.5 + .3 * Math.sin(t * 4.3 + a.s)); }
    } };
  });
}

export function makeHazards(scene, look, sim) {
  const strips = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(RACK_END - RACK_X, 3.7).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: 0 } }, vertexShader: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'varying vec3 p;uniform float o;void main(){float s=step(.5,fract((p.x+p.z)*.42));gl_FragColor=vec4(mix(vec3(.9,.06,.05),vec3(1.,.36,.2),s),o*(.13+.17*s));}' })); m.position.set((RACK_X + RACK_END) / 2, .035, 0); m.visible = false; m.renderOrder = 1; scene.add(m); return m; });
  const lamps = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 3.2, .2) })); m.visible = false; scene.add(m); return m; });
  const orange = look.live(new THREE.MeshStandardMaterial({ color: 0xe8480f, roughness: .55 })), white = look.live(new THREE.MeshStandardMaterial({ color: 0xeceeee, roughness: .4 })), cones = Array.from({ length: 6 }, () => { const g = new THREE.Group(), a = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; g.add(o); }; a(new RoundedBoxGeometry(.36, .035, .36, 2, .012), orange, .018); a(new THREE.CylinderGeometry(.025, .13, .52, 24), orange, .29); a(new THREE.CylinderGeometry(.062, .087, .12, 24), white, .33); g.visible = false; scene.add(g); return g; });
  return { step(now, drawBox, still) {
    let s = 0, l = 0, k = 0; for (const q of sim.incidents) {
      if (q.aisle >= 0 && s < 3) { const m = strips[s++]; m.visible = true; m.position.z = AISLES[q.aisle]; m.material.uniforms.o.value = still ? .8 : .7 + .2 * Math.sin(now / 500); }
      if (q.kind === 'robot' && l < 3) { const v = sim.fleet[q.veh], m = lamps[l++]; m.visible = still || now % 700 < 380; m.position.set(v.x, v.kind === 'Forklift' ? 2.32 : v.carry ? 1.95 : .5, v.z); }
      if (q.kind === 'boxes') {
        const from = sim.slots[q.slot], age = sim.t - q.t, left = Math.ceil(q.boxes.length * (1 - q.done / WORK.boxes)); q.boxes.forEach((b, i) => { if (i >= left) return; const e = Math.max(0, Math.min(1, (age - b.wait) / .85)); if (age < b.wait) return; const x = from.x + (b.x - from.x) * smooth(e), z = from.z + (b.z - from.z) * (.45 + .55 * e), top = from.y + .5, tip = b.tip * Math.PI / 2; drawBox(b, x, b.y + (top - b.y) * (1 - e * e), z, b.ry, tip + (1 - e) * 2.4 * (i % 2 ? 1 : -1)); });
        if (q.state === 'work') for (const z of [-1.1, 1.1]) if (k < 6) { const c = cones[k++]; c.visible = true; c.position.set(q.x - 1.95, 0, q.z + z); }
      }
    }
    for (; s < 3; s++) strips[s].visible = false; for (; l < 3; l++) lamps[l].visible = false; for (; k < 6; k++) cones[k].visible = false;
  } };
}
