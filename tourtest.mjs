// The guided tour: the recordings match the stops, and the controls work and clean up. Needs `node serve.mjs` running for the second half.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { STOPS, file } from './src/tour.js';
let bad = 0; const ok = (c, t) => { console.log(c ? 'ok  ' : 'FAIL', t); if (!c) bad++; };
for (const [i, s] of STOPS.entries()) { const d = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', 'web/' + file(i)]); if (Math.abs(d - s[1]) > .15) ok(false, `${file(i)} lasts ${d}, the list says ${s[1]}`); }
ok(STOPS.length === 16 && fs.existsSync('web/tour/music.mp3'), '16 recordings with the right lengths, and music');
const { chromium } = createRequire('/')('playwright'), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(size, block) {
  const c = await b.newContext({ viewport: size, reducedMotion: 'reduce' }), p = await c.newPage(); p.setDefaultTimeout(60000); p.err = []; p.on('pageerror', e => p.err.push(e.message)); if (block) await p.route('**/*.mp3', r => r.abort());
  await p.goto('http://localhost:5180/?lite'); await p.waitForFunction(() => window.twin && !document.querySelector('#load')); await p.evaluate(() => { const f = requestAnimationFrame; window.requestAnimationFrame = g => setTimeout(() => f(g), 50); twin.renderer.render = () => {}; }); await p.waitForSelector('#tour .solid'); return p;
}
const T = (p, f) => p.evaluate(f), kids = [
  async () => { const p = await open({ width: 1280, height: 720 });
    await p.click('#tour .solid'); await p.waitForFunction(() => twin.tour.voice.currentTime > .5); ok(await T(p, () => !twin.tour.music.paused && !twin.tour.mute), 'voice and music play');
    await p.click('[aria-label="Pause the tour"]'); const c = await T(p, () => twin.tour.clock); await p.waitForTimeout(700); ok(await T(p, () => twin.tour.voice.paused && twin.tour.music.paused) && c === await T(p, () => twin.tour.clock), 'pause holds everything');
    await p.click('[aria-label="Carry on"]'); await p.click('[aria-label="Next stop"]'); await p.click('[aria-label="Next stop"]'); await p.click('[aria-label="Previous stop"]'); ok(await T(p, () => twin.tour.at) === 1, 'next and back');
    await p.click('[aria-label="Music off"]'); await p.click('[aria-label="Voice off"]'); ok(await T(p, () => twin.tour.music.paused && twin.tour.voice.muted), 'voice and music switch off');
    await p.click('[aria-label^="Stop 10"]'); await p.waitForFunction(() => twin.sim.road.rain === 2); await p.keyboard.press('Escape'); ok(await T(p, () => !twin.tour.on && twin.sim.road.rain === 0 && twin.sim.road.jam === 0 && twin.past.isLive), 'Escape ends the tour and the storm');
    await T(p, () => { twin.past.goLive(); twin.panel.ask('start the tour'); }); await p.waitForFunction(() => twin.tour.on); ok(true, 'the ask box starts the tour');
    await T(p, () => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); ok(await T(p, () => twin.tour.paused), 'a hidden tab pauses it'); await p.click('.tend'); await p.reload(); await p.waitForFunction(() => window.twin && !document.querySelector('#load')); await p.waitForTimeout(500); ok(await T(p, () => document.querySelector('#tour').hidden), 'it only offers itself once'); ok(!p.err.length, 'no errors ' + p.err); },
  async () => { const p = await open({ width: 390, height: 844 }, true); await p.click('#tour .solid'); await p.waitForFunction(() => twin.tour.mute); await p.waitForFunction(() => twin.tour.at === 1, null, { timeout: 45000 }); ok(true, 'without sound the captions carry on');
    for (let i = 0; i < 16; i++) { await T(p, new Function(`twin.tour.go(${i})`)); await p.waitForTimeout(120); const q = await T(p, () => { const r = document.querySelector('#tour').getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, r.bottom <= innerHeight, document.querySelector('#stage').scrollTop === 0, scrollY === 0].every(Boolean); }); if (!q) ok(false, `stop ${i + 1} does not fit a phone`); }
    ok(!p.err.length, 'all stops fit a phone, no errors ' + p.err); },
]; await Promise.all(kids.map(f => f().catch(e => ok(false, e.message)))); await b.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
