// Records the shots in shots.mjs from the running page, frame by frame, on a virtual clock.
// node tools/film/capture.mjs <out folder> <shot ids, comma separated | all> [still times, e.g. 0.5,2,4] [port]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { SHOTS, FPS, W, H, SCALE } from './shots.mjs';
const [out, ids, stills, port = 9500] = process.argv.slice(2), wait = ms => new Promise(r => setTimeout(r, ms)); fs.mkdirSync(out, { recursive: true });
const prof = path.join(out, 'edge' + port), exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(f => fs.existsSync(f));

// Runs before the page's own scripts: seeded random numbers, a clock and timers that only move when told to.
const BEFORE = `{let a=20261224;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
let now=0,q=[],timers=[],n=0;const T=window.setTimeout.bind(window);window.requestAnimationFrame=f=>{q.push(f);return q.length};performance.now=()=>now;Object.defineProperty(document,'hidden',{get:()=>true});
window.setTimeout=(f,ms=0,...r)=>window.VT?(timers.push([now+ms,f,++n]),n):T(f,ms,...r);window.pump=T;
window.tick=ms=>{now+=ms;const d=timers.filter(t=>t[0]<=now);timers=timers.filter(t=>t[0]>now);d.forEach(t=>t[1]());const k=q;q=[];k.forEach(f=>f(now))}}`;

const PAGE = `
window.$=s=>document.querySelector(s);const sim=twin.sim,st=document.createElement('style');st.textContent=\`
.f-side #side,.f-map #map,.f-find #find,.f-alert #alert{visibility:visible!important}#side,#map,#find,#views,#hint,#alert,#fwd{visibility:hidden!important}
.f-side #side{visibility:visible!important}.f-find #find{visibility:visible!important}.f-alert #alert{visibility:visible!important}#card{max-height:calc(100% - 130px)!important;scrollbar-width:none}#side{scrollbar-width:none!important}
#cap{position:absolute;left:48px;bottom:44px;background:#14171a;color:#fff;border-radius:10px;padding:11px 22px 14px;font-size:38px;line-height:1.1;font-weight:650;letter-spacing:-.01em;z-index:9;white-space:nowrap}
.f-side #cap{left:360px}#cap.big{padding:22px 34px 28px}#cap b{display:block;font-size:72px;line-height:1.02;letter-spacing:-.025em;font-weight:700}#cap i{font-style:normal;display:block;font-size:34px;font-weight:500;margin-top:10px;letter-spacing:0}
#cur{position:absolute;left:0;top:0;width:30px;height:30px;z-index:10;display:none;filter:drop-shadow(0 2px 3px #0007)}#ring{position:absolute;width:44px;height:44px;margin:-22px;border-radius:50%;border:4px solid #e8571a;z-index:9;display:none}\`;document.head.append(st);
const mk=(id,html='')=>{const e=document.createElement('div');e.id=id;e.innerHTML=html;$('#stage').append(e);return e};mk('cap');mk('ring');mk('cur','<svg viewBox="0 0 24 24"><path d="M4 2l0 17 4.6-4 2.9 6.6 3.1-1.4-2.9-6.4 6.1-.4z" fill="#14171a" stroke="#fff" stroke-width="1.6"/></svg>');
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),io=t=>t<.5?4*t**3:1-(-2*t+2)**3/2,out=t=>1-(1-t)**4;window.F={btn:()=>document.querySelectorAll('#docks li')[F.k].querySelectorAll('.sm')[1]};
F.begin=s=>{F.s=s;F.done=0;F.night=0;document.body.className=s.show.map(x=>'f-'+x).join(' ');};
F.caption=(html,big,age)=>{const c=$('#cap');c.className=big?'big':'';if(c.dataset.t!==html){c.dataset.t=html;c.innerHTML=html}const e=out(clamp(age/.35));c.style.display=age<0?'none':'';c.style.opacity=e;c.style.transform='translateY('+(1-e)*16+'px)'};
F.at=q=>{if(Array.isArray(q))return q;const e=q==='F.btn'?F.btn():$(q),r=e.getBoundingClientRect();F.last??={};if(!r.width)return F.last[q]||F.s.cursor[0][1];return F.last[q]=[r.left+Math.min(r.width/2,90),r.top+r.height*.58]};
F.frame=(u,ms)=>{const s=F.s;for(const c of document.body.classList)if(c==='sheet')document.body.classList.remove(c);
 while(s.at&&F.done<s.at.length&&s.at[F.done][0]<=u+1e-6)(0,eval)(s.at[F.done++][1]);
 if(s.type&&u>=s.type[2])$(s.type[0]).value=s.type[1].slice(0,Math.ceil(clamp((u-s.type[2])/(s.type[3]-s.type[2]))*s.type[1].length));
 for(const c of s.cams||[])if(u>=c[0]-1e-6||c===s.cams[0]){const k=clamp((u-c[0])/(c[1]-c[0])),m=(a,b)=>a.map((x,i)=>x+(b[i]-x)*k);twin.snap(m(c[2],c[4]),m(c[3],c[5]))}
 if(s.each)new Function('u','twin',s.each)(Math.max(0,u),twin);
 for(const r of s.run||[])if(u>=r[0]&&u<r[1])for(let i=0;i<r[2];i++)sim.step(1/30);
 if(s.night&&u>=s.night&&!F.night){F.night=1;twin.setLight('night')}
 if(s.title)F.caption('<b>'+s.title[0]+'</b><i>'+s.title[1]+'</i>',true,9);else if(s.cap2&&u>=s.cap2[0])F.caption(s.cap2[1],false,u-s.cap2[0]);else F.caption(s.cap,false,s.held?9:u+.12);
 const K=s.cursor,cu=$('#cur'),ri=$('#ring');cu.style.display=K?'block':'none';ri.style.display='none';if(K){let i=0;while(i<K.length-1&&K[i+1][0]<=u)i++;const a=F.at(K[i][1]),b=F.at(K[Math.min(i+1,K.length-1)][1]),t0=K[i][0],t1=(K[i+1]||K[i])[0],k=t1>t0?io(clamp((u-t0)/(t1-t0))):1,x=a[0]+(b[0]-a[0])*k,y=a[1]+(b[1]-a[1])*k;let z=1;for(const c of s.clicks||[]){const d=u-c;if(d>-.1&&d<.1)z=.82;if(d>=0&&d<.45){ri.style.display='block';ri.style.left=x+'px';ri.style.top=y+'px';ri.style.transform='scale('+(.4+out(d/.45)*1.1)+')';ri.style.opacity=1-d/.45}}cu.style.transform='translate('+(x-4)+'px,'+(y-2)+'px) scale('+z+')'}
 const cam=twin.camera;if(!s.show.includes('side')){cam.clearViewOffset();cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
 tick(ms)};
VT=true;`;

const p = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--disable-extensions', '--disable-sync', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
let t; for (let i = 0; i < 80 && !t; i++) { await wait(250); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let n = 0; const q = {}, errs = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { q[m.id]?.(m); delete q[m.id]; } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise(r => { q[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
const js = async x => { const r = (await send('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description + '\n' + x.slice(0, 120)); return r.result.value; };
const load = async () => { await send('Page.navigate', { url: 'http://localhost:5180/' }); for (let i = 0; i < 300 && !(await js('return !!window.twin').catch(() => 0)); i++) await wait(200); await js(PAGE + 'for(let i=0;i<5;i++)tick(33.333)'); };
const save = async f => fs.writeFileSync(f, Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 93 })).result.data, 'base64'));
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: false }); await send('Page.addScriptToEvaluateOnNewDocument', { source: BEFORE });
  for (const s of SHOTS.filter(s => ids === 'all' || ids.split(',').includes(s.id))) {
    const t0 = Date.now(); await load(); // a fresh page per shot, so each shot records the same whatever else is recorded
    if (s.night || s.dark) await js(`VT=false;await twin.setLight('night');${s.dark ? '' : `await twin.setLight('day');`}VT=true`);
    await js(`twin.run(${s.warm})`); if (s.jam) await js(`twin.sim.setJam(true);twin.run(${s.jam})`);
    const k = await js(`F.begin(${JSON.stringify(s)});${s.pick ? `const sim=twin.sim;F.k=(()=>{${s.pick}})()` : ''};return F.k`), pre = s.at ? Math.max(1, -s.at[0][0]) : .5, N = Math.round(s.dur * FPS), first = Math.round(s.start * FPS), want = stills && stills !== '-' ? stills.split(',').map(x => Math.round(+x * FPS)) : null;
    for (let f = -Math.round(pre * FPS); f < N; f++) {
      if (want && f > Math.max(...want)) break; await js(`F.frame(${f / FPS},${1000 / FPS});await new Promise(r=>pump(r,0))`);
      if (f >= 0 && (!want || want.includes(f))) await save(want ? `${out}/${s.id}_${(f / FPS).toFixed(1)}.jpg` : `${out}/f${String(first + f).padStart(5, '0')}.jpg`);
    }
    console.log(s.id, 'pick', k, 'clock', await js(`return $('#time').textContent`), ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
} catch (e) { console.log('FAILED', e.message); } finally { console.log('page errors', errs.length, errs[0] || ''); await Promise.race([send('Browser.close'), wait(2500)]); await wait(700); p.kill(); await wait(500); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch {} process.exit(); }
