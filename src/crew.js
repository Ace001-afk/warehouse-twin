// The workers. Bodies, clothes and helmets are built by tools/people.py; here they get a colour each, are posed at 17 joints, and all people of one model are drawn together.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const CREW = ['man1', 'woman1', 'man2', 'woman2'];
const CAST = [2, 0, 0, 1, 3, 0, 2, 1, 0, 3], SKIN = [0xb98062, 0x7d5238, 0xd9a583, 0x5c3b28, 0xc6926c, 0x9a6a49], HAIR = [0x17120f, 0x0f0d0c, 0x3a281c, 0x0d0c0c, 0x2a1d15, 0x1b1512], GUEST = [0x56718f, 0x7d5a46, 0x4b6b57, 0xc9dc1c, 0x6e6f78];
const NOBODY = { x: 0, z: 0, h: 0, dist: 0, off: true }, TAU = Math.PI * 2, STRIDE = 1.4, ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export async function loadCrew(done) {
  return Promise.all(CREW.map(async n => {
    const r = await fetch(`models/person_${n}.bin`); if (!r.ok) throw new Error(`models/person_${n}.bin: ${r.status}`); const B = await r.arrayBuffer(), len = new DataView(B).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(new Uint8Array(B, 4, len))); let o = 4 + len;
    M.geo = M.levels.map(([n, t]) => {
      const g = new THREE.BufferGeometry(), p = new THREE.InterleavedBuffer(new Int16Array(B, o, n * 4), 4); o += n * 8; g.setAttribute('position', new THREE.InterleavedBufferAttribute(p, 3, 0)); g.setAttribute('part', new THREE.InterleavedBufferAttribute(p, 1, 3));
      g.setAttribute('rest', new THREE.BufferAttribute(new Int16Array(B, o, n * 4), 4)); o += n * 8; const q = new THREE.InterleavedBuffer(new Int8Array(B, o, n * 4), 4); o += n * 4; g.setAttribute('normal', new THREE.InterleavedBufferAttribute(q, 3, 0, true)); g.setAttribute('open', new THREE.InterleavedBufferAttribute(q, 1, 3, true));
      g.setAttribute('joint', new THREE.BufferAttribute(new Uint8Array(B, o, n * 4), 4)); o += n * 4; g.setAttribute('pull', new THREE.BufferAttribute(new Uint8Array(B, o, n * 4), 4, true)); o += n * 4; g.setIndex(new THREE.BufferAttribute(new Uint16Array(B, o, t * 3), 1)); o += Math.ceil(t * 6 / 4) * 4; return g;
    }); done?.(); return M;
  }));
}

const J = 17, WIDE = J * 3 + 5; // one row of the table per person: three texels a joint, then the colours of skin, vest, helmet, hair and trousers
function paint(look, table, M) {
  const m = look.live(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 })), live = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    live(s); Object.assign(s.uniforms, { table: { value: table }, cut: { value: new THREE.Vector4(M.hip, M.neck, M.sex === 'male' ? 1 : .55, M.beard) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float part, open, who; attribute vec4 rest, joint, pull; uniform sampler2D table; varying vec4 vRest; varying float vOpen; flat varying float vPart; flat varying vec3 vDye, vSkin;
      vec4 cellAt(float x){return texelFetch(table,ivec2(int(x+.5),int(who+.5)),0);}
      mat4 jointAt(float j){return transpose(mat4(cellAt(j*3.),cellAt(j*3.+1.),cellAt(j*3.+2.),vec4(0.,0.,0.,1.)));}`)
      .replace('#include <beginnormal_vertex>', `mat4 bend=pull.x*jointAt(joint.x)+pull.y*jointAt(joint.y)+pull.z*jointAt(joint.z)+pull.w*jointAt(joint.w); vec3 objectNormal=mat3(bend)*normal;
        vRest=rest/16000.; vOpen=open; vPart=part; vSkin=cellAt(${J * 3}.).rgb; vDye=part<.5?vSkin:part>2.5&&part<3.5?cellAt(${J * 3 + 1}.).rgb:part>7.5&&part<8.5?cellAt(${J * 3 + 2}.).rgb:part>8.5?cellAt(${J * 3 + 3}.).rgb:cellAt(${J * 3 + 4}.).rgb;`)
      .replace('#include <begin_vertex>', 'vec3 transformed=(bend*vec4(position/16000.,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vRest; varying float vOpen; flat varying float vPart; flat varying vec3 vDye, vSkin; uniform vec4 cut; float matte;
      float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float soft(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float strip(float d,float w){float e=fwidth(d)*.8+1e-5;return 1.-smoothstep(w-e,w+e,abs(d));}`)
      .replace('#include <color_fragment>', `{ vec3 r=vRest.xyz, c=vDye; int k=int(vPart+.5); matte=.82; float n=soft(r*34.);
        if(k==0){ float x=abs(r.x); c*=.93+.14*soft(r*60.); c=mix(c,c*vec3(1.12,.86,.82),.55*exp(-((x-.045)*(x-.045)+(r.y+.045)*(r.y+.045))/.0007)*step(0.,r.z)); c=mix(c,c*vec3(1.02,.66,.62),clamp(vRest.w*1.3,0.,.85));
          float brow=1.-smoothstep(.0,.0014+.0018*cut.z,abs(r.y-.0165-.004*sin((x-.012)*62.))-.0012*cut.z); brow*=smoothstep(.009,.016,x)*(1.-smoothstep(.046,.054,x))*step(.02,r.z); c=mix(c,vec3(.02,.014,.011),brow*.8);
          float jaw=cut.w*(1.-smoothstep(-.052,-.038,r.y))*smoothstep(-.02,.01,r.z)*smoothstep(-.135,-.118,r.y)*(1.-clamp(vRest.w*2.,0.,1.)); c=mix(c,vec3(.03,.022,.018)*(1.+n),jaw*.62); matte=.52; }
        else if(k==1){ vec3 d=normalize(r); float a=length(d.xy-vec2(0.,-.02)), e=fwidth(a)+.02; c=mix(vec3(.62,.58,.55),vec3(.055,.03,.018),1.-smoothstep(.5-e,.5+e,a)); c=mix(c,vec3(.004),1.-smoothstep(.22-e,.22+e,a)); c*=(1.-smoothstep(.1,.62,d.y)); if(d.z<0.) c=vec3(.03); matte=.12; }
        else if(k==2){ c=vec3(.0125,.0205,.042)*(.8+.45*n); float seam=strip(r.y-cut.y-.002+.35*r.z,.0016); c*=1.-.35*seam; }
        else if(k==3){ float x=abs(r.x), lo=cut.x+.095, up=lo+.17; c*=.88+.2*n; float wide=max(strip(r.y-lo,.036),strip(r.y-up,.036)), core=max(strip(r.y-lo,.025),strip(r.y-up,.025)); float v=step(up,r.y); wide=max(wide,v*strip(x-.108,.034)); core=max(core,v*strip(x-.108,.024));
          c=mix(c,c*.72,wide); float fine=.93+.07*step(.5,fract((r.x+r.y)*220.)); c=mix(c,vec3(.6,.62,.63)*fine,core); matte=mix(.8,.36,core); if(r.z>0.){ float zip=strip(r.x,.0075); c=mix(c,c*.35,zip*(1.-.4*core)); c=mix(c,vec3(.02),strip(r.x,.0018)); }
          float pock=step(0.,r.z)*(1.-core)*max(strip(r.y-lo-.115,.0014)*strip(x-.105,.05),0.); c*=1.-.45*pock; }
        else if(k==4){ c*=.8+.45*n; float side=strip(r.z-.005,.0014)*step(cut.x*.0+.12,abs(r.x)); c*=1.-.35*side; float band=strip(r.y-.31,.021); c=mix(c,vec3(.5,.52,.53),band); matte=mix(.86,.4,band); }
        else if(k==5){ c=mix(vec3(.028,.031,.035),vec3(.07,.075,.08),n*.6); matte=.7; }
        else if(k==6){ c=mix(vec3(.017,.0145,.0125),vec3(.045,.036,.028),n*n); matte=.5; }
        else if(k==7){ c=vec3(.013)*(.7+.6*n); matte=.85; }
        else if(k==8){ matte=.27; }
        else { c*=.55+.9*soft(vec3(r.x*420.,r.y*46.,r.z*160.)); matte=.55; }
        diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=matte;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vOpen*mix(vec3(1.),vec3(1.25,1.02,.95),vPart<.5?(1.-vOpen)*.8:0.); reflectedLight.indirectSpecular*=vOpen*vOpen;');
  }; const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'person'; return m;
}

// models: what loadCrew gave. list: who to draw. most: how many there can be.
export function makePeople(scene, look, sim, blobMat, lite, camera, models, list = () => sim.people, most = sim.people.length) {
  const N = most, guests = most !== sim.people.length, data = new Float32Array(WIDE * N * 4), table = new THREE.DataTexture(data, WIDE, N, THREE.RGBAFormat, THREE.FloatType), col = new THREE.Color(), NEAR = lite ? 7 : 15;
  // Those who fix incidents wear orange or yellow with their own hats, the supervisor a white hat, everyone else yellow.
  const role = i => guests ? 'guest' : sim.people[i].role, vest = i => role(i) === 'guest' ? GUEST[i % 5] : !role(i) ? [0xf26a12, 0xc9dc1c][i] : role(i) === 'lead' ? 0xf26a12 : 0xc9dc1c, hat = i => !role(i) ? [0xf4f4f0, 0xf2b90f][i] : role(i) === 'lead' ? 0xf4f4f0 : role(i) === 'load' || role(i) === 'unload' ? 0xf2b90f : role(i) === 'back' ? 0x2f9e63 : 0x2f6fc4;
  const dye = (i, k, c) => { col.set(c); const o = (i * WIDE + J * 3 + k) * 4; data[o] = col.r; data[o + 1] = col.g; data[o + 2] = col.b; data[o + 3] = 1; }, cast = i => CAST[i % CAST.length];
  for (let i = 0; i < N; i++) { const s = (i * 7 + (i > 5 ? i >> 2 : 0)) % 6; dye(i, 0, SKIN[s]); dye(i, 1, vest(i)); dye(i, 2, hat(i)); dye(i, 3, HAIR[s]); dye(i, 4, guests ? [0x23272f, 0x3a3f49, 0x4a4238][i % 3] : 0x1f2938); }
  const sets = models.map((M, q) => { const n = Array.from({ length: N }, (_, i) => i).filter(i => cast(i) === q).length; if (!n) return null; const mat = paint(look, table, M); return M.geo.map(g => { const G = g.clone(); G.attributes = { ...g.attributes }; const who = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage); G.setAttribute('who', who); const mesh = new THREE.InstancedMesh(G, mat, n); mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; scene.add(mesh); return { mesh, who }; }); });
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(.95, .95).rotateX(-Math.PI / 2), blobMat, N); shade.frustumCulled = false; scene.add(shade);
  const box = (w, h, d, c, y = 0) => { const g = new RoundedBoxGeometry(w, h, d, 1, .004).translate(0, y, 0), a = new Float32Array(g.attributes.position.count * 3); col.set(c); for (let i = 0; i < a.length; i += 3) col.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const pad = new THREE.InstancedMesh(mergeGeometries([box(.19, .012, .26, 0x1b1e22), box(.165, .004, .23, 0x7fb6d8, .006)]), look.live(new THREE.MeshStandardMaterial({ roughness: .35, vertexColors: true })), N); pad.frustumCulled = false; scene.add(pad);

  const P = Array.from({ length: N }, (_, k) => {
    const M = models[cast(k)], B = M.bones.map((b, i) => { const o = new THREE.Object3D(), p = b.parent < 0 ? [0, 0, 0] : M.bones[b.parent].at; o.position.set(b.at[0] - p[0], b.at[1] - p[1], b.at[2] - p[2]); return o; }); M.bones.forEach((b, i) => { if (b.parent >= 0) B[b.parent].add(B[i]); });
    const by = Object.fromEntries(M.bones.map((b, i) => [b.name, i])), at = n => M.bones[by[n]].at, legs = ['r', 'l'].map(s => { const h = at('thigh_' + s), n = at('calf_' + s), a = at('foot_' + s), A = [n[1] - h[1], n[2] - h[2]], C = [a[1] - n[1], a[2] - n[2]]; return { h, a, L1: Math.hypot(...A), L2: Math.hypot(...C), g1: Math.atan2(-A[1], -A[0]), g2: Math.atan2(-C[1], -C[0]), T: B[by['thigh_' + s]], K: B[by['calf_' + s]], F: B[by['foot_' + s]] }; });
    const get = n => B[by[n]], arms = ['r', 'l'].map(s => ({ A: get('arm_' + s), E: get('fore_' + s), H: get('hand_' + s) }));
    return { M, B, legs, arms, hip: get('pelvis'), spine: get('spine'), chest: get('chest'), neck: get('neck'), head: get('head'), hipAt: M.bones[0].at, size: .97 + .06 * ((k * 37 % 11) / 10), root: new THREE.Matrix4(), w: 0, b: 0, l: 0, d: 0 };
  });
  const near = (o, k, to, f) => { o[k] += (to - o[k]) * f; }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), tilt = new THREE.Matrix4();
  // Two-bone leg: puts the ankle at (y, z) from the hip, with the knee to the front.
  function leg(g, y, zz, lean, pitch) { const D = Math.min(Math.hypot(y, zz), g.L1 + g.L2 - .002), a = Math.atan2(-zz, -y), A = Math.acos(Math.max(-1, Math.min(1, (g.L1 ** 2 + D * D - g.L2 ** 2) / (2 * g.L1 * D)))), K = Math.acos(Math.max(-1, Math.min(1, (g.L1 ** 2 + g.L2 ** 2 - D * D) / (2 * g.L1 * g.L2)))); const t = a - A - g.g1, c = a - A + Math.PI - K - g.g2; g.T.rotation.x = t - lean; g.K.rotation.x = c - t; g.F.rotation.x = pitch - c; }
  return { step(dt, now) {
    const L = list(), t = now / 1000, any = L.length > 0; shade.visible = pad.visible = any; for (const s of sets) if (s) for (const { mesh } of s) { mesh.visible = any; mesh.count = 0; } if (!any) return; let pads = 0; const e = camera.position;
    P.forEach((o, k) => {
      const c = L[k] ?? NOBODY, slow = 1 - Math.exp(-dt * 7); near(o, 'w', c.walking ? 1 : 0, 1 - Math.exp(-dt * 9)); near(o, 'b', c.state === 'working' ? 1 : 0, 1 - Math.exp(-dt * 5)); near(o, 'l', c.pose === 'lift' || c.pose === 'desk' ? 1 : 0, slow); near(o, 'd', c.pose === 'note' ? 1 : 0, slow);
      if (c.off) { shade.setMatrixAt(k, m.makeScale(0, 0, 0)); return; }
      // w: walking. b: bent over a repair. l: handling something at belt height. d: writing on a tablet.
      const { w, b, l, d } = o, u = c.dist / STRIDE + k * .37, s = Math.sin(u * TAU) * w, low = b * (.5 + .5 * Math.sin(t * 1.5 + k)), desk = c.pose === 'desk' ? 1 : 0, sway = (1 - w) * Math.sin(t * .55 + k * 1.7), side = sim.aside(c);
      o.root.compose(v.set(c.x + side[0], c.y || 0, c.z + side[1]), q.setFromAxisAngle(UP, c.h), z.setScalar(o.size));
      const lean = b * (.12 + .2 * low) + l * (desk ? .02 : .05), drop = .012 + w * (.026 + .014 * Math.cos(u * TAU * 2 + .6)) + b * (.05 + .2 * low) + l * (desk ? 0 : .02), hx = sway * .012 * (1 - b); o.hip.position.set(o.hipAt[0] + hx, o.hipAt[1] - drop, o.hipAt[2] - .1 * b * low); o.hip.rotation.set(lean, s * .1, 0);
      const bow = .035 * w + b * (.25 + .4 * low) + l * (desk ? .07 : .14 + .07 * Math.sin(t * 5 + k)) + d * .03, breath = Math.sin(t * 1.5 + k) * .008; o.spine.rotation.set(bow * .55, -s * .09, 0); o.chest.rotation.set(bow * .45 + breath, -s * .12, 0);
      const nod = -(bow + lean) * .42 + d * .42 + l * .3, turn = (1 - w) * (1 - b) * (1 - l) * (1 - d) * Math.sin(t * .5 + k * 2) * .55; o.neck.rotation.set(nod * .4, turn * .4 + s * .05, 0); o.head.rotation.set(nod * .6, turn * .6 + s * .05, 0);
      o.legs.forEach((g, i) => { // on the ground a foot stays where it is and the body passes over it; then it swings to the front
        const f = ((u + i * .5) % 1 + 1) % 1, on = .62; let fz, fy, pitch; if (f < on) { const h = f / on; fz = .33 - STRIDE * on * h; const off = ss(.62, 1, h); pitch = off * .62 - .2 * (1 - ss(0, .14, h)); fy = .105 * off; fz += .07 * off; } else { const h = (f - on) / (1 - on), r = h * h * (3 - 2 * h), a = .33 - STRIDE * on + .07; fz = a + (.33 - a) * r; fy = .105 * (1 - h) ** 2 + .075 * Math.sin(Math.PI * h); pitch = .62 * (1 - ss(0, .55, h)) - .2 * ss(.5, 1, h); }
        const stand = (i ? .035 : -.03) * (1 - w) * (1 + 4 * b); fz = fz * w + stand; fy *= w; pitch *= w; const hy = o.hip.position.y + (g.h[1] - o.hipAt[1]), hz = o.hip.position.z + (g.h[2] - o.hipAt[2]); leg(g, g.a[1] + fy - hy, g.a[2] + fz - hz, lean, pitch); g.T.rotation.z = -hx * 1.1;
        const E = i ? 1 : -1, { A, E: el, H } = o.arms[i], own = 1 - Math.max(l, d), swing = Math.sin((u + i * .5) * TAU + 1.2) * w; // arms swing against the legs
        A.rotation.x = own * (-swing * .42 - .03 - b * (.7 + .5 * Math.sin(t * 3.1 + E))) - l * (desk ? .6 + .05 * Math.sin(t * 6 + E * 2) : .85 + .22 * Math.sin(t * 5 + k)) - d * (i ? .42 : .5); A.rotation.z = E * (.02 + .05 * b + .05 * l - .1 * d); A.rotation.y = -E * (.12 * l + .35 * d);
        el.rotation.x = own * (-.08 - w * (.22 - .2 * swing) - b * (.5 + .3 * Math.sin(t * 4.3 + E))) - l * (desk ? .8 + .08 * Math.sin(t * 7 + E * 2) : .35) - d * (1.15 + (i ? 0 : .08 * Math.sin(t * 4))); el.rotation.z = -E * .1 * d; H.rotation.x = -l * .12 - d * .1; H.rotation.y = -E * .5 * l; });
      o.hip.updateMatrixWorld(true); const R = k * WIDE * 4; for (let j = 0; j < J; j++) { const a = o.B[j].matrixWorld.elements, [x, y, zz] = o.M.bones[j].at, n = R + j * 12; for (let r = 0; r < 3; r++) { data[n + r * 4] = a[r]; data[n + r * 4 + 1] = a[4 + r]; data[n + r * 4 + 2] = a[8 + r]; data[n + r * 4 + 3] = a[12 + r] - a[r] * x - a[4 + r] * y - a[8 + r] * zz; } }
      const { mesh, who } = sets[cast(k)][Math.hypot(c.x - e.x, (c.y || 0) + 1 - e.y, c.z - e.z) < NEAR ? 0 : 1]; who.array[mesh.count] = k; mesh.setMatrixAt(mesh.count++, o.root);
      shade.setMatrixAt(k, m.makeTranslation(0, .006, 0).premultiply(o.root)); if (d > .02 && (c.role === 'lead' || c.role === 'stock')) { m.copy(o.arms[1].H.matrixWorld).premultiply(o.root); tilt.makeRotationX(1.95).setPosition(-.06, -.12, .055); pad.setMatrixAt(pads++, m.multiply(tilt).scale(z.setScalar(Math.max(.001, ss(.02, .5, d))))); }
    });
    pad.count = pads; shade.instanceMatrix.needsUpdate = pad.instanceMatrix.needsUpdate = table.needsUpdate = true; for (const s of sets) if (s) for (const { mesh, who } of s) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = who.needsUpdate = true; }
  } };
}
