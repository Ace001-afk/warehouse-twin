// Fits the drawn building to a changed layout: rack rows, the passage, chargers, floor paint, and the light that was baked for the usual layout.
import * as THREE from 'three';
import { ROWS_Z, RACK_X, RACK_END, POS_W, BAYS, PASS, LAYOUT } from './sim.js';
import { BASE, BAY_GAP, isBase } from './layout.js';
const EDGE = 1.6, HALF = POS_W, far = -56.2, near = -3.1; // EDGE: a row with the shadow at its feet
// Pairs of where something is now and where it was, from north to south. Between them everything is stretched evenly.
const knots = () => [[far, far], ...ROWS_Z.flatMap((z, i) => [[z - EDGE, BASE.rows[i] - EDGE], [z + EDGE, BASE.rows[i] + EDGE]]), [Math.max(near, ROWS_Z[7] + EDGE), Math.max(near, BASE.rows[7] + EDGE)]];
const stretch = (K, a, b, v) => { if (v <= K[0][a] || v >= K[K.length - 1][a]) return v; let i = 1; while (K[i][a] < v) i++; const p = K[i - 1], q = K[i]; return p[b] + (v - p[a]) / Math.max(1e-6, q[a] - p[a]) * (q[b] - p[b]); };

// For the shaders: where the light of this spot was baked. Under the passage it is the light of the nearest aisle.
export function wasAt() {
  if (isBase(LAYOUT)) return null; const f = v => v.toFixed(3), K = knots(), n = K.length;
  return `const float kn[${n}]=float[${n}](${K.map(k => f(k[0])).join()}); const float ko[${n}]=float[${n}](${K.map(k => f(k[1])).join()});
    vec2 wasAt(vec2 p){ if(p.x<-34.5&&p.y<${f(BASE.bays.z + 1.2)}&&p.y>-24.6){ float k=floor((${f(BAYS[0].z)}-p.y)/${f(BAY_GAP)}+.5); return vec2(p.x,k<0.||k>${f(BAYS.length - 1)}?${f(BASE.bays.z - BAY_GAP / 2)}:p.y+${f(-BAYS[0].z)}+k*${f(BAY_GAP)}-${f(-BASE.bays.z)}-min(k,${f(BASE.bays.n - 1)})*${f(BAY_GAP)}); } // the shadow of a charger
      float z=p.y, s=smoothstep(-26.6,-24.8,p.x)*smoothstep(43.,41.4,p.x); if(z<=kn[0]||z>=kn[${n - 1}]) return p;
      for(int i=1;i<${n};i++) if(z<kn[i]){ z=ko[i-1]+(z-kn[i-1])/max(1e-5,kn[i]-kn[i-1])*(ko[i]-ko[i-1]); break; }
      ${PASS ? `if(abs(p.x-${f(PASS.x)})<${f(HALF)}&&p.y>${f(ROWS_Z[0] + 2)}&&p.y<${f(ROWS_Z[7] + 1.4)}) z=-46.6+6.4*clamp(floor((z+49.8)/6.4),0.,6.);` : ''} return vec2(p.x,mix(p.y,z,s)); }`;
}
export const gapInPaint = () => PASS ? `if(abs(vWP.x-${PASS.x.toFixed(3)})<1.35&&vWP.z>${(ROWS_Z[0] + 2.4).toFixed(2)}&&vWP.z<-3.2) discard;` : '';

const read = (mesh, f) => { // f(triangle, its middle, its corners) for every triangle, in metres on the floor
  const g = mesh.geometry, P = g.attributes.position, I = g.index, n = (I ? I.count : P.count) / 3, q = [0, 1, 2].map(() => new THREE.Vector3()), c = new THREE.Vector3(); mesh.updateWorldMatrix(true, false);
  for (let t = 0; t < n; t++) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) { q[k].fromBufferAttribute(P, I ? I.getX(t * 3 + k) : t * 3 + k).applyMatrix4(mesh.matrixWorld); c.addScaledVector(q[k], 1 / 3); } f(t, c, q); }
};
const corner = (g, t, k) => g.index ? g.index.getX(t * 3 + k) : t * 3 + k, only = (g, T) => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); const I = new Uint32Array(T.length * 3); T.forEach((t, i) => { for (let k = 0; k < 3; k++) I[i * 3 + k] = corner(g, t, k); }); o.setIndex(new THREE.BufferAttribute(I, 1)); return o; };

// blocks: the groups that each draw two rows, north to south, and which rows those are.
export function reshape(site, blocks) {
  if (isBase(LAYOUT)) return; const cut = PASS && [PASS.x - HALF + .12, PASS.x + HALF - .12], seen = new Map();
  for (const [group, first] of blocks) for (const m of [...(group.isMesh ? [group] : group.children)]) {
    if (!m.isMesh) continue; const mid = (BASE.rows[first] + BASE.rows[first + 1]) / 2;
    if (!seen.has(m.geometry)) { const T = [[], [], [], []]; read(m, (t, c) => { T[(c.z > mid ? 1 : 0) + (cut && c.x > cut[0] && c.x < cut[1] ? 2 : 0)].push(t); }); seen.set(m.geometry, { T, made: {} }); }
    const { T, made } = seen.get(m.geometry), old = m.geometry, host = m.parent;
    [0, 1].forEach(k => { const row = first + k, whole = !cut || row === 0, key = k + (whole ? 'w' : 'c'); made[key] ??= only(old, whole ? [...T[k], ...T[k + 2]] : T[k]); const o = new THREE.Mesh(made[key], m.material); o.name = m.name; o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); o.position.z += ROWS_Z[row] - BASE.rows[row]; host.add(o); }); host.remove(m);
  }
  // Chargers and the paint around them: one bay serves as the pattern for all.
  const bays = BASE.bays, oldEnd = bays.z - (bays.n - 1) * BAY_GAP, newEnd = BAYS[BAYS.length - 1].z, long = [[oldEnd - 1.3, newEnd - 1.3], [bays.z + 1.3, BAYS[0].z + 1.3]], K = knots();
  const parts = []; site.traverse(o => { if (o.isMesh && /^(line|floor)_/.test(o.name)) parts.push(o); });
  for (const m of parts) {
    const paint = m.name.startsWith('floor'); if (paint && m.name !== 'floor_3') continue; const keep = [], one = [], all = []; let total = 0, g = m.geometry;
    read(m, (t, c, q) => { total++; const z = q.map(v => v.z), wide = Math.max(...z) - Math.min(...z) > 2.3; if (c.x < (paint ? -32.9 : -35.1) && c.z > oldEnd - 1.3 && c.z < bays.z + 1.3 && c.y < 1.6) { if (wide) all.push(t); else if (c.z > bays.z - BAY_GAP / 2) one.push(t); } else keep.push(t); });
    const inverse = m.matrixWorld.clone().invert(), v = new THREE.Vector3(), copy = (T, f) => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k], A = new Float32Array(T.length * 3 * a.itemSize); T.forEach((t, i) => { for (let c = 0; c < 3; c++) for (let d = 0; d < a.itemSize; d++) A[(i * 3 + c) * a.itemSize + d] = a.getComponent(corner(g, t, c), d); }); o.setAttribute(k, new THREE.BufferAttribute(A, a.itemSize)); } const P = o.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); v.z = f(v.z, v.x); v.applyMatrix4(inverse); P.setXYZ(i, v.x, v.y, v.z); } return o; };
    const add = geo => { const o = new THREE.Mesh(geo, m.material); m.parent.add(o); o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); };
    if (keep.length < total) { for (const b of BAYS) if (one.length) add(copy(one, z => z + b.z - bays.z)); if (all.length) add(copy(all, z => long[0][1] + (z - long[0][0]) / (long[1][0] - long[0][0]) * (long[1][1] - long[0][1]))); }
    if (paint) { add(copy(keep, (z, x) => x > -25.2 && x < 41.6 && z > -51.5 && z < near ? stretch(K, 1, 0, z) : z)); m.visible = false; } else if (keep.length < total) m.geometry = only(g, keep);
  }
  site.updateMatrixWorld(true);
}
