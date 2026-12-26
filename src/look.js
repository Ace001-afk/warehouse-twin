// Loading, materials and lighting. Static surfaces use baked light; moving things sample a baked light map of the floor area.
import './sim.js';
import { EXITS } from './drill.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { wasAt, gapInPaint } from './reshape.js';

const TMP = new THREE.Color();
export const SITE = ['racks_a', 'racks_b', 'floor', 'shell', 'roof', 'line', 'yard'];
export const HOLE = 'if(vWP.x>59.2&&abs(vWP.z+17.)<1.5&&vWP.y<3.2&&vWP.y>-.02) discard;\n' + EXITS.map(e => `if(abs(vWP.${e.nx ? 'z' : 'x'}-(${e[e.nx ? 'z' : 'x'].toFixed(2)}))<.55&&(vWP.${e.nx ? 'x' : 'z'}-(${e[e.nx ? 'x' : 'z'].toFixed(2)}))*${(e.nx || e.nz).toFixed(1)}>-.6&&vWP.y<2.12&&vWP.y>-.02) discard;\n`).join(''); // the returns door in the east wall, and the emergency exits
export const RANGE = { day: { racks_a: 4, racks_b: 4, line: 6, slots: 4, floor: 8, shell: 8, roof: 6, yard: 8, probe: 6 }, night: 3 };
const FLOOR_UV = '.010401,.011469'; // how much of the floor's light map one metre takes
const DIM = .62; // night shift runs on reduced lighting
const range = (mode, n) => mode === 'night' ? RANGE.night * DIM : RANGE.day[n];

export function makeLook(renderer, lite, tick) {
  const bitmaps = new THREE.ImageBitmapLoader(); bitmaps.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  async function tex(url, { srgb = false, channel = 0, repeat = true, max = lite ? 1024 : 8192, mips = true } = {}) {
    let b = await bitmaps.loadAsync(url); if (b.width > max) b = await createImageBitmap(b, { resizeWidth: max, resizeHeight: max * b.height / b.width | 0, resizeQuality: 'high' });
    const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.channel = channel; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } else t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true; tick(); return t;
  }
  const gltf = new GLTFLoader(); gltf.setDRACOLoader(new DRACOLoader().setDecoderPath('draco/'));
  const glb = async u => { const g = await gltf.loadAsync(u); tick(); return g.scene; };
  const pmrem = new THREE.PMREMGenerator(renderer);
  async function pano(url) { // the panorama centre faces -z; three expects +x, so roll it a quarter turn
    const t = await new RGBELoader().loadAsync(url), { data, width: w, height: h } = t.image, out = new data.constructor(data.length), q = w;
    for (let y = 0; y < h; y++) { const r = y * w * 4; out.set(data.subarray(r + q, r + w * 4), r); out.set(data.subarray(r, r + q), r + w * 4 - q); }
    t.image.data = out; t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true; const e = pmrem.fromEquirectangular(t).texture; t.dispose(); tick(); return e;
  }

  const U = { envAisle: { value: null }, envYard: { value: null }, probe: { value: null }, slotsLM: { value: null }, probeK: { value: 6 }, slotsK: { value: 4 }, sky: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, wet: { value: 0 }, grey: { value: new THREE.Color() }, flat_: { value: 0 } }; let light = 'day', soaked = 0;
  const baked = [], moving = [], WAS = wasAt(); let now = null; // WAS: only in a changed layout
  const HEAD = `#include <common>
    varying vec3 vWP; uniform sampler2D envAisle, envYard;
    vec3 boxFix(vec3 r,vec3 lo,vec3 hi,vec3 c){vec3 q=max((hi-vWP)/r,(lo-vWP)/r);float t=max(min(min(q.x,q.y),q.z),0.);return vWP+r*t-c;}
    vec3 aisleFix(vec3 r){float a=-46.6+6.4*clamp(floor((vWP.z+49.8)/6.4),0.,6.);return boxFix(r,vec3(-24.5,0.,a-2.),vec3(41.3,10.,a+2.),vec3(0.,1.9,a));}${WAS ?? ''}`;
  const ENV = 'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', IBL = 'iblIrradiance += getIBLIrradiance( geometryNormal );';
  const envChunk = code => THREE.ShaderChunk.envmap_physical_pars_fragment.replace(ENV, code), maps = THREE.ShaderChunk.lights_fragment_maps.replace(IBL, '');
  const WP = '#include <project_vertex>\nvec4 wp_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp_=instanceMatrix*wp_;\n#endif\nvWP=(modelMatrix*wp_).xyz;';

  function bake(m, name, kind) { // static surface with its own light map
    m.lightMapIntensity = 1; m.envMap = null; baked.push({ m, name });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { envAisle: U.envAisle, envYard: U.envYard, wet: U.wet, grey: U.grey, flat_: U.flat_ }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', WP);
      let f = s.fragmentShader.replace('#include <common>', HEAD + `
        float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
        float fbm(vec2 p){return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.3+3.)*.15+vn(p*9.1)*.08;}
        float wheel(float d){return exp(-pow((abs(d)-.46)/.12,2.));}`)
        .replace('#include <envmap_physical_pars_fragment>', envChunk(name === 'yard' ? 'vec4 envMapColor = textureCubeUV( envYard, reflectVec, roughness )*.58;' : `
          vec3 rH=boxFix(reflectVec,vec3(-36.,0.,-3.6),vec3(60.,10.,22.),vec3(3.,2.4,4.6)); vec4 envMapColor=mix(textureCubeUV(envMap,rH,roughness),textureCubeUV(envAisle,aisleFix(reflectVec),roughness),smoothstep(-3.4,-5.6,vWP.z)*smoothstep(-26.5,-24.,vWP.x)*smoothstep(43.5,41.,vWP.x));`))
        .replace('#include <lights_fragment_maps>', maps + '\nradiance *= smoothstep(0., .55, dot(lightMapIrradiance, vec3(.333)) / 3.1416);'); if (name === 'yard') f = f.replace('#include <common>', '#include <common>\nuniform float wet, flat_; uniform vec3 grey;').replace('radiance *= smoothstep(0., .55, dot(lightMapIrradiance', 'float shade=dot(lightMapIrradiance,vec3(.333)); irradiance-=lightMapIrradiance; lightMapIrradiance=mix(lightMapIrradiance,grey*(.35+.65*smoothstep(0.,1.6,shade)),flat_); irradiance+=lightMapIrradiance; radiance *= smoothstep(0., .55, dot(lightMapIrradiance');
      if (WAS && kind === 'concrete') f = f.replace('texture2D( lightMap, vLightMapUv )', 'texture2D( lightMap, vLightMapUv + (wasAt(vWP.xz)-vWP.xz)*vec2(' + FLOOR_UV + ') )'); if (WAS && name === 'floor' && kind !== 'concrete') f = f.replace('#include <map_fragment>', gapInPaint() + '\n#include <map_fragment>');
      if (name === 'shell') f = f.replace('#include <map_fragment>', HOLE + '#include <map_fragment>');
      if (kind === 'concrete' || kind === 'asphalt') f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float g1=fbm(vWP.xz*.45), g2=fbm(vWP.xz*vec2(.7,3.1)+11.), g3=fbm(vWP.xz*1.7+40.), lane=0.;` + (kind === 'concrete' ? `
        float inA=smoothstep(-26.,-23.,vWP.x)*smoothstep(44.5,41.5,vWP.x)*step(-49.8,vWP.z)*step(vWP.z,-5.), q=fbm(vWP.xz*.8+3.)*.22-.1;
        lane+=wheel(mod(${WAS ? 'wasAt(vWP.xz).y' : 'vWP.z'}+49.8,6.4)-3.2+q)*inA+wheel(vWP.z+1.5+q)*smoothstep(-34.,-30.,vWP.x)*smoothstep(46.,42.5,vWP.x)+(wheel(vWP.x+27.4+q)+wheel(vWP.x-43.1+q))*smoothstep(0.,-3.,vWP.z)*smoothstep(-50.4,-47.4,vWP.z);
        float stain=smoothstep(.62,.74,fbm(vWP.xz*.33+90.)); diffuseColor.rgb*=mix(.74,1.12,g1)*mix(1.,.72,min(lane,1.)*(.3+g2))*mix(1.,.80,stain*g3); roughnessFactor=clamp(roughnessFactor*mix(.55,1.35,g2)-lane*.05-stain*.05,.12,1.);`
        : `float dx=mod(vWP.x+3.,6.)-3.; lane=(exp(-pow((abs(dx)-1.0)/.22,2.))*smoothstep(52.,44.,vWP.z)*step(-3.,vWP.x)*step(vWP.x,57.)+exp(-pow((abs(vWP.z-60.)-1.0)/.3,2.)))*.8; diffuseColor.rgb*=mix(.62,1.06,g1)*mix(1.,.66,min(lane,1.)*(.4+g2)); roughnessFactor=clamp(roughnessFactor*mix(.8,1.15,g3),.3,1.); float pool=smoothstep(.50,.60,fbm(vWP.xz*.21+5.)+wet*.10)*wet; diffuseColor.rgb*=mix(1.,.52,wet)*mix(1.,.6,pool); roughnessFactor=mix(mix(roughnessFactor,.34,wet),.06,pool);`));
      s.fragmentShader = f;
    }; m.customProgramCacheKey = () => 'baked' + (name === 'yard') + (name === 'shell') + (WAS ? name === 'floor' : '') + (kind === 'concrete' || kind === 'asphalt' ? kind : ''); return m;
  }

  function live(m, { slots = false, truck = false } = {}) { // anything that moves, or is instanced
    if (m.userData.live) return m; m.userData.live = true; moving.push(m); if (now) m.envMap = now.hall;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP, vLP, vLN;${slots ? 'attribute float slot; varying float vSlot;' : ''}`).replace('#include <project_vertex>', WP + `\nvLP=transformed; vLN=normal;${slots ? 'vSlot=slot;' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD + `
        varying vec3 vLP, vLN; uniform sampler2D probe, slotsLM; uniform float probeK, slotsK; uniform vec3 sky, sun; ${slots ? 'varying float vSlot;' : ''}
        vec3 liveLight(vec3 n){
          ${slots ? `if(vSlot>=0.){ float id=floor(vSlot+.5); vec2 cell=vec2(mod(id,64.),floor((id+.1)/64.)), q; float a, b; vec3 l=vec3(vLP.x,-vLP.z,vLP.y), m=vec3(vLN.x,-vLN.z,vLN.y); float w=.5;
            if(m.z>.6){a=(l.y+.58)/1.16;b=(l.x+.48)/.96;q=vec2(0.,.5);} else if(abs(m.x)>=abs(m.y)){a=(l.y+.58)/1.16;b=l.z/1.4;q=vec2(m.x<0.?0.:.5,0.);} else {a=(l.x+.48)/.96;b=l.z/1.4;w=.25;q=vec2(m.y<0.?.5:.75,.5);}
            vec2 uv=(cell+q+vec2(w*(.04+.92*clamp(a,0.,1.)),.5*(.03+.94*clamp(b,0.,1.))))/vec2(64.,48.); vec2 fr=(cell+vec2(.25,.32))/vec2(64.,48.); return max(texture2D(slotsLM,vec2(uv.x,1.-uv.y)).rgb,texture2D(slotsLM,vec2(fr.x,1.-fr.y)).rgb*.30)*slotsK+.03; }` : ''}
          vec3 p=vWP+n*.42;${WAS ? 'if(p.y<7.) p.xz=wasAt(p.xz);' : ''} vec3 inside=texture2D(probe,clamp(vec2((p.x+36.)/96.,(p.z+56.2)/78.2),.003,.997)).rgb*probeK*(.62+.38*n.y+.12*abs(n.x));
          vec3 outside=sky*(.62+.38*n.y)+sun*max(dot(n,vec3(.196,.785,.588)),0.);
          ${truck ? 'if(abs(vLP.x)<1.2&&vLP.y>1.09&&vLP.y<3.67&&vLP.z>-8.56&&vLP.z<.01) return (sky*.16+vec3(.35))*exp(vLP.z*.16);' : ''}
          float o=max(smoothstep(21.9,22.3,vWP.z),smoothstep(48.,48.3,abs(vWP.x-12.))); ${slots === 'parcel' ? 'if(vWP.z>21.9&&vWP.z<31.5) return mix(inside,(sky*.16+vec3(.35))*exp((22.7-vWP.z)*.16),o);' : ''}
          return mix(inside,outside,o); }`)
        .replace('#include <envmap_physical_pars_fragment>', envChunk(`vec4 envMapColor=mix(textureCubeUV(envMap,reflectVec,roughness),textureCubeUV(envAisle,reflectVec,roughness),smoothstep(-3.4,-5.6,vWP.z)*step(abs(vWP.x-8.4),33.)); if(vWP.z>22.) envMapColor=textureCubeUV(envYard,reflectVec,roughness)*.58;`))
        .replace('#include <lights_fragment_maps>', maps + '\nvec3 LL=liveLight(inverseTransformDirection(geometryNormal,viewMatrix)); irradiance+=LL*3.1416; radiance*=smoothstep(0.,.55,dot(LL,vec3(.333)));');
    }; m.customProgramCacheKey = () => 'live' + slots + truck; return m;
  }

  let defs;
  async function materials() {
    const T = {};
    await Promise.all([...['concrete', 'wall', 'plywood', 'cardboard', 'asphalt'].flatMap(n => ['diff', 'nor', 'rough'].map(async k => { T[n + k] = await tex(`tex/${n}_${k}.webp`, { srgb: k === 'diff' }); })),
      ...['nor', 'rough'].map(async k => { T['paint' + k] = await tex(`tex/paint_${k}.webp`); }), tex('tex/atlas.webp', { srgb: true, max: 2048 }).then(t => T.atlas = t), tex('tex/holes.webp', { srgb: true }).then(t => T.holes = t)]);
    const pbr = (n, v, nor = 1, r = 1) => ({ map: T[n + 'diff'], normalMap: T[n + 'nor'], roughnessMap: T[n + 'rough'], color: new THREE.Color(v, v, v), normalScale: new THREE.Vector2(nor, -nor), roughness: r, metalness: 0 });
    const paint = (r, g, b, k = 1.1) => ({ color: new THREE.Color(r, g, b), normalMap: T.paintnor, roughnessMap: T.paintrough, normalScale: new THREE.Vector2(.25, -.25), roughness: k, metalness: 0 });
    const flat = (r, g, b, k, m = 0) => ({ color: new THREE.Color(r, g, b), roughness: k, metalness: m });
    defs = {
      concrete: pbr('concrete', 1.35, 1, .62), asphalt: pbr('asphalt', .62), wall: pbr('wall', 2.6, 1, 1.2), plywood: pbr('plywood', 1.5), pallet: pbr('plywood', 1.3, 1, 1.15), cardboard: pbr('cardboard', .92, .6),
      rack_blue: paint(.018, .062, .19), rack_orange: paint(.62, .115, .018), yellow: paint(.78, .42, .02, 1.2), holes: { map: T.holes, ...flat(.018, .062, .19, .45) },
      white: flat(.72, .73, .73, .5), steel: flat(.55, .56, .57, .38, .55), dark: flat(.025, .026, .028, .6), red: flat(.42, .018, .012, .4), tote: flat(.02, .09, .32, .42), tape: flat(.36, .25, .14, .16), belt: flat(.03, .031, .033, .62), foam: flat(.02, .02, .021, .9), glass: flat(.05, .07, .08, .08),
      atlas: { map: T.atlas, ...flat(1, 1, 1, .45) }, line: flat(.7, .43, .03, .5), joint: flat(.03, .03, .03, .9), print: { ink: T.atlas }, lamp: { glow: [14, 13.6, 12.9] }, glow: { glow: [.3, 1.4, 2.8] },
    };
  }
  const cache = new Map(), clean = m => m.name.replace(/\.\d+$/, '');
  function make(n, opt) { // opt: { static: name } or { live: options }
    const key = n + JSON.stringify(opt); if (cache.has(key)) return cache.get(key); const d = defs[n]; if (!d) throw new Error('no material ' + n); let m;
    if (d.glow) m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...d.glow) });
    else if (d.ink) m = new THREE.MeshBasicMaterial({ map: d.ink, transparent: true, depthWrite: false, opacity: .88, polygonOffset: true, polygonOffsetFactor: -2, color: new THREE.Color(.3, .3, .3) });
    else {
      m = new THREE.MeshStandardMaterial({ ...d, vertexColors: true });
      if (['tape', 'atlas', 'line', 'joint', 'holes'].includes(n)) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = n === 'atlas' ? -2 : -1; }
      if (opt.static) bake(m, opt.static, n); else live(m, opt.live);
    }
    m.name = n; cache.set(key, m); return m;
  }

  // Detailed models built by tools/models.py and tools/models_equipment.py.
  async function pack(name, max) {
    const root = await glb(`models/${name}.glb`), out = {}, seen = new Map(), fit = async (t, m) => { if (!t || t.image.width <= m) return; t.image = await createImageBitmap(t.image, { resizeWidth: m, resizeHeight: m, resizeQuality: 'high' }); t.anisotropy = 8; t.needsUpdate = true; };
    const jobs = []; root.updateMatrixWorld(true); root.traverse(o => { if (!o.isMesh) return; const m = o.material; if (m.transparent) { m.transparent = false; m.depthWrite = true; m.alphaTest = .45; } for (const [t, k] of [[m.map, max], [m.normalMap, max / 2], [m.roughnessMap, max / 2]]) if (t && !seen.has(t)) { seen.set(t, 1); jobs.push(fit(t, k)); } const k = /_lo$|_lo_/.test(o.name) || /_lo$/.test(o.parent?.name) ? 'lo' : 'hi'; (out[k] ??= []).push({ geo: o.geometry.applyMatrix4(o.matrixWorld), mat: m }); }); await Promise.all(jobs); return out;
  }
  const sets = {};
  async function lightSet(mode) {
    return sets[mode] ??= (async () => {
      const S = { lm: {} }, E = {};
      await Promise.all([...[...SITE, 'slots', 'probe'].map(async n => { S.lm[n] = await tex(`lm/${n}_${mode}.webp`, { srgb: true, channel: 1, repeat: false, max: lite ? 2048 : 8192, mips: !['slots', 'probe'].includes(n) }); }), ...['aisle', 'hall', 'yard'].map(async n => { E[n] = await pano(`full/env_${n}_${mode}.hdr`); })]);
      return Object.assign(S, E);
    })();
  }
  async function setMode(mode) {
    const S = now = await lightSet(mode);
    for (const { m, name } of baked) { m.lightMap = S.lm[name]; m.lightMapIntensity = range(mode, name) * Math.PI * (name === 'yard' ? mode === 'day' ? .58 : 2.6 : 1); m.envMap = name === 'yard' ? S.yard : S.hall; m.needsUpdate = true; }
    for (const m of moving) { m.envMap = S.hall; m.needsUpdate = true; }
    U.envAisle.value = S.aisle; U.envYard.value = S.yard; U.probe.value = S.lm.probe; U.slotsLM.value = S.lm.slots; U.probeK.value = range(mode, 'probe'); U.slotsK.value = range(mode, 'slots');
    light = mode; setWet(soaked);
  }
  // Rain: the sun goes, the sky turns grey and the yard gets wet. w: 0 to 1.
  function setWet(w) {
    soaked = U.wet.value = w; const dry = 1 - w, day = light === 'day'; U.flat_.value = w * (day ? .86 : .2); if (day) { U.sky.value.setRGB(.612, .792, .99).lerp(TMP.setRGB(.50, .55, .60), w); U.sun.value.setRGB(1.72, 1.6, 1.41).multiplyScalar(dry ** 1.5 * .97 + .03); U.grey.value.setRGB(1.25, 1.36, 1.46); } else { U.sky.value.setRGB(.17, .16, .15).multiplyScalar(1 - .25 * w); U.sun.value.setRGB(.06, .055, .05); U.grey.value.setRGB(.34, .32, .29); }
  }
  return { pack, tex, glb, materials, make, live, clean, setMode, lightSet, setWet };
}
