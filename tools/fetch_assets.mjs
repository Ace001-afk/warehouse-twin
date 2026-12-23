// Downloads original 4K maps/models from Poly Haven (md5 verified) and ambientCG into assets_src/.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const UA = { 'User-Agent': 'Codex-Blender-TextureWorkflow/1.0' };
const TEX = ['concrete_floor_worn_001', 'box_profile_metal_sheet', 'plywood', 'wood_planks', 'blue_metal_plate', 'asphalt_04'];
const MODELS = ['cardboard_box_01', 'korean_fire_extinguisher_01', 'security_camera_01', 'WetFloorSign_01', 'industrial_pastic_container', 'hand_truck'];
const ACG = ['Cardboard004', 'PaintedMetal004'];
let bytes = 0;
async function get(url, out, md5) {
  if (fs.existsSync(out) && (!md5 || crypto.createHash('md5').update(fs.readFileSync(out)).digest('hex') === md5)) return 'cached';
  const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(r.status + ' ' + url);
  const b = Buffer.from(await r.arrayBuffer());
  if (md5 && crypto.createHash('md5').update(b).digest('hex') !== md5) throw new Error('md5 mismatch ' + url);
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, b); bytes += b.length; return md5 ? 'md5 ok' : 'ok';
}
for (const id of TEX) {
  const f = await (await fetch('https://api.polyhaven.com/files/' + id, { headers: UA })).json();
  const maps = { diff: f.Diffuse, nor: f.nor_gl, rough: f.Rough, ao: f.AO, metal: f.Metal };
  for (const k in maps) { const e = maps[k]?.['4k']?.jpg; if (!e) { console.log(id, k, 'not published'); continue; } console.log(id, k, await get(e.url, `assets_src/textures/${id}/${k}.jpg`, e.md5)); }
}
for (const id of MODELS) {
  const f = await (await fetch('https://api.polyhaven.com/files/' + id, { headers: UA })).json();
  if (fs.existsSync(`assets_src/models/${id}/m.gltf`)) continue; const g = f.gltf['4k'].gltf, dir = `assets_src/models/${id}/`;
  await get(g.url, dir + id + '.gltf', g.md5);
  for (const k in g.include) { const out = path.normalize(dir + k); if (!out.startsWith(path.normalize(dir))) throw new Error('bad path ' + k); await get(g.include[k].url, out, g.include[k].md5); }
  console.log(id, 'model md5 ok');
}
for (const id of ACG) console.log(id, await get(`https://ambientcg.com/get?file=${id}_4K-JPG.zip`, `assets_src/zips/${id}.zip`));
console.log('downloaded MB', (bytes / 1e6).toFixed(0));
