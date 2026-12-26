// Joins the recorded clips, the voice and the music into one film, and writes the words as subtitles.
// node tools/film/explain-join.mjs <frames folder> <out.mp4>   Needs ffmpeg, or: npm i --no-save ffmpeg-static
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { CLIPS, DUR, FADE, FPS, NAMES, START, VOICE, WORDS } from './explain-shots.mjs';
const [src, out] = process.argv.slice(2), here = import.meta.dirname; let tool = 'ffmpeg'; try { tool = createRequire(import.meta.url)('ffmpeg-static') || tool; } catch { /* use the installed one */ }
const run = a => execFileSync(tool, ['-y', '-v', 'error', ...a.map(String)], { stdio: ['ignore', 'inherit', 'inherit'] }), n = s => Math.round(s * FPS), t0 = CLIPS[0].from;
const code = ['-c:v', 'libx264', '-preset', 'medium', '-crf', 17, '-pix_fmt', 'yuv420p', '-r', FPS, '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'], tv = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p';
CLIPS.forEach((c, i) => { // every clip starts by dissolving out of the end of the one before
  const to = `${src}/${c.id}.mp4`, len = n(c.end - t0) - n(c.from - t0), me = ['-framerate', FPS, '-i', `${src}/${c.id}/%04d.jpg`]; if (fs.existsSync(to)) return; const prev = CLIPS[i - 1], was = prev && n(prev.end - t0) - n(prev.from - t0);
  run(prev ? ['-framerate', FPS, '-start_number', was, '-t', FADE, '-i', `${src}/${prev.id}/%04d.jpg`, ...me, '-filter_complex', `[0][1]xfade=duration=${(n(FADE) - 1) / FPS}:offset=0,${tv}[v]`, '-map', '[v]', '-frames:v', len, ...code, to] : [...me, '-vf', tv, '-frames:v', len, ...code, to]); console.log(c.id, len);
});
fs.writeFileSync(`${src}/list.txt`, CLIPS.map(c => `file '${c.id}.mp4'`).join('\n')); const v = NAMES.map(n => ['-i', path.join(here, 'voice', n + '.mp3')]).flat();
run([...v, '-i', path.join(here, 'voice', 'music.mp3'), '-filter_complex', START.map((t, i) => `[${i}]aresample=48000,volume=3.5dB,adelay=${Math.round(t * 1000)}:all=1[a${i}]`).join(';') + `;[${NAMES.length}]aresample=48000,volume=3.5dB[m];${START.map((_, i) => `[a${i}]`).join('')}[m]amix=inputs=${NAMES.length + 1}:normalize=0,atrim=0:${DUR},afade=t=out:st=${DUR - 3.2}:d=3.2,alimiter=limit=0.89:level=false[o]`, '-map', '[o]', '-ac', 2, '-c:a', 'aac', '-b:a', '256k', `${src}/sound.m4a`]);
run(['-f', 'concat', '-i', `${src}/list.txt`, '-i', `${src}/sound.m4a`, '-c', 'copy', '-t', DUR, '-movflags', '+faststart', out]);
const at = s => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ','), S = []; WORDS.forEach((w, i) => { const L = w.match(/[^.?:]+[.?:]+/g).map(x => x.trim()), all = L.reduce((a, x) => a + x.length, 0); let t = START[i]; for (const x of L) { const d = VOICE[i] * x.length / all; S.push(`${S.length + 1}\n${at(t)} --> ${at(t + d - .05)}\n${x}\n`); t += d; } });
fs.writeFileSync(out.replace(/\.mp4$/, '.srt'), S.join('\n')); console.log('done', out, DUR.toFixed(1) + ' s');
