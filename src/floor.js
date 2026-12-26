// People, fallen boxes, closed aisles and warning lights: draws what src/incidents.js and src/staff.js report.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AISLES, RACK_X, RACK_END } from './sim.js';
import { WORK } from './incidents.js';
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// Everyone is drawn together: one instanced mesh per body part, so twenty people cost about as much as one.
const NOBODY = { x: 0, z: 0, h: 0, dist: 0, off: true };
// list: who to draw. most: how many there can be.
export function makePeople(scene, look, sim, blobMat, lite, list = () => sim.people, most = sim.people.length) {
  const N = most, col = new THREE.Color(), rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, lite ? 1 : 3, r), cap = (r, l) => new THREE.CapsuleGeometry(r, l, lite ? 3 : 4, lite ? 8 : 12);
  const at = (g, c, x = 0, y = 0, z = 0, k) => { g = g.index ? g.toNonIndexed() : g; if (k) g.scale(...k); g.translate(x, y, z); col.set(c); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const mat = (r, tint) => look.live(new THREE.MeshStandardMaterial({ roughness: r, vertexColors: !tint })), cloth = mat(.8), shiny = mat(.3), dyed = mat(.8, true), shell = mat(.35, true), NAVY = 0x1c2636, BOOT = 0x17181a, BAND = 0xe4e8ea, GLOVE = 0x34383c, X = 0xffffff, parts = [];
  // node: which joint the part hangs from. tint: a colour per person.
  const part = (node, m, L, tint) => { const mesh = new THREE.InstancedMesh(mergeGeometries(L), m, N); mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (tint) for (let i = 0; i < N; i++) mesh.setColorAt(i, col.set(tint(i))); scene.add(mesh); parts.push({ mesh, node }); return mesh; };
  // Those who fix incidents wear orange or yellow with their own hats, the supervisor a white hat, everyone else yellow.
  const role = i => most !== sim.people.length ? 'guest' : sim.people[i].role, vest = i => role(i) === 'guest' ? [0x56718f, 0x7d5a46, 0x4b6b57, 0xc9dc1c, 0x6e6f78][i % 5] : !role(i) ? [0xf26a12, 0xc9dc1c][i] : role(i) === 'lead' ? 0xf26a12 : 0xc9dc1c, SKIN = [0xb98062, 0x7d5238, 0xd9a583, 0x5c3b28, 0xc6926c, 0x9a6a49], skin = i => SKIN[(i * 7 + (i > 5 ? i >> 2 : 0)) % 6], hat = i => !role(i) ? [0xf4f4f0, 0xf2b90f][i] : role(i) === 'lead' ? 0xf4f4f0 : role(i) === 'load' || role(i) === 'unload' ? 0xf2b90f : role(i) === 'back' ? 0x2f9e63 : 0x2f6fc4;
  part('body', cloth, [at(rb(.33, .2, .21, .07), NAVY, 0, .03)]); part('body', shiny, [...[.2, .36].map(y => at(rb(.418, .045, .258, .02), BAND, 0, y)), ...[-1, 1].map(s => at(new THREE.BoxGeometry(.045, .26, .262), BAND, s * .11, .46))]);
  part('body', dyed, [at(rb(.41, .52, .25, .09), X, 0, .33)], vest); part('body', dyed, [at(new THREE.CylinderGeometry(.055, .065, .1, 12), X, 0, .62)], skin); part('head', dyed, [at(new THREE.SphereGeometry(.105, lite ? 14 : 20, lite ? 10 : 14), X, 0, .1, .005, [.88, 1.12, 1])], skin);
  part('head', shell, [at(new THREE.SphereGeometry(.128, lite ? 14 : 22, lite ? 7 : 10, 0, 7, 0, 1.5), X, 0, .135, 0, [.95, .95, 1.08]), at(new THREE.CylinderGeometry(.135, .14, .014, lite ? 14 : 22), X, 0, .142, .02, [.95, 1, 1.15])], hat);
  for (const k of [0, 1]) { part('arm' + k, cloth, [at(cap(.052, .2), NAVY, 0, -.12)]); part('hand' + k, cloth, [at(cap(.043, .18), NAVY, 0, -.11), at(new THREE.SphereGeometry(.05, 10, 8), GLOVE, 0, -.25)]); part('leg' + k, cloth, [at(cap(.078, .3), NAVY, 0, -.2)]); part('foot' + k, cloth, [at(cap(.062, .28), NAVY, 0, -.18), at(rb(.105, .09, .27, .035), BOOT, 0, -.435, .05)]); }
  part('tablet', cloth, [at(rb(.2, .014, .27, .006), 0x1b1e22), at(new THREE.BoxGeometry(.17, .004, .23), 0x7fb6d8, 0, .008)]); const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(.8, .8).rotateX(-Math.PI / 2), blobMat, N); shade.frustumCulled = false; scene.add(shade); parts.push({ mesh: shade, node: 'floor' });
  const P = Array.from({ length: N }, (_, k) => {
    const joint = (to, x = 0, y = 0, z = 0) => { const q = new THREE.Group(); q.position.set(x, y, z); to?.add(q); return q; }, root = joint(), body = joint(root, 0, .9), head = joint(body, 0, .66), J = { root, body, head, floor: joint(root, 0, .006), tablet: joint(body, 0, .33, .36) }; J.tablet.rotation.x = .6;
    for (const i of [0, 1]) { const s = i ? 1 : -1; J['arm' + i] = joint(body, s * .245, .54); J['hand' + i] = joint(J['arm' + i], 0, -.27); J['leg' + i] = joint(root, s * .095, .9); J['foot' + i] = joint(J['leg' + i], 0, -.42); } return { J, w: 0, b: 0, l: 0, d: 0 };
  });
  const near = (o, k, to, f) => { o[k] += (to - o[k]) * f; };
  return { step(dt, now) {
    const L = list(), t = now / 1000; for (const p of parts) p.mesh.visible = L.length > 0; if (!L.length) return; P.forEach((o, k) => {
      const c = L[k] ?? NOBODY, J = o.J, slow = 1 - Math.exp(-dt * 7); near(o, 'w', c.walking ? 1 : 0, 1 - Math.exp(-dt * 9)); near(o, 'b', c.state === 'working' ? 1 : 0, 1 - Math.exp(-dt * 5)); near(o, 'l', c.pose === 'lift' || c.pose === 'desk' ? 1 : 0, slow); near(o, 'd', c.pose === 'note' ? 1 : 0, slow);
      // w: walking. b: bent over a repair. l: handling something at belt height. d: writing on a tablet.
      const { w, b, l, d } = o, q = c.dist * 3.3, s = Math.sin(q) * w, low = b * (.5 + .5 * Math.sin(t * 1.5 + k)), desk = c.pose === 'desk' ? 1 : 0; { const [x, z] = sim.aside(c); J.root.position.set(c.x + x, c.y || 0, c.z + z); J.root.scale.setScalar(c.off ? .0001 : 1); } J.root.rotation.y = c.h;
      J.body.position.y = .9 + Math.abs(Math.cos(q)) * .025 * w - .09 * low * b; J.body.rotation.x = .05 * w + b * (.25 + .55 * low) + l * (desk ? .08 : .16 + .07 * Math.sin(t * 5 + k)); J.head.rotation.x = -J.body.rotation.x * .4 + d * .38 + l * .28; J.head.rotation.y = (1 - w) * (1 - b) * (1 - l) * (1 - d) * Math.sin(t * .5 + k * 2) * .5;
      for (const i of [0, 1]) { const e = i ? 1 : -1, arm = J['arm' + i], hand = J['hand' + i], leg = J['leg' + i], foot = J['foot' + i], own = 1 - Math.max(l, d); leg.position.y = J.body.position.y; leg.rotation.x = -s * e * .55 - b * .5 * low; foot.rotation.x = Math.max(0, Math.sin(q + (i ? 2.2 : 5.34))) * .8 * w + b * low;
        arm.rotation.x = own * (s * e * .5 - b * (.7 + .5 * Math.sin(t * 3.1 + e))) - l * (desk ? .55 + .05 * Math.sin(t * 6 + e * 2) : .85 + .22 * Math.sin(t * 5 + k)) - d * .5; arm.rotation.z = e * (.07 - .12 * d); hand.rotation.x = own * (-.25 - .25 * w - b * (.5 + .3 * Math.sin(t * 4.3 + e))) - l * (desk ? .95 + .08 * Math.sin(t * 7 + e * 2) : .55) - d * (1.05 + (i ? .1 * Math.sin(t * 4) : 0)); }
      J.tablet.scale.setScalar(c.role === 'lead' || c.role === 'stock' ? Math.max(.001, d) : .001); J.root.updateMatrixWorld(true); for (const p of parts) p.mesh.setMatrixAt(k, J[p.node].matrixWorld);
    }); for (const p of parts) p.mesh.instanceMatrix.needsUpdate = true;
  } };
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
