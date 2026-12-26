// What the weather and the roads look like: rain, wet ground, a grey sky, and the traffic on the public road.
import * as THREE from 'three';
import { HALL } from './sim.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), LANE = 68.2, FAR = 230, CARS = [4, 14, 38], PACE = [13, 7.5, 1.3], COL = ['#8f979d', '#30363b', '#c9cdd0', '#5b2024', '#27435f', '#a9adaf', '#3c4a3f', '#1d2023'];
// A car or van from its side outline, 1.8 m wide with the cabin drawn in a little, as body and glass.
function shape(van) {
  const body = new THREE.Shape(), glass = new THREE.Shape(), draw = (s, P) => { s.moveTo(...P[0]); for (const p of P.slice(1)) p.length === 2 ? s.lineTo(...p) : s.quadraticCurveTo(...p); }, ext = (s, w, b) => { const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, -w / 2 + b); return g; };
  if (van) { draw(body, [[-2.6, .34], [-2.62, 2.1], [-2.6, 2.28, -2.42, 2.28], [1.05, 2.28], [1.35, 2.26, 1.5, 2.05], [2.02, 1.22], [2.62, 1.02, 2.66, .7], [2.66, .34]]); draw(glass, [[.55, 1.32], [.55, 2.05], [1.28, 2.05], [1.42, 2.0], [1.84, 1.32]]); }
  else { draw(body, [[-2.1, .3], [-2.16, .82], [-2.1, .98, -1.9, 1.0], [-1.55, 1.02], [-1.05, 1.42, -.5, 1.44], [.05, 1.45], [.5, 1.42, 1.02, .98], [1.85, .86, 2.12, .7], [2.14, .3]]); draw(glass, [[-1.38, 1.0], [-.95, 1.35, -.45, 1.37], [.02, 1.375], [.42, 1.34, .82, .99]]); }
  return [ext(body, van ? 1.96 : 1.78, .1), ext(glass, van ? 1.99 : 1.81, .06)];
}
const join = L => { const g = new THREE.BufferGeometry(), P = [], N = []; for (const q of L) { const n = q.index ? q.toNonIndexed() : q; P.push(...n.attributes.position.array); N.push(...n.attributes.normal.array); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g; };
export function makeOutside(scene, look, sim, air, lite, camera) {
  // traffic
  const mat = (c, r, m = 0) => look.live(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })), paint = mat('#ffffff', .3, .1), black = mat('#0b0d0f', .12), rubber = mat('#141414', .85), front = new THREE.MeshBasicMaterial({ color: '#fff3dc' }), rear = new THREE.MeshBasicMaterial({ color: '#c01612' });
  const wheels = r => join([[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => new THREE.CylinderGeometry(r, r, .24, 14).rotateX(Math.PI / 2).translate(x * 1.32, r, z * .78))), lamps = (x, y) => join([-1, 1].map(z => new THREE.BoxGeometry(.06, .13, .3).translate(x, y, z * .62)));
  const kinds = [false, true].map(van => { const [b, g] = shape(van), n = CARS[2], parts = [[b, paint], [g, black], [wheels(van ? .36 : .33), rubber], [lamps(van ? 2.72 : 2.2, .74), front], [lamps(van ? -2.7 : -2.24, .8), rear]].map(([geo, m]) => { const q = new THREE.InstancedMesh(geo, m, n); q.frustumCulled = false; q.count = 0; scene.add(q); return q; }); return { van, parts }; });
  const cars = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), one = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), tint = new THREE.Color(), jig = i => { const x = Math.sin(i * 91.7 + 4.1) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < CARS[2]; i++) cars.push({ x: 0, v: 0, van: jig(i) < .28, c: COL[Math.floor(jig(i + 50) * COL.length)], k: .85 + jig(i + 90) * .3 });
  let n = -1, wave = 0; const set = want => { cars.forEach((c, i) => { if (i >= Math.max(0, n) && i < want || n < 0) c.x = -FAR + (i + .5 + (jig(i + 9) - .5) * .5) * 2 * FAR / want; }); if (n >= 0) for (let i = 0; i < want; i++) cars[i].x = -FAR + (i + .5 + (jig(i + 9) - .5) * .5) * 2 * FAR / want; n = want; };
  function traffic(dt) {
    const jam = sim.road.jam, want = CARS[jam]; if (want !== n) set(want); wave += dt; const L = cars.slice(0, n).sort((a, b) => a.x - b.x); // they drive towards −x, so the one ahead has the smaller x
    L.forEach((c, i) => { const a = L[(i + n - 1) % n], gap = (c.x - a.x + 2 * FAR) % (2 * FAR) || 2 * FAR, stop = jam === 2 ? Math.max(0, Math.sin(c.x * .045 + wave * .35) * 1.6 + .3) : 1, go = Math.min(PACE[jam] * c.k * stop * (1 - .12 * sim.road.rain), Math.max(0, (gap - 7.4) * .8)); c.v += (go - c.v) * (1 - Math.exp(-dt * 1.6)); c.x -= c.v * dt; if (c.x < -FAR) c.x += 2 * FAR; });
    for (const { van, parts } of kinds) { let k = 0; for (let i = 0; i < n; i++) { const c = cars[i]; if (c.van !== van) continue; M.compose(P.set(c.x, -1.12, LANE), Q, one); for (const p of parts) p.setMatrixAt(k, M); parts[0].setColorAt(k, tint.set(c.c)); k++; } for (const p of parts) { p.count = k; p.instanceMatrix.needsUpdate = true; } if (parts[0].instanceColor) parts[0].instanceColor.needsUpdate = true; }
  }
  // rain: streaks in a box that travels with the camera, left out over the building
  const N = lite ? 2600 : 6000, pos = new Float32Array(N * 6), end = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const a = [jig(i * 3 + .1), jig(i * 3 + 1.3), jig(i * 3 + 2.7)]; pos.set([...a, ...a], i * 6); end.set([0, 1], i * 2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const U = { cam: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3() }, t: { value: 0 }, wet: air.wet, night: air.night }, rain = new THREE.LineSegments(geo, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: `attribute float end;uniform vec3 cam,box;uniform float t,wet;varying float a;
    void main(){vec3 fall=vec3(-3.2,-17.,1.4),c=vec3(cam.x,cam.y,cam.z),p=mod(position*box+fall*t*(box.y/26.)*.9-c,box)-box*.5+c;float show=step(fract(position.x*91.7+position.z*37.3),wet);
    p-=normalize(fall)*end*box.y*.034;bool in_=p.x>${(HALL.x0 - .4).toFixed(1)}&&p.x<${(HALL.x1 + .4).toFixed(1)}&&p.z>${(HALL.z0 - .4).toFixed(1)}&&p.z<22.4;if(in_||p.y<-1.1||show<.5){gl_Position=vec4(2.,2.,2.,1.);a=0.;return;}
    a=(.46-.30*end)*smoothstep(.0,.06,length(p-cam)/box.x);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fragmentShader: 'uniform float night;varying float a;void main(){gl_FragColor=vec4(mix(vec3(.80,.86,.92),vec3(.42,.45,.50),night),a);}' })); rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 5; scene.add(rain);
  let wet = 0, sent = -1;
  return { get wet() { return wet; }, step(dt, still, focus) {
    const to = [0, .55, 1][sim.road.rain]; wet = still ? to : wet + clamp(to - wet, -dt * .5, dt * .5); air.wet.value = wet; if (wet !== sent) { sent = wet; look.setWet(wet); } traffic(Math.min(dt, .1));
    rain.visible = wet > .01; if (rain.visible) { if (!still) U.t.value = (U.t.value + dt) % 1000; const h = camera.position.y, far = clamp(h, 6, 70), s = 26 + far * 1.5; U.box.value.set(s * 1.5, s * .8, s * 1.5); U.cam.value.copy(focus && h > 12 ? P.copy(camera.position).lerp(focus, .62) : camera.position); }
  } };
}
