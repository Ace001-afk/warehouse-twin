// Fallen boxes, closed aisles and warning lights: draws what src/incidents.js and src/staff.js report.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { AISLES, RACK_X, RACK_END } from './sim.js';
import { WORK } from './incidents.js';
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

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
