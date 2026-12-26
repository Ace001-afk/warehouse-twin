// Records and joins the explainer film in one go. Finished shots are kept, so it can be stopped and started again.
import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { CLIPS, NAMES } from './explain-shots.mjs';
const root = path.join(import.meta.dirname, '../..'), dir = path.join(root, 'film-frames'), out = path.join(root, 'warehouse-linkedin-4k.mp4'); process.chdir(root); fs.mkdirSync(dir, { recursive: true });
const go = (f, ...a) => new Promise(ok => spawn(process.execPath, [f, ...a], { stdio: 'inherit' }).on('close', ok)), up = () => fetch('http://localhost:5180/').then(r => r.ok, () => false);
if (NAMES.some(n => !fs.existsSync(`tools/film/voice/${n}.mp3`))) { console.log('The new voice lines are not here yet. Tell Claude.'); process.exit(1); }
const free = (d => d.bavail * d.bsize / 1e9)(fs.statfsSync(root)); if (free < 45) console.log(`Only ${free.toFixed(0)} GB is free on this drive. About 40 GB is needed.`);
// A shot whose plan has changed since it was recorded is recorded again.
const plan = path.join(dir, 'plan.json'), tool = fs.readFileSync('tools/film/explain.mjs', 'utf8'), sign = Object.fromEntries(CLIPS.map(({ from, end, ...c }) => [c.id, createHash('md5').update(JSON.stringify(c) + tool).digest('hex')])), old = fs.existsSync(plan) ? JSON.parse(fs.readFileSync(plan)) : {};
// The first film had no sensor chapter. Its other shots are the same, so they are kept. Only the welcome and the Tools list have changed since.
if (old['16c'] && !old.s1a) for (const c of CLIPS) if (old[c.id] && c.id[0] + c.id[1] !== '01' && c.id !== '04c') old[c.id] = sign[c.id];
if (CLIPS.some(c => old[c.id] !== sign[c.id])) for (const c of CLIPS) fs.rmSync(`${dir}/${c.id}.mp4`, { force: true }); // every shot has moved in time, so they are cut to length again
CLIPS.forEach(c => { if (old[c.id] === sign[c.id]) return; fs.rmSync(`${dir}/${c.id}.done`, { force: true }); fs.rmSync(`${dir}/${c.id}`, { recursive: true, force: true }); }); fs.writeFileSync(plan, JSON.stringify(sign));
let server; if (!await up()) { server = spawn(process.execPath, ['serve.mjs'], { stdio: 'ignore' }); for (let i = 0; i < 40 && !await up(); i++) await new Promise(r => setTimeout(r, 250)); }
const left = () => CLIPS.filter(c => !fs.existsSync(`${dir}/${c.id}.done`)).map(c => c.id);
for (let i = 0; i < 3 && left().length; i++) { // three shots at a time first, then one at a time for any that did not work
  const L = left(), n = i ? 1 : Math.min(3, L.length); console.log(`Recording ${L.length} of ${CLIPS.length} shots. Keep the computer awake.`);
  await Promise.all(Array.from({ length: n }, (_, k) => go('tools/film/explain.mjs', dir, L.filter((_, j) => j % n === k).join(','), '3')));
}
if (left().length) console.log('These shots did not work:', left().join(', '), '\nSend a picture of this window to Claude.');
else { console.log('All shots are recorded. Joining them with the voice and music.'); if (await go('tools/film/explain-join.mjs', dir, out)) console.log('Joining did not work. Send a picture of this window to Claude.'); else console.log('\nThe film is ready:', out); }
server?.kill();
