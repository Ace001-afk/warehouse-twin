// Full warehouse twin: draws what src/sim.js reports. World: three x = sim x, y up, z = sim z. Docks face +z.
import './start.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Sim, DOCKS, LINES, CAP, BELT_Y, ROWS_Z, RACK_X, RACK_END, HALL, DISPLAY, FORK, STAGE_X, catOf, prodOf, goodsOf, CATS, BAYS, PASS } from './sim.js';
import { reshape } from './reshape.js';
import { dayStart } from './feed.js';
import { live } from './start.js';
import { clockAt } from './live.js';
import { loaded, shown, failed } from './loading.js';
import { ahead } from './traffic.js';
import { makeLook, SITE, HOLE } from './look.js';
import { makeSensing } from './sense.js';
import { makePanel } from './panel.js';
import { makeHud, frameOf, wide } from './hud.js';
import { makeHistory } from './history.js';
import { makeHeat } from './ops.js';
import { makeHazards } from './floor.js';
import { makePeople, loadCrew } from './crew.js';
import { makeBench } from './bench.js';
import { PROPS } from './props.js';
import { makeExits } from './exits.js';
import { makeOutside } from './outside.js';
import { BELT, SPOT } from './returns.js';
import { makeOverlay, makeRoutes, makeDrone, makePods, makeCCTV, makeMap } from './extras.js';

const $ = s => document.querySelector(s), touch = matchMedia('(pointer: coarse)').matches, lite = touch || new URLSearchParams(location.search).has('lite');
const canvas = $('#view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.info.autoReset = false;
let ratio = Math.min(devicePixelRatio, lite ? 1.5 : 2); renderer.toneMapping = THREE.AgXToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(54, 1, .08, 1200), V = (x, y, z) => new THREE.Vector3(x, y, z);
const total = lite ? 51 : 61; let done = 0; const tick = () => { done++; if (done <= total) loaded(done / total * .9, 'Loading racks, trucks and goods'); }; // how many files there are to load; the last tenth is for building the scene
const look = makeLook(renderer, lite, tick), sim = new Sim(7), past = makeHistory(sim), sensing = makeSensing(sim, past), seen = sensing.seen, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
for (let i = live ? Math.round(clockAt(live.S.feed, Date.now()) * 30) : 2700; i > 0; i--) sim.step(1 / 30); // open on a working shift, not an empty building
if (!live) sim.setRisk(true, true); // no made-up incidents between real parcels
sim.log.length = Math.min(sim.log.length, 6);

// ---------- sky and surroundings ----------
const air = { night: { value: 0 }, wet: { value: 0 } };
const HZ = 'vec3 hz=mix(vec3(.95,1.15,1.36),vec3(.030,.036,.055),night);hz=mix(hz,mix(vec3(.50,.56,.62),vec3(.022,.025,.032),night),wet);';
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: air, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform float night,wet;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){vec3 n=normalize(d);${HZ}vec3 z=mix(vec3(.16,.40,1.10),vec3(.006,.010,.024),night);float s=pow(max(dot(n,vec3(.196,.785,.588)),0.),220.)*8.*(1.-night)*(1.-wet);if(wet>0.){vec2 q=n.xz/max(n.y+.12,.12)*1.6;float cl=vn(q)*.55+vn(q*2.3+7.)*.3+vn(q*5.1+3.)*.15;z=mix(z,mix(mix(vec3(.26,.30,.35),vec3(.58,.63,.68),cl),vec3(.012,.013,.017)*(1.+cl),night),wet);}gl_FragColor=vec4(mix(hz,z,pow(clamp(n.y,0.,1.),.55))+s*vec3(1.,.93,.8),1.);}` })); scene.add(sky);
const ground = new THREE.Mesh(new THREE.CircleGeometry(880, 48), new THREE.ShaderMaterial({ uniforms: air, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;uniform float night,wet;
  float slab(vec2 p){float dr=step(60.3,p.x)*step(p.x,98.)*step(abs(p.y+17.),3.4),co=step(86.2,p.x)*step(p.x,98.)*step(-17.,p.y)*step(p.y,-5.)*step(8.6,length(p-vec2(86.2,-5.)));return max(max(dr,co),step(abs(p.x-98.2),4.4));}
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){${HZ}float n=vn(w.xz*.05)*.5+vn(w.xz*.31)*.3+vn(w.xz*2.3)*.2;vec3 c=mix(vec3(.10,.125,.045),vec3(.19,.19,.09),n);float a=smoothstep(54.2,54.5,w.z)*smoothstep(71.4,71.1,w.z);float b=slab(w.xz)*(1.-a);c=mix(c,vec3(.085)*(.8+.4*n)+vec3(.5)*step(abs(w.x-98.2),.08)*step(fract(w.z/6.),.5),b);float e=max(step(abs(w.z-54.8),.09),step(abs(w.z-70.8),.09));float dash=step(abs(w.z-65.6),.08)*step(fract(w.x/6.),.5);c=mix(c,vec3(.085)*(.8+.4*n)+vec3(.5)*max(e,dash),a);
  c*=mix(vec3(2.3,2.3,2.2),vec3(.10,.10,.12),night)*mix(1.,.44,wet);c=mix(c,hz*.42,wet*.35*max(a,b)*(.6+.8*vn(w.xz*.21)));gl_FragColor=vec4(mix(c,hz,smoothstep(mix(90.,45.,wet),mix(420.,260.,wet),length(w-cameraPosition))),1.);}` })); ground.rotation.x = -Math.PI / 2; ground.position.y = -1.13; scene.add(ground);

// ---------- goods: instanced pallets in two detail levels ----------
let META, KIT = {}, racks = [], KINDS = [], BY = [];
// Which pallet models suit which product. Names are matched against the goods lists in sim.js; everything else ships in cartons.
const SHAPES = { load_crates: ['bottle crate', 24, /drinks|water/i], load_barrels: ['barrel', 4, /olive/i], load_drums: ['drum', 4, /paint/i], load_tank: ['tank', 1, /plant feed/i], load_sacks: ['sack', 30, /rice|pet food|coffee/i], load_wrapped: ['wrapped unit', 1, /desk|shel|bed|wardrobe|mattress|hoses/i], load_tower: ['carton', 40, /television|console|laptop|linen|coat|paper/i], load_boxes: ['carton', 22, null], crate: [null, 0, /tool sets|dumbbells|ladders|scooters|stools/i], tote: [null, 0, /pots|storage boxes|pens|chargers|gloves|socks/i] };
function sortKinds() {
  KINDS = [...META.loads.map((m, i) => ({ ...m, key: 'load' + i })), ...Object.keys(SHAPES).filter(k => KIT[k + '_hi']).map(k => ({ key: k, kind: SHAPES[k][0], n: SHAPES[k][1], pack: true }))];
  const plain = KINDS.map((k, i) => i).filter(i => KINDS[i].kind === 'carton');
  BY = CATS.map(c => c.goods.map(g => { const own = KINDS.map((k, i) => i).filter(i => SHAPES[KINDS[i].pack ? KINDS[i].key : KINDS[i].kind]?.[2]?.test(g)); return own.length ? own : plain; }));
}
const variant = load => { const l = BY[catOf(load)][prodOf(load)]; return l[(load >> 6) % l.length]; };
const matOf = (p, opt) => typeof p.mat === 'string' ? look.make(p.mat, { live: opt }) : (p[opt.slots ? 'racked' : 'loose'] ??= look.live(p.mat.clone(), opt));
const yawOf = s => s.f % 2 ? Math.PI / 2 : -Math.PI / 2; // turns the load's aisle face towards its aisle
const tmp = new THREE.Object3D(), jig = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x) - .5; };
function readKit(root) { root.traverse(o => { if (!o.isMesh) return; const p = o.name.match(/^(load\d+_(?:hi|lo)|parcel\d+)/) || o.parent.name.match(/^(load\d+_(?:hi|lo)|parcel\d+)/); (KIT[p[1]] ??= []).push({ geo: o.geometry, mat: look.clean(o.material) }); }); }
function buildRacks() {
  KINDS.forEach((k, v) => ['hi', 'lo'].forEach(lod => {
    const cap = 340, matrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16), slot = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); matrix.setUsage(THREE.DynamicDrawUsage); slot.setUsage(THREE.DynamicDrawUsage);
    const meshes = KIT[`${k.key}_${lod}`].filter(p => !(lite && p.mat === 'print')).map(p => { const g = p.geo.clone(); g.setAttribute('slot', slot); const m = new THREE.InstancedMesh(g, matOf(p, { slots: true }), 1); m.instanceMatrix = matrix; m.frustumCulled = false; m.count = 0; scene.add(m); return m; }); racks.push({ v, lod, cap, matrix, slot, meshes, n: 0 });
  }));
}
const lastCam = V(1e9, 0, 0), lastDir = V(0, 0, 0), dirNow = V(0, 0, 0), frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere();
let restock = true; const opt = { color: 'goods', level: -1, routes: false, heat: '' };
function placeRacks(camera, force) {
  if (sensing.moved) { restock = true; sensing.moved = false; } camera.getWorldDirection(dirNow); if (!force && !restock && !sim.dirtySlots.size && camera.position.distanceTo(lastCam) < .6 && dirNow.dot(lastDir) > .9995) return; lastCam.copy(camera.position); lastDir.copy(dirNow); sim.dirtySlots.clear(); restock = force;
  frustum.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (const r of racks) r.n = 0; const near = (lite ? 7 : 15) ** 2;
  for (const s of sim.slots) {
    const load = sensing.hold.size && sensing.hold.has(s.i) ? sensing.hold.get(s.i) : s.full ? s.load : null; if (load === null || opt.color !== 'goods' || (opt.level >= 0 && s.l !== opt.level)) continue; ball.center.set(s.x, s.y + .5, s.z); ball.radius = 1.9; if (!frustum.intersectsSphere(ball)) continue;
    const d = ball.center.distanceToSquared(camera.position), r = racks[variant(load) * 2 + (d < near ? 0 : 1)]; if (r.n >= r.cap) continue;
    tmp.position.set(s.x + jig(s.i) * .05, s.l * 1.75 + .012, s.z + jig(s.i + 9) * .04); tmp.rotation.set(0, yawOf(s) + jig(s.i + 5) * .035, 0); tmp.updateMatrix(); tmp.matrix.toArray(r.matrix.array, r.n * 16); r.slot.array[r.n++] = s.i;
  }
  for (const r of racks) { r.matrix.needsUpdate = r.slot.needsUpdate = true; for (const m of r.meshes) { m.count = r.n; m.visible = r.n > 0; } }
}
class Carrier { // one free-standing pallet load that can change contents
  constructor() { this.g = new THREE.Group(); this.v = -1; }
  set(load) { const v = variant(load); if (v === this.v) return; this.v = v; this.g.clear(); for (const p of KIT[KINDS[v].key + '_hi']) this.g.add(new THREE.Mesh(p.geo, matOf(p, {}))); }
}

// ---------- parcels ----------
const PMAX = 460, par = [];
const kindOf = p => p.type === 'Tote' ? 3 : p.type === 'Mailer' ? 4 : +p.id.slice(-1) % 3;
function buildParcels() { META.parcels.forEach((_, k) => { const matrix = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 16), 16); matrix.setUsage(THREE.DynamicDrawUsage); par.push({ n: 0, matrix, meshes: KIT['parcel' + k].map(q => { const m = new THREE.InstancedMesh(q.geo, look.make(q.mat, { live: { slots: 'parcel' } }), 1); m.instanceMatrix = matrix; m.frustumCulled = false; scene.add(m); return m; }) }); });
  for (const p of par) for (const m of p.meshes) m.geometry.setAttribute('slot', new THREE.InstancedBufferAttribute(new Float32Array(PMAX).fill(-1), 1)); }
const box = p => { const d = META.parcels[kindOf(p)], k = clamp(p.w / .6, .85, 1.18); return [d[0] * k, d[1] * k, d[2] * clamp(p.h / .45, .8, 1.2)]; };
function drawParcel(p, x, y, z, ry, k = 1, tilt = 0) { const s = par[kindOf(p)], b = box(p), d = META.parcels[kindOf(p)]; if (s.n >= PMAX) return; tmp.position.set(x, y + Math.abs(Math.sin(tilt)) * b[1] / 2, z); tmp.rotation.set(tilt, ry, 0, 'YXZ'); tmp.scale.set(b[0] / d[0] * k, b[2] / d[2] * k, b[1] / d[1] * k); tmp.updateMatrix(); tmp.matrix.toArray(s.matrix.array, s.n++ * 16); tmp.scale.setScalar(1); tmp.rotation.order = 'XYZ'; }
const bay = i => [((i % 3) - 1) * .74, 1.105 + (Math.floor(i / 3) % 2) * .5, -(8.0 - Math.floor(i / 6) * 1.25)]; // place in the trailer, truck axes
function stepParcels(dt, now) {
  for (const s of par) s.n = 0; hazards.step(now, (b, x, y, z, ry, tilt) => drawParcel(b, x, y, z, ry, 1, tilt), still); bench.step(dt, drawParcel);
  for (const p of sim.parcels.values()) {
    if (p.state !== 'belt') continue; const v = p.view ??= { x: p.x, z: p.z, ry: p.ry, k: 0, on: p.line };
    if (Math.hypot(p.x - v.x, p.z - v.z) > 1.6) { v.x = p.x; v.z = p.z; v.ry = p.ry; v.k = 0; } v.x = p.x; v.z = p.z; v.k = Math.min(1, v.k + dt * 4);
    v.ry += Math.atan2(Math.sin(p.ry - v.ry), Math.cos(p.ry - v.ry)) * (1 - Math.exp(-dt * 7)); drawParcel(p, v.x, BELT_Y, v.z, jig(+p.id.slice(3)) * .16, smooth(v.k)); // belts move parcels sideways without turning them
  }
  for (const t of sim.trucks) {
    if (t.state !== 'docked') continue; const q = sim.pose(t);
    t.ids.forEach((id, i) => { const p = sim.parcels.get(id); if (!p) return; const l = bay(i), v = p.view ??= { x: q.x, z: 21.4, k: 1 }; v.in = Math.min(1, (v.in || 0) + dt * .9); const e = smooth(v.in), X = q.x - l[0], Y = l[1] - 1.1, Z = q.z - l[2]; p.x = v.x = q.x + (X - q.x) * e; p.z = v.z = 21.4 + (Z - 21.4) * e; p.y = BELT_Y + (Y - BELT_Y) * smooth(e * 1.6); const a = jig(+id.slice(3)) * .16; drawParcel(p, p.x, p.y, p.z, a + (jig(i) * .05 - Math.PI / 2 - a) * smooth(e * 1.3)); });
  }
  for (const s of par) { s.matrix.needsUpdate = true; for (const m of s.meshes) { m.count = s.n; m.visible = s.n > 0; } }
}

// ---------- vehicles ----------
const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(9px)'; x.fillStyle = '#000'; x.fillRect(24, 24, 80, 80); return new THREE.CanvasTexture(c); })();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: .8, polygonOffset: true, polygonOffsetFactor: -4 });
const blob = (w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.6, d * 1.6), blobMat); m.rotation.x = -Math.PI / 2; m.position.y = .006; return m; };
const fleet = [], trucks = [], stage = new Carrier(), station = new Carrier(), back = new Carrier(), drones = []; let people = null, hazards = null, bench = null, exits = null, outside = null;
function buildFleet(fork, amr, truck) {
  for (const r of [fork, amr]) r.traverse(o => { if (o.isMesh) look.live(o.material); }); truck.traverse(o => { if (o.isMesh) look.live(o.material, { truck: true }); });
  for (const v of sim.fleet) {
    if (v.kind === 'Drone') { const d = makeDrone(look); scene.add(d.g, d.beam); drones.push({ v, d }); continue; }
    const root = new THREE.Group(), c = new Carrier(), o = { v, root, c, was: null }; scene.add(root);
    if (v.kind === 'Forklift') {
      const f = fork.clone(), P = o.P = {}; for (const k of ['body', 'mast', 'carriage', 'wheel_fL', 'wheel_fR', 'wheel_rL', 'wheel_rR']) P[k] = f.getObjectByName(k); root.add(f, blob(1.15, 2.2));
      o.stages = [P.mast, ...[1, 2].map(i => { const m = P.mast.clone(); m.scale.x = 1 - i * .09; f.add(m); return m; })]; scene.add(c.g);
    } else { root.add(amr.clone(), blob(.86, 1.3)); scene.add(c.g); }
    c.shadow = blob(1.05, 1.2); scene.add(c.shadow); fleet.push(o);
  }
  for (const t of sim.trucks) { const m = truck.clone(), root = new THREE.Group(); root.add(m); const s = blob(2.5, 11.6); s.position.set(0, .012, -5.7); root.add(s); scene.add(root); trucks.push({ t, root, doors: root.getObjectByName('doors') }); }
  for (const c of [stage, station, back]) { scene.add(c.g); c.g.add(new THREE.Group()); c.shadow = blob(1.05, 1.2); scene.add(c.shadow); }
}
const wp = V(0, 0, 0), due = act => { let b = null, near = 1e9; for (const { v } of fleet) { const s = seen(v.i); if (v.next === undefined || s.carry) continue; const d = v.act === act || (s !== v && v.carry && v.cargo === v.next && (v.kind === 'Forklift') === (act === 'stage')) ? 0 : ahead(v, act); if (d >= 0 && d < near) { near = d; b = v; } } return b; };
function stepFleet(dt, now) {
  for (const { v, d } of drones) d.step(seen(v.i), dt, now);
  for (const o of fleet) {
    const { root, c } = o, v = seen(o.v.i); root.position.set(v.x, 0, v.z); root.rotation.y = v.h + Math.PI; c.g.visible = c.shadow.visible = v.carry; if (v.carry) c.set(v.cargo);
    const r = smooth(v.reach);
    if (o.P) {
      const P = o.P, y = v.lift + .05; P.carriage.position.y = y;
      o.stages.forEach((m, i) => { m.position.y = Math.max(0, y - .75) * (i + 1) / 3; m.visible = !i || y > .8; });
      // Every wheel rolls by the distance it really covers, and points along its own path around the turning centre.
      const X = v.x + Math.sin(v.h) * .46, Z = v.z + Math.cos(v.h) * .46, b = o.was ?? { X, Z, h: v.h }, go = (X - b.X) * Math.sin(v.h) + (Z - b.Z) * Math.cos(v.h), dh = Math.atan2(Math.sin(v.h - b.h), Math.cos(v.h - b.h)), sn = Math.sin(v.steer), cs = Math.cos(v.steer); o.was = { X, Z, h: v.h };
      for (const [k, x] of [['fL', .455], ['fR', -.455]]) P['wheel_' + k].rotation.x -= (go - dh * x) / .30;
      for (const [k, x] of [['rL', .4], ['rR', -.4]]) { const a = Math.atan2(sn, cs + sn * x / 1.12), w = P['wheel_' + k]; w.rotation.set(w.rotation.x - ((go - dh * x) * Math.cos(a) - dh * 1.12 * Math.sin(a)) / .235, a, 0, 'YXZ'); }
      if (v.carry) { root.updateMatrixWorld(); wp.set(0, y + .03, -FORK).applyMatrix4(root.matrixWorld); c.g.position.copy(wp); c.g.quaternion.copy(root.quaternion).multiply(FACE); }
    } else if (v.carry) {
      const x = v.x + ((v.tx ?? v.x) - v.x) * r, z = v.z + ((v.tz ?? v.z) - v.z) * r; if (v.act === 'take') o.rel = yawOf(v.slot) - v.h; else if (v.act === 'put') o.rel = yawOf(v.slot) - v.h; else if (v.act === 'fetch') o.rel = 0; else if (v.act === 'back' && v.plan[0]) o.rel = yawOf(v.plan[0]) - Math.PI / 2;
      c.g.position.set(x, .3 * (1 - smooth(r * 2.5 - 1.2)) + .01, z); c.g.rotation.set(0, v.h + (o.rel ?? 0), 0);
    }
    if (v.carry) { c.shadow.position.set(c.g.position.x, .008, c.g.position.z); c.shadow.visible = c.g.position.y < .8; c.shadow.rotation.z = c.g.rotation.y; }
  }
  const bk = due('back'), up = due('stage'); back.g.visible = back.shadow.visible = !!bk; if (bk) { back.set(bk.next); back.g.position.set(-25.2, .01, 2.4); back.shadow.position.set(-25.2, .008, 2.4); }
  stage.g.visible = stage.shadow.visible = !!up; if (up) { stage.set(up.next); stage.g.position.set(STAGE_X, .01, -1.5); stage.g.rotation.y = Math.PI; stage.shadow.position.set(STAGE_X, .008, -1.5); }
  const st = sim.station; station.g.visible = station.shadow.visible = !!st; if (st) { station.set(st.load); station.g.position.set(-18.1, .01, 2.4); station.shadow.position.set(-18.1, .008, 2.4); }
  for (const { t, root, doors } of trucks) { root.visible = t.state !== 'away'; if (!root.visible) continue; const p = sim.pose(t); root.position.set(p.x, -1.1, p.z); root.rotation.y = p.ry + Math.PI; doors.visible = t.state !== 'docked'; }
}
const FACE = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2); // the load's aisle face looks back at the driver

// ---------- signs: rack labels, dock boards ----------
function rackLabels() {
  const c = document.createElement('canvas'); c.width = 3072; c.height = 4096; const x = c.getContext('2d'); x.fillStyle = '#f4f3ee'; x.fillRect(0, 0, 3072, 4096); x.textBaseline = 'middle'; const P = [], N = [], T = [], I = [];
  for (const s of sim.slots) {
    if (s.gone) continue; const i = s.i, u = i % 24, v = Math.floor(i / 24), X = u * 128, Y = v * 32; x.fillStyle = '#111'; x.font = '700 21px "Segoe UI",sans-serif'; x.fillText(s.id, X + 5, Y + 17); let q = X + 80; for (let k = 0; k < 9; k++) { const w = 1 + (i * 7 + k * k * 3) % 3; x.fillRect(q, Y + 5, w, 22); q += w + 1 + (i + k) % 2; } x.beginPath(); const d = s.l ? -1 : 1; x.moveTo(X + 118, Y + 16 + d * 7); x.lineTo(X + 113, Y + 16 - d * 5); x.lineTo(X + 123, Y + 16 - d * 5); x.fill();
    const f = s.f % 2 ? 1 : -1, z = ROWS_Z[s.f >> 1] + f * 1.1625, cx = s.x + (s.l ? -.2 : .2), cy = Math.max(1, s.l) * 1.75 - .068, w = .15 * f, h = .0375, b = P.length / 3; P.push(cx - w, cy - h, z, cx + w, cy - h, z, cx + w, cy + h, z, cx - w, cy + h, z); for (let k = 0; k < 4; k++) N.push(0, 0, f);
    T.push(u / 24, (v + 1) / 128, (u + 1) / 24, (v + 1) / 128, (u + 1) / 24, v / 128, u / 24, v / 128); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; const signs = new THREE.Mesh(g, look.live(new THREE.MeshStandardMaterial({ map: t, roughness: .45, polygonOffset: true, polygonOffsetFactor: -2 }))); scene.add(signs); steel.push(signs);
}
const boards = [], clock = t => { const m = Math.floor(dayStart() + t * DISPLAY / 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
function buildBoards() {
  DOCKS.forEach((d, i) => {
    const c = document.createElement('canvas'); c.width = 768; c.height = 208; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(3.0, .8125), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.7, 1.7, 1.7) })); m.position.set(d.x, 6.55, 21.60); m.rotation.y = Math.PI; scene.add(m);
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.12, .93, .1), look.live(new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: .5 }))); b.position.set(d.x, 6.55, 21.66); scene.add(b); boards.push({ c, t, s: '' });
    if (i > 2) { const q = document.createElement('canvas'); q.width = q.height = 256; const x = q.getContext('2d'); x.fillStyle = '#1550a4'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '700 50px Arial'; x.fillText('DOCK', 128, 70); x.font = '700 160px Arial'; x.fillText(i + 1, 128, 222); const qt = new THREE.CanvasTexture(q); qt.colorSpace = THREE.SRGBColorSpace; qt.anisotropy = 8; const s = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), look.live(new THREE.MeshStandardMaterial({ map: qt, roughness: .45 }))); s.position.set(d.x + 1.95, 3.85, 21.92); s.rotation.y = Math.PI; scene.add(s); }
  });
}
export const dockText = t => t.state === 'docked' ? t.go ? 'Leaves when yard is clear' : t.held ? 'Held' : 'Leaves ' + clock(sim.t + Math.max(0, t.cutoff)) : t.state === 'arriving' ? 'Arriving' : t.state === 'leaving' ? 'Leaving' : t.eta > sim.t + 10 ? `Late, due ${clock(t.eta)}` : 'Next truck due';
function drawBoards() {
  sim.trucks.forEach((t, i) => { const b = boards[i], d = DOCKS[i], s = dockText(t) + t.load; if (s === b.s) return; b.s = s; const x = b.c.getContext('2d'); x.fillStyle = '#07090a'; x.fillRect(0, 0, 768, 208); x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillStyle = '#ffb347'; x.font = '700 84px "Segoe UI",sans-serif'; x.fillText(d.city, 24, 88, 540); x.textAlign = 'right'; x.fillText(`${t.load}/${CAP}`, 744, 88); x.textAlign = 'left'; x.font = '600 54px "Segoe UI",sans-serif'; x.fillStyle = '#e9ecee'; x.fillText(dockText(t), 24, 156); x.fillStyle = '#2b3033'; x.fillRect(24, 178, 720, 12); x.fillStyle = '#ffb347'; x.fillRect(24, 178, 720 * t.load / CAP, 12); b.t.needsUpdate = true; });
}
// Outside walls, only shown to a camera standing in the yard (the baked walls face inwards so the building can be viewed from above).
const facade = new THREE.Group();
function buildFacade() {
  const mat = look.make('wall', { live: {} }).clone(); mat.vertexColors = false; mat.userData = {}; look.live(mat); const was = mat.onBeforeCompile; mat.onBeforeCompile = s => { was(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', HOLE + '#include <map_fragment>'); }; mat.customProgramCacheKey = () => 'facade'; const add = (w, h, x, y, z, ry) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2, uv.getY(i) * h / 2); const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.rotation.y = ry; facade.add(m); };
  const e = [HALL.x0, ...DOCKS.flatMap(d => [d.x - 1.35, d.x + 1.35]), HALL.x1]; for (let i = 0; i < e.length; i += 2) add(e[i + 1] - e[i], 3.1, (e[i] + e[i + 1]) / 2, 1.55, 22.02, 0); add(96, 7.4, 12, 6.8, 22.02, 0); const L = HALL.z1 - HALL.z0, m = (HALL.z1 + HALL.z0) / 2; add(L, 11.6, 60.31, 4.7, m, Math.PI / 2); add(L, 11.6, -36.31, 4.7, m, -Math.PI / 2); add(96, 11.6, 12, 4.7, HALL.z0 - .3, Math.PI); facade.visible = false; scene.add(facade);
}

// ---------- alerts and selection marks ----------
function badge(bg, ch) { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.fillStyle = bg; x.strokeStyle = '#0e1013'; x.lineWidth = 6; x.beginPath(); x.arc(48, 40, 34, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(38, 74); x.lineTo(48, 93); x.lineTo(58, 74); x.fillStyle = '#0e1013'; x.fill(); x.font = '800 50px "Segoe UI",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 48, 42); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthWrite: false, toneMapped: false }); }
const BADGE = { risk: badge('#f0a93b', '!'), late: badge('#f0565b', '×'), check: badge('#a493ff', '?'), sel: badge('#1fd8ae', '●') }, pins = Array.from({ length: 26 }, () => { const s = new THREE.Sprite(BADGE.risk); s.center.set(.5, 0); s.scale.setScalar(.034); s.visible = false; scene.add(s); return s; });
const mark = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: new THREE.Color(.01, 1.15, .72), transparent: true })); mark.visible = false; scene.add(mark);
const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(.09, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(.01, 1.0, .62) }), 140); dots.frustumCulled = false; dots.visible = false; scene.add(dots);
function trail(p, now) { // the belt route still ahead of a parcel
  const pts = [[p.x, p.z]], dx = DOCKS[p.dest].x; if (p.line[0] !== 'd') { if (p.line === 'qa') pts.push([58, 8]); else if (p.line !== 'main') { const L = LINES[p.line]; for (const q of L.seg) if (q.s + q.l > p.s + .01) pts.push([q.ax + q.dx * q.l, q.az + q.dz * q.l]); } pts.push([dx, 8]); } pts.push([dx, 21.6]);
  let n = 0, off = (now / 700) % 1 * .8; for (let i = 1; i < pts.length && n < 140; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az); let t = off; for (; t < l && n < 140; t += .8) { tmp.position.set(ax + (bx - ax) * t / l, BELT_Y + .02, az + (bz - az) * t / l); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); dots.setMatrixAt(n++, tmp.matrix); } off = t - l; } dots.count = n; dots.instanceMatrix.needsUpdate = true;
}
let sel = null;
const where = s => { // focus point and box of a selection
  if (!s) return null; if (s.parcel) { const p = sim.parcels.get(s.parcel); if (!p) return null; if (p.state !== 'belt') { const t = sim.trucks.find(t => t.ids.includes(p.id)); if (t && t.state !== 'docked') return { ...where({ dock: t.i }), far: true }; return { p: V(p.x, (p.y ?? 0) + .25, p.z), b: box(p), ry: 0, h: Math.PI, inside: true }; } const b = box(p); return { p: V(p.view?.x ?? p.x, BELT_Y + b[2] / 2, p.view?.z ?? p.z), b: [b[1] + .06, b[2] + .06, b[0] + .06], ry: Math.PI / 2 + jig(+p.id.slice(3)) * .16, h: p.ry }; }
  if (s.inc) { const q = sim.incidents.find(q => q.n === s.inc); if (!q) return null; if (q.kind === 'robot') return { ...where({ veh: q.veh }), h: -Math.PI / 2 }; return q.kind === 'belt' ? { p: V(-10, 1.35, 8), b: [2.2, 1.3, 1.3], ry: 0, h: 0 } : { p: V(q.x, .5, q.z), b: [3.4, 1.1, 3.3], ry: 0, h: -Math.PI / 2 }; }
  if (s.ret === 'area') return { p: V(54, .9, BELT.z - 1), b: [10, 1.8, 3.4], ry: 0, h: -.6 };
  if (s.ret) { const q = sim.back?.items.find(q => q.id === s.ret); if (!q) return null; if (q.at === 'robot') { const v = sim.fleet.find(v => v.bring?.includes(q.id)); return v ? where({ veh: v.i }) : null; } if (q.at === 'done') return q.slot === undefined ? null : { ...where({ slot: q.slot }), far: false }; const b = box(q).map(n => n * .8); return { p: V(q.view?.x ?? q.x, (q.view?.y ?? q.y) + b[2] / 2, q.view?.z ?? q.z), b: [b[0] + .05, b[2] + .05, b[1] + .05], ry: q.view?.ry ?? 0, h: 0 }; }
  if (s.who !== undefined) { const p = sim.people[s.who]; return { p: V(p.x, .95 + (p.y || 0), p.z), b: [.72, 1.9, .72], ry: p.h, h: p.base ?? p.h }; }
  if (s.slot !== undefined) { const q = sim.slots[s.slot]; return { p: V(q.x, q.l * 1.75 + .78, q.z), b: [1.27, 1.56, 1.06], ry: 0, h: q.f % 2 ? 0 : Math.PI }; }
  if (s.veh !== undefined && sim.fleet[s.veh].kind === 'Drone') { const v = seen(s.veh); return { p: V(v.x, v.y, v.z), b: [1.15, .34, 1.15], ry: v.h, h: v.h }; }
  if (s.veh !== undefined) { const v = seen(s.veh), f = v.kind === 'Forklift'; return { p: V(v.x + (f ? Math.sin(v.h) * .5 : 0), f ? 1.1 : .5, v.z + (f ? Math.cos(v.h) * .5 : 0)), b: f ? [1.3, 2.3, 3.6] : [.95, v.carry ? 1.7 : .4, 1.35], ry: v.h, h: v.base ?? v.h }; }
  const t = sim.trucks[s.dock], p = sim.pose(t); return { p: V(p.x + Math.sin(p.ry) * 5.6, .8, p.z + Math.cos(p.ry) * 5.6), b: [2.6, 4, 11.6], ry: p.ry, h: p.ry, truck: t.state !== 'docked' };
};
const ray = new THREE.Raycaster(), rb = new THREE.Box3(), ro = new THREE.Ray(), im = new THREE.Matrix4(), hit = V(0, 0, 0);
function pick(e) {
  const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera); let best = null, bd = 1e9; const grow = touch || cam.orbit ? .14 : .03;
  const test = (s, g = 0) => { const w = where(s); if (!w) return; tmp.position.copy(w.p); tmp.rotation.set(0, w.ry, 0); tmp.updateMatrix(); ro.copy(ray.ray).applyMatrix4(im.copy(tmp.matrix).invert()); rb.min.set(-w.b[0] / 2 - g, -w.b[1] / 2 - g, -w.b[2] / 2 - g); rb.max.copy(rb.min).negate(); if (ro.intersectBox(rb, hit)) { const d = hit.distanceTo(ro.origin); if (d < bd) { bd = d; best = s; } } };
  for (const p of sim.parcels.values()) if (p.state === 'belt') test({ parcel: p.id }, grow); sim.incidents.forEach(q => test({ inc: q.n }, grow)); sim.back?.items.forEach(q => { if (q.at !== 'done' && q.at !== 'robot') test({ ret: q.id }, grow); }); sim.people.forEach((p, i) => { if (!p.off) test({ who: i }); }); sim.fleet.forEach((_, i) => test({ veh: i }, grow)); sim.slots.forEach(s => { if (!s.gone && (opt.level < 0 || s.l === opt.level)) test({ slot: s.i }); }); sim.trucks.forEach((t, i) => { if (t.state !== 'away') test({ dock: i }); }); select(best, best && best.slot === undefined && best.dock === undefined && !cam.orbit);
}
export function select(s, follow = false) { sel = s; if (!s && cam.orbit?.of) release(); mark.visible = false; if (s && follow) goTo(s); panel.card(s); }

// Answers light up in the building, seen through whatever stands in front of them.
const glow = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(.02, 1.0, .66), transparent: true, opacity: .4, depthTest: false, depthWrite: false }), 700); glow.frustumCulled = false; glow.visible = false; glow.renderOrder = 5; scene.add(glow); let lit = [];
function drawLit(now) { let n = 0; for (const s of lit) { const w = where(s); if (!w || w.far || n >= 700) continue; tmp.position.copy(w.p); tmp.rotation.set(0, w.ry, 0); tmp.scale.set(...w.b); tmp.updateMatrix(); glow.setMatrixAt(n++, tmp.matrix); } tmp.scale.setScalar(1); glow.visible = n > 0 && !tv.on; glow.count = n; glow.instanceMatrix.needsUpdate = true; glow.material.opacity = still ? .4 : .36 + .12 * Math.sin(now / 420); }
function highlight(L, to) { // light the results and bring them all into view
  lit = L; if (to) return view(to); const P = L.map(where).filter(w => w && !w.far).map(w => w.p); if (!P.length) return; const b = new THREE.Box3().setFromPoints(P), c = b.getCenter(V(0, 0, 0)), r = b.getSize(V(0, 0, 0)).length() / 2; if (r > 38) return view('overview');
  tvOff(); press(null); mixIn(1.8); cam.fixed = null; cam.orbit = { c: V(clamp(c.x, -40, 64), 0, clamp(c.z, -56, 66)), az: .5, el: .78, d: clamp(r * 2.9, 24, 128) * (innerWidth < innerHeight ? 1.4 : 1) };
}
// After a jump in time every drawn thing takes its state from the rebuilt simulation.
past.restored = () => {
  sensing.restart();
  for (const o of fleet) { o.v = sim.fleet[o.v.i]; o.was = null; const at = o.v.slot ?? sim.slots[o.v.from]; o.rel = o.v.carry && at ? yawOf(at) - Math.PI / 2 : 0; } for (const d of drones) d.v = sim.fleet[d.v.i]; for (const k of trucks) k.t = sim.trucks[k.t.i]; restock = true;
  for (const p of sim.parcels.values()) p.view = p.state === 'belt' ? { x: p.x, z: p.z, ry: p.ry, k: 1, on: p.line } : { x: p.x, z: p.z, k: 1, in: 1 };
};

// ---------- camera: walking, or orbiting a point or a moving thing ----------
const VIEWS = { overview: { orbit: { c: V(10, 0, -4), az: .5, el: .74, d: 134 } }, racks: { p: V(41.6, 1.7, -7.4), t: V(25, 2.0, -8.3) }, shelves: { p: V(-34.0, 1.8, -21.2), t: V(-32.0, .9, -28) }, sorting: { p: V(-16.4, 3.3, 3.0), t: V(8, .5, 11.5) }, docks: { p: V(-2.6, 2.5, 12.6), t: V(13.5, 1.2, 22.4) }, yard: { p: V(-13, 3.2, 44), t: V(14, 1.4, 24) } };
const hud = makeHud(), cam = { yaw: 0, pitch: 0, mix: null, orbit: null, vel: V(0, 0, 0) }, keys = {}, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const aim = (p, t) => { const d = t.clone().sub(p).normalize(); return [Math.atan2(-d.x, -d.z), Math.asin(clamp(d.y, -1, 1))]; }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const mixIn = (sec = 2) => { cam.mix = { p: camera.position.clone(), y: cam.yaw, q: cam.pitch, t: 0, sec: still ? .01 : sec }; };
const press = n => { document.querySelectorAll('#views [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === n)); hud.marks(); };
export function view(n) { tv.on = n === 'cctv'; document.body.classList.toggle('tv', tv.on); if (tv.on) { release(); press(n); tv.fresh = true; return; } const v = VIEWS[n]; press(n); mixIn(); cam.fixed = null; if (v.orbit) cam.orbit = { ...v.orbit, c: v.orbit.c.clone(), d: v.orbit.d * (innerWidth < innerHeight ? 1.5 : 1) }; else { cam.orbit = null; cam.fixed = v; } }
const tvOff = () => { tv.on = false; document.body.classList.remove('tv'); };
function goAt(x, z, d = 26) { tvOff(); press(null); mixIn(1.6); cam.fixed = null; cam.orbit = { c: V(clamp(x, -40, 64), 0, clamp(z, -56, 66)), az: cam.orbit?.of ? .5 : cam.orbit?.az ?? cam.yaw, el: d < 26 ? .62 : .78, d: d < 26 && innerWidth < innerHeight ? d * 1.5 : d }; }
export function goTo(s) { const w = where(s); if (!w) return; if (s.ret === 'area') return goAt(52.4, -18.2, 17); tvOff(); press(null); mixIn(1.8); cam.fixed = null; const veh = s.veh !== undefined, dock = s.dock !== undefined; if (s.slot !== undefined) { cam.orbit = null; const z = w.h ? -1 : 1; cam.fixed = { p: w.p.clone().add(V(1.1, .35, z * 2.3)), t: w.p }; cam.fixed.p.y = Math.max(1.2, cam.fixed.p.y); return; }
  if (dock && sim.trucks[s.dock].state === 'docked') { cam.orbit = null; cam.fixed = { p: V(DOCKS[s.dock].x - 2.1, 2.3, 15.2), t: V(DOCKS[s.dock].x + .3, 1.0, 23) }; return; }
  cam.orbit = { of: s, c: w.p.clone(), az: 0, el: s.who !== undefined ? .3 : veh ? .42 : dock ? .3 : .55, d: s.inc ? 9 : s.who !== undefined ? 4.4 : veh ? 5.6 : dock ? 17 : 3.4, turn: s.inc || s.who !== undefined ? w.h + Math.PI : w.h }; }
const release = () => { if (cam.orbit) { cam.orbit = null; } cam.fixed = null; cam.mix = null; press(null); };
const blocked = p => { if (p.y > 7.4) return; const mid = c => PASS && Math.abs(p.x - PASS.x) < 1 && c > 0; for (const [n, r] of ROWS_Z.entries()) if (Math.abs(p.z - r) < 1.42 && !mid(n) && p.x > RACK_X - .9 && p.x < RACK_END + .9) { const q = [[p.z - r + 1.42, () => { p.z = r - 1.42; }], [r + 1.42 - p.z, () => { p.z = r + 1.42; }], [p.x - RACK_X + .9, () => { p.x = RACK_X - .9; }], [RACK_END + .9 - p.x, () => { p.x = RACK_END + .9; }]].sort((a, b) => a[0] - b[0])[0]; q[1](); } };
// Keep a following camera out of the racks: slide it to the side its target is on.
const clearRacks = (p, c) => { if (p.y > 7.4) return; for (const r of ROWS_Z) if (Math.abs(p.z - r) < 1.42 && p.x > RACK_X - .5 && p.x < RACK_END + .5) p.z = r + (c.z < r ? -1.42 : 1.42); };
function limit(p) { if (p.z > 22.4) { p.x = clamp(p.x, -48, 68); p.z = clamp(p.z, 24.4, 71); p.y = clamp(p.y, -.2, 60); } else { p.x = clamp(p.x, -35.3, 59.3); p.z = clamp(p.z, -55.5, 21.3); p.y = clamp(p.y, .4, 9.2); blocked(p); } }
function stepCam(dt) {
  let P = camera.position, Y = cam.yaw, Q = cam.pitch; const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) + (keys.touch || 0), r = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), u = (keys.e ? 1 : 0) - (keys.q ? 1 : 0);
  if (cam.orbit) {
    const o = cam.orbit; if (o.of) { const w = where(o.of); if (!w) { select(null); return; } o.c.lerp(w.p, 1 - Math.exp(-dt * 9)); if (w.truck && o.of.dock === undefined) o.d = Math.max(o.d, 15); o.turn += wrap(w.h + Math.PI - o.turn) * (1 - Math.exp(-dt * 1.6)); } else if (f || r) { const a = o.az, s = o.d * .6 * dt; o.c.x = clamp(o.c.x + (-Math.sin(a) * f + Math.cos(a) * r) * s, -40, 64); o.c.z = clamp(o.c.z + (-Math.cos(a) * f - Math.sin(a) * r) * s, -56, 66); }
    const a = o.az + (o.of ? o.turn : 0), h = Math.cos(o.el) * o.d; P = V(o.c.x + Math.sin(a) * h, o.c.y + Math.sin(o.el) * o.d, o.c.z + Math.cos(a) * h); if (o.of && o.c.z < 22) { P.x = clamp(P.x, -35.4, 59.4); P.z = Math.max(P.z, -55.6); if (P.z < 22) P.y = Math.min(P.y, 9); clearRacks(P, o.c); } if (P.y < .35) P.y = .35; [Y, Q] = aim(P, o.c);
  } else if (cam.fixed) { P = cam.fixed.p; [Y, Q] = aim(P, cam.fixed.t); }
  if (cam.mix) { const m = cam.mix; m.t = Math.min(1, m.t + dt / m.sec); const e = ease(m.t); camera.position.lerpVectors(m.p, P, e); cam.yaw = m.y + wrap(Y - m.y) * e; cam.pitch = m.q + (Q - m.q) * e; if (m.t === 1) { cam.mix = null; if (cam.fixed) { cam.fixed = null; } } }
  else if (cam.orbit) { camera.position.copy(P); cam.yaw = Y; cam.pitch = Q; }
  else { const sp = keys.shift ? 7 : 3; const want = V(-Math.sin(cam.yaw) * f + Math.cos(cam.yaw) * r, u, -Math.cos(cam.yaw) * f - Math.sin(cam.yaw) * r).multiplyScalar(sp); cam.vel.lerp(want, 1 - Math.exp(-dt * 9)); if (cam.vel.lengthSq() > 1e-5) { camera.position.addScaledVector(cam.vel, dt); limit(camera.position); } }
  camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ'); camera.updateMatrixWorld();
  const c = camera.position, out = c.z > 22.05 || c.x < HALL.x0 || c.x > HALL.x1 || c.z < HALL.z0 || c.y > 9.6; roof.visible = !out; facade.visible = out && c.y < 9.6; const near = clamp(c.y > 12 ? 1 : .08, .08, 1); if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
}
addEventListener('keydown', e => { if (e.target.matches?.('input,select')) return; const k = e.key.toLowerCase(); if ('wasdqe'.includes(k) || k.startsWith('arrow')) { if (e.target.matches?.('button') && k.startsWith('arrow')) return; keys[k] = true; if (cam.orbit?.of || cam.fixed) release(); if (k.startsWith('arrow')) e.preventDefault(); } if (k === 'shift') keys.shift = true; if (k === 'escape') { panel.escape(); panel.sheet(false); select(null); } });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const ptr = new Map(); let moved = 0, gap = 0;
canvas.addEventListener('pointerdown', e => { hud.hintOff(); if (cam.orbit) hud.gsap.killTweensOf(cam.orbit); if (!ptr.size) moved = 0; ptr.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch {} if (ptr.size === 2) { const [a, b] = [...ptr.values()]; gap = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; } });
canvas.addEventListener('pointermove', e => {
  const q = ptr.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (moved <= 5) return;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom(gap / g); gap = g; if (cam.orbit && !cam.orbit.of) pan(dx / 2, dy / 2); return; }
  if (cam.orbit) { cam.mix = null; if (e.buttons & 2 || e.shiftKey) { if (!cam.orbit.of) pan(dx, dy); return; } cam.orbit.az -= dx * .005; cam.orbit.el = clamp(cam.orbit.el + dy * .004, .06, 1.5); if (!cam.orbit.of) press(null); }
  else { if (cam.fixed || cam.mix) release(); cam.yaw += dx * .0032; cam.pitch = clamp(cam.pitch + dy * .0032, -1.4, 1.4); }
});
const pan = (dx, dy) => { const o = cam.orbit, k = o.d * .0014, s = Math.sin(o.az), c = Math.cos(o.az); o.c.x = clamp(o.c.x - (dx * c + dy * s) * k, -40, 64); o.c.z = clamp(o.c.z + (dx * s - dy * c) * k, -56, 66); };
const zoom = k => { if (cam.orbit) { cam.mix = null; cam.orbit.d = clamp(cam.orbit.d * k, cam.orbit.of ? 1.8 : 9, cam.orbit.of ? 30 : 190); } else { if (cam.fixed || cam.mix) release(); const d = (1 - k) * 6; camera.position.add(V(-Math.sin(cam.yaw) * Math.cos(cam.pitch) * d, Math.sin(cam.pitch) * d, -Math.cos(cam.yaw) * Math.cos(cam.pitch) * d)); limit(camera.position); } };
canvas.addEventListener('pointerup', e => { if (ptr.delete(e.pointerId) && moved <= 5) pick(e); }); canvas.addEventListener('pointercancel', e => ptr.delete(e.pointerId)); canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); if (cam.orbit) hud.gsap.killTweensOf(cam.orbit); zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0009)); }, { passive: false });
const fwd = $('#fwd'); fwd.onpointerdown = e => { e.preventDefault(); if (cam.orbit) { const c = camera.position; release(); if (c.y > 9) return view('sorting'); } if (cam.fixed) release(); keys.touch = 1; }; fwd.onpointerup = fwd.onpointercancel = fwd.onpointerleave = () => { keys.touch = 0; };

// ---------- frame ----------
const tv = makeCCTV(renderer, scene, sim, lite, seen), overlay = makeOverlay(scene, sim), heat = makeHeat(scene, sim, () => panel.safety.list()), routes = makeRoutes(scene); let pods = null, map = null;
const steel = [];
function option(k, v) { opt[k] = v; restock = true; for (const o of steel) o.visible = opt.color === 'goods' || opt.level < 0; overlay.update(opt.color, opt.level); heat.update(opt.heat); }
function above(all) { tvOff(); select(null); press(null); mixIn(1.8); cam.fixed = null; cam.orbit = { c: V(all ? 11 : 8, 0, all ? -14 : -20), az: .0, el: 1.16, d: (innerWidth < innerHeight ? 150 : 100) * (all ? 1.2 : 1) }; }
let mode = 'day', dim = 1, roof = new THREE.Group(); const EXPO = { day: 1.25, night: 1.5 };
export async function setLight(m) { await look.lightSet(m); mode = m; for (let i = 10; i >= 0; i--) { dim = i / 10; await new Promise(r => setTimeout(r, still ? 0 : 22)); } await look.setMode(m); air.night.value = m === 'night' ? 1 : 0; renderer.toneMappingExposure = EXPO[m]; lamps(m); for (let i = 0; i <= 10; i++) { dim = i / 10; await new Promise(r => setTimeout(r, still ? 0 : 30)); } }
const heads = new THREE.Group(); function lamps(m) { heads.visible = m === 'night'; }
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lite ? 2 : 4 }), composer = new EffectComposer(renderer, rt);
const pass = new RenderPass(scene, camera); composer.addPass(pass); composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), .16, .55, 1.9)); composer.addPass(new OutputPass());
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, dim: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D tDiffuse;uniform float t,dim;varying vec2 u;
  void main(){vec3 c=texture2D(tDiffuse,u).rgb;c=mix(c,c*c*(3.-2.*c),.6);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.10);vec2 d=u-.5;c*=(1.-dot(d,d)*.30)*dim;
  float n=fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5;gl_FragColor=vec4(c+n*.012,1.);}` }); composer.addPass(grade);
function size() { const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); const f = frameOf(); tv.layout(w, h, f.l, f.t, f.b, f.r); lens(); }
function lens() { const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight; const f = frameOf(); camera.aspect = w / h; camera.fov = w / h < 1 ? 70 : 54; if (wide()) camera.setViewOffset(w, h, (f.r - f.l) / 2, (f.b - f.t) / 2, w, h); else if (h > w && (!$('#card').hidden || !$('#answer').hidden || !$('#safe').hidden)) camera.setViewOffset(w, h, 0, h * .17, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); }
addEventListener('resize', size); let t0 = 0, slow = 0, last = 0, acc = 0, frames = 0, ui = 1, hb = 0; const perf = { fps: 0, tris: 0, calls: 0 };
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || .016); acc += now - last; last = now; frames++; past.tick(dt); sensing.step(now, dt); const pace = past.pace; stepFleet(dt, now); stepParcels(dt * past.speed * pace, now); people.step(dt * pace, now); exits.step(dt, now, still); outside.step(dt * (past.playing || past.isLive ? 1 : 0) || 0, still, cam.orbit?.c); hud.tick(dt); stepCam(dt); pods?.step(past.isLive ? dt * pace : past.playing ? Math.min(.2, dt * past.speed) : 0); if (!tv.on) placeRacks(camera);
  if (acc > 1500) { perf.fps = Math.round(frames / acc * 1000); slow = perf.fps < 32 && now - t0 > 6000 && !document.hidden ? slow + 1 : 0; if (slow > 1 && ratio > .8) { ratio = Math.max(.8, ratio * .8); size(); slow = 0; } acc = frames = 0; }
  const w = where(sel); mark.visible = !!w && !w.far && !(sel.dock !== undefined && w.truck === false); if (mark.visible) { mark.position.copy(w.p); mark.rotation.y = w.ry; mark.scale.set(...w.b); mark.material.opacity = .75 + .25 * Math.sin(now / 260); }
  drawLit(now); hud.place(!sel && !lit.length && !opt.heat && !tv.on && !!cam.orbit && !cam.orbit.of && cam.orbit.d > 48, w && !tv.on ? [w.p.x, w.p.y, w.p.z] : null, now);
  const sp = sel?.parcel && sim.parcels.get(sel.parcel); dots.visible = !!sp && sp.state === 'belt'; if (dots.visible) trail(sp, now);
  const sv = sel?.veh !== undefined ? sim.fleet[sel.veh] : null; const si = sel?.inc && sim.incidents.find(q => q.n === sel.inc); routes.update(opt.routes ? sim.fleet : sv ? [sv] : si ? si.rerouted.map(i => sim.fleet[i]) : [], sv, now);
  if ((ui += dt) > .2) { ui = 0; panel.update(); drawBoards(); overlay.update(opt.color, opt.level); if ((hb = (hb + 1) % 3) === 0) heat.update(opt.heat); panel.zone(map.draw()); }
  let n = 0; for (const s of sim.faults()) if (n < 8 && s.sel && !s.sel.parcel && !s.away) { const w = where(s.sel), q = pins[n++]; q.material = BADGE[s.sev]; q.visible = true; q.position.set(w.p.x, w.p.y + w.b[1] / 2 + .1, w.p.z); }
  if (sensing.active) for (const v of sim.fleet) if (n < pins.length && sensing.lost(v.i)) { const w = where({ veh: v.i }), q = pins[n++]; q.material = BADGE.check; q.visible = true; q.position.set(w.p.x, w.p.y + w.b[1] / 2 + .3, w.p.z); }
  for (const p of sim.parcels.values()) { if (p.state !== 'belt' || n >= pins.length) continue; const s = sel?.parcel === p.id ? 'sel' : sim.status(p); if (s === 'ok') continue; const q = pins[n++]; q.material = BADGE[s]; q.visible = true; q.position.set(p.x, BELT_Y + box(p)[2] + .12, p.z); } while (n < pins.length) pins[n++].visible = false;
  grade.uniforms.t.value = now % 997; grade.uniforms.dim.value = dim; renderer.info.reset(); if (tv.on) { roof.visible = true; facade.visible = false; tv.draw(c => placeRacks(c, true), tv.fresh); tv.fresh = false; } pass.scene = tv.on ? tv.stage : scene; pass.camera = tv.on ? tv.ortho : camera; composer.render(); perf.tris = renderer.info.render.triangles; perf.calls = renderer.info.render.calls; requestAnimationFrame(frame);
}
const spot = V(0, 0, 0), project = (x, y, z) => { spot.set(x, y, z).project(camera); return spot.z > 1 ? null : [(spot.x + 1) / 2 * canvas.clientWidth, (1 - spot.y) / 2 * canvas.clientHeight]; };
const next = () => sim.trucks.filter(t => t.state === 'docked' && !t.held).sort((a, b) => a.cutoff - b.cutoff)[0];
const AREAS = [
  { name: 'Storage', at: [12, 7.2, -30], off: [-30, -56], rows: () => { const s = sim.stats(); return [['Full', Math.round(s.fill * 100) + '%'], ['Reserved', s.loc.busy]]; }, go: () => view('racks') },
  { name: 'Shelves', at: [-32, 2.4, -40], off: [-34, -58], minor: true, rows: () => [['Shelf robots', pods?.bots.length ?? 0]], go: () => view('shelves') },
  { name: 'Sorting', at: [-8, 1.4, 8], off: [-60, -64], rows: () => { const s = sim.stats(); return [['On belts', s.belt], ['Label checks', s.qa]]; }, go: () => view('sorting') },
  { name: 'Outbound docks', at: [31, 5, 22], off: [54, -70], rows: () => { const t = next(); return [['Loading', sim.trucks.filter(t => t.state === 'docked').length + ' trucks'], ['Next to leave', t ? DOCKS[t.i].city : 'None']]; }, go: () => view('docks') },
  { name: 'Charging', at: [BAYS[0].x, 1.6, BAYS[0].z], off: [40, -60], minor: true, rows: () => [['Vehicles', sim.fleet.filter(v => v.kind !== 'Drone' && v.act === 'charge').length]], go: () => goAt(BAYS[0].x, BAYS[0].z) },
];
const panel = makePanel({ sim, hud, past, sensing, seen, exits: () => exits, highlight, goAt, above, lite, clock, select, goTo, view, setLight, dockText, goodsName: s => goodsOf(s.load), kindOf: s => KINDS[variant(s.load)], resize: () => lens(), mode: () => mode, option, opt, tv });

// Large models for the bulk zone and the desks: name, x, z, turn, shadow width and depth.
async function start() {
  META = await (await fetch('full/loads.json')).json(); const have = new Set(await fetch('models/index.json').then(r => r.ok ? r.json() : []).catch(() => [])), P = {};
  const crewed = loadCrew(tick), packs = Promise.all([...have].filter(n => !(lite && n.startsWith('prop_'))).map(async n => { P[n] = await look.pack(n, lite ? 512 : n.startsWith('prop_') ? 1024 : 2048); }));
  const [, site, props, kit, fork, amr, truck] = await Promise.all([look.materials(), look.glb('full/site.glb'), look.glb('full/props.glb'), look.glb('full/loads.glb'), look.glb('forklift.glb'), look.glb('full/amr.glb'), look.glb('full/truck.glb'), look.lightSet('day')]);
  for (const n of SITE) site.getObjectByName(n).traverse(o => { if (o.isMesh) { o.material = look.make(look.clean(o.material), { static: n }); o.updateMatrixWorld(); o.matrixAutoUpdate = false; } }); scene.add(site); roof = site.getObjectByName('roof');
  loaded(.9, 'Building the warehouse'); await shown(300); props.traverse(o => { if (o.isMesh) look.live(o.material); }); scene.add(props); readKit(kit); await packs; const crew = await crewed; for (const n in P) if (n.startsWith('load_')) { KIT[n + '_hi'] = P[n].hi; KIT[n + '_lo'] = P[n].lo; } sortKinds();
  const ra = site.getObjectByName('racks_a'); for (const d of [-12.8, -25.6]) { const c = ra.clone(); c.position.z += d; c.traverse(o => { o.matrixAutoUpdate = true; }); scene.add(c); steel.push(c); c.updateMatrixWorld(true); } steel.push(ra, site.getObjectByName('racks_b')); reshape(site, [[steel[1], 0], [steel[0], 2], [ra, 4], [steel[3], 6]]);
  const live = p => p.map(q => ({ geo: q.geo, mat: matOf(q, {}) })); if (P.pod0 && P.podbot) pods = makePods(scene, { hi: live(P.pod0.hi), lo: live(P.pod0.lo) }, live(P.podbot.hi), blobMat, () => tv.on ? tv.list[0].cam.position : camera.position);
  for (const [n, x, z, a, w, d] of PROPS) { if (!P[n]) continue; const g = new THREE.Group(); for (const q of live(P[n].hi)) g.add(new THREE.Mesh(q.geo, q.mat)); g.add(blob(w, d)); g.position.set(x, 0, z); g.rotation.y = a; scene.add(g); }
  buildRacks(); buildParcels(); buildFleet(fork, amr, truck); people = makePeople(scene, look, sim, blobMat, lite, camera, crew); hazards = makeHazards(scene, look, sim); bench = makeBench(scene, look, sim, truck, Carrier, lite); exits = makeExits(scene, look, sim, blobMat, lite, camera, crew); outside = makeOutside(scene, look, sim, air, lite, camera); rackLabels(); buildBoards(); buildFacade(); map = makeMap($('#map canvas'), sim, { where, seen, go: (x, z) => { panel.sheet(false); goAt(x, z); }, camera: () => { const o = cam.orbit; return tv.on ? { x: -10, z: 8, yaw: 0 } : o ? { x: o.c.x, z: o.c.z, yaw: cam.yaw } : { x: camera.position.x, z: camera.position.z, yaw: cam.yaw }; } });
  for (const x of [-46, -20, 6, 32, 58]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.3, .03, .6), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 13, 9) })); m.position.set(x, 7.33, 52.6); heads.add(m); } scene.add(heads);
  loaded(.95, 'Turning on the lights'); await shown(300); await look.setMode('day'); renderer.toneMappingExposure = EXPO.day; lamps('day'); size(); view('overview'); cam.mix = null; stepCam(0); panel.init(); hud.addTags(AREAS, project); renderer.compile(scene, camera); tv.draw(c => placeRacks(c, true), true); restock = true; loaded(1, 'Ready'); await shown(); requestAnimationFrame(t => { t0 = last = t; hud.intro(cam.orbit); frame(t); });
  window.twin = { sensing, hud, past, panel, highlight, get pods() { return pods; }, opt, option, tv, KINDS, THREE, scene, camera, cam, sim, perf, view, select, goTo, setLight, renderer, look, snap(p, t) { release(); camera.position.set(...p); [cam.yaw, cam.pitch] = aim(camera.position, V(...t)); }, run(s) { past.goLive(); for (let i = 0; i < s * 30; i++) sim.step(1 / 30); } };
}
start().catch(e => { console.error(e); failed('The 3D scene could not load. Reload the page, or try a browser with WebGL 2 turned on.'); });
