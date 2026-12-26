// Interface motion and the labels that sit in the scene. GSAP runs from the 3D frame loop (see tick), not from its own timer.
import gsap from 'gsap';
gsap.ticker.remove(gsap.updateRoot); gsap.defaults({ ease: 'power3.out', duration: .5 });
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], still = matchMedia('(prefers-reduced-motion: reduce)').matches, NS = 'http://www.w3.org/2000/svg';
const svg = (t, c) => { const e = document.createElementNS(NS, t); if (c) e.setAttribute('class', c); $('#lines').append(e); return e; };
export const wide = () => innerWidth > 1100;
// Space the panels take from each side of the scene, in pixels.
export const frameOf = () => wide() ? { l: document.body.classList.contains('asked') ? 450 : 100, r: document.body.classList.contains('noside') ? 16 : 360, t: document.body.classList.contains('soon') ? 142 : 84, b: !document.body.classList.contains('charts') ? 76 : innerHeight <= 760 ? 240 : 260 } : { l: 0, r: 0, t: 66, b: document.body.classList.contains('tl') ? 170 : 74 };

export function makeHud() {
  const nums = new Map(); let tags = [], ready = false, time = 0;
  // Counts to a new value. Small steps are quick, so the number shown is never far behind the real one.
  const num = (id, v, end = '') => { const e = $(id); let n = nums.get(id); if (!n) nums.set(id, n = { v: still ? v : 0, to: null }); if (n.to === v) return; const from = n.to; n.to = v; const put = () => { e.textContent = Math.round(n.v) + end; }; if (still || !ready) { n.v = v; return put(); } gsap.to(n, { v, duration: from === null || Math.abs(v - from) > 20 ? .5 : .18, overwrite: true, onUpdate: put, onComplete: put }); };

  // Area chart of the last 30 minutes
  const vals = Array(30).fill(0); let scale = 12, sig = '';
  const path = () => { const p = vals.map((v, i) => `${i * 10},${(100 - v / scale * 88).toFixed(2)}`).join('L'); $('#line').setAttribute('d', 'M' + p); $('#area').setAttribute('d', `M0,100L${p}L290,100Z`); $('#dot').style.left = '100%'; $('#dot').style.top = 100 - vals[29] / scale * 88 + '%'; };
  const chart = B => { const k = B.join(); if (k === sig) return; sig = k; const top = Math.max(12, ...B), next = [...Array(30 - B.length).fill(0), ...B]; $('#ytop').textContent = top; if (still || !ready) { scale = top; next.forEach((v, i) => { vals[i] = v; }); return path(); } scale = top; gsap.to(vals, { endArray: next, duration: .7, ease: 'power2.inOut', overwrite: true, onUpdate: path }); };
  const cross = i => { gsap.set('#cross', { left: i / 29 * 100 + '%', opacity: i < 0 ? 0 : 1 }); };

  // Labels tied to places in the building
  const addTags = (list, project) => { const box = $('#tags'); tags = list.map(q => { const b = document.createElement('button'); b.className = 'tag'; const h = document.createElement('b'); h.textContent = q.name; b.append(h); const cells = q.rows().map(([k]) => { const s = document.createElement('span'), e = document.createElement('em'); s.append(k, e); b.append(s); return e; }); b.onclick = q.go; box.append(b); return { ...q, b, cells, line: svg('polyline'), dot: svg('circle'), show: 0 }; }); tags.project = project; for (const t of tags) { t.dot.setAttribute('r', 2.5); hide(t.line, t.dot); } refresh(); };
  const refresh = () => { for (const t of tags) t.rows().forEach(([, v], i) => { if (t.cells[i].textContent !== String(v)) t.cells[i].textContent = v; }); };
  const sel = { line: svg('polyline'), dot: svg('circle'), halo: svg('circle', 'halo'), k: 0 }; sel.dot.setAttribute('r', 3);
  const hide = (...e) => e.forEach(x => { x.style.display = 'none'; }), seen = (...e) => e.forEach(x => { x.style.display = ''; });
  function place(overview, target, now) {
    const f = frameOf(), W = innerWidth, H = innerHeight, small = !wide(), done = [];
    const put = tags.map(t => ({ t, p: tags.project(...t.at) })).filter(q => { const on = overview && ready && q.p && q.p[0] > f.l + 6 && q.p[0] < W - f.r - 6 && q.p[1] > f.t + 40 && q.p[1] < H - f.b && !q.t.minor; if (!on && q.t.on) { q.t.on = false; gsap.killTweensOf(q.t); q.t.show = 0; q.t.b.style.visibility = 'hidden'; hide(q.t.line, q.t.dot); } return on; }).sort((a, b) => b.p[1] - a.p[1]);
    for (const { t, p } of put) {
      if (!t.on) { t.on = true; t.w = t.b.offsetWidth; t.h = t.b.offsetHeight; t.b.style.visibility = 'visible'; seen(t.line, t.dot); gsap.fromTo(t, { show: 0 }, { show: 1, duration: still ? .01 : .7, delay: still ? 0 : .08 * tags.indexOf(t) }); }
      const s = small ? .6 : 1, left = t.off[0] < 0; let x = p[0] + t.off[0] * s, y = p[1] + t.off[1] * s; x = left ? Math.max(f.l + 8 + t.w, x) : Math.min(W - f.r - 8 - t.w, x); let bx = left ? x - t.w : x;
      for (let n = 0; n < 8; n++) { const c = done.find(d => bx < d[0] + d[2] + 8 && bx + t.w + 8 > d[0] && y - t.h < d[1] + 8 && y + 8 > d[1] - d[3]); if (!c) break; y = c[1] - c[3] - 9; }
      y = Math.max(f.t + t.h + 6, y); done.push([bx, y, t.w, t.h]); const k = t.show, a = Math.min(1, k * 2), ex = p[0] + (x - p[0]) * a, ey = p[1] + (y - p[1]) * a;
      t.line.setAttribute('points', `${p[0].toFixed(1)},${p[1].toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`); t.dot.setAttribute('cx', p[0]); t.dot.setAttribute('cy', p[1]); t.b.style.opacity = Math.max(0, k * 2 - 1); t.b.style.transform = `translate(${bx.toFixed(1)}px,${(y - t.h + (1 - k) * 10).toFixed(1)}px)`;
    }
    // thin line from the detail card to the thing it describes
    const p = target && wide() && !$('#card').hidden && tags.project(...target), ok = p && p[0] > f.l && p[0] < W - f.r - 320 && p[1] > f.t - 10 && p[1] < H - f.b; if (!ok) return hide(sel.line, sel.dot, sel.halo); seen(sel.line, sel.dot, sel.halo);
    const x = W - f.r - 296, y = f.t + 30, m = Math.max(p[0], x - Math.abs(p[1] - y) * .6 - 24), k = sel.k, a = Math.min(1, k * 2), b = Math.max(0, k * 2 - 1); sel.line.setAttribute('points', `${x},${y} ${x + (m - x) * a},${y} ${m + (p[0] - m) * b},${y + (p[1] - y) * b}`.split(' ').slice(0, k > .5 ? 3 : 2).join(' '));
    sel.dot.setAttribute('cx', p[0]); sel.dot.setAttribute('cy', p[1]); sel.dot.style.opacity = sel.halo.style.opacity = b; const q = still ? .5 : now / 1400 % 1; sel.halo.setAttribute('cx', p[0]); sel.halo.setAttribute('cy', p[1]); sel.halo.setAttribute('r', 5 + q * 14); sel.halo.style.opacity = b * (1 - q);
  }

  const slide = (mark, b, axis) => { const m = $(mark); if (!b) return gsap.to(m, { opacity: 0, duration: .2, overwrite: true }); if (!b.offsetWidth) return; gsap.to(m, { opacity: 1, ...(axis === 'tab' ? { x: b.offsetLeft, scaleX: b.offsetWidth } : { x: b.offsetLeft - 4, y: b.offsetTop, width: wide() ? 58 : b.offsetWidth }), duration: still ? 0 : .45, ease: 'power3.inOut', overwrite: true }); };
  const marks = () => { slide('#tabmark', $('#tabs [aria-selected=true]'), 'tab'); slide('#viewmark', $('#views [aria-pressed=true]')); };
  const enter = (els, o = {}) => { if (!still && ready) gsap.from(els, { opacity: 0, y: 12, duration: .4, stagger: .035, clearProps: 'opacity,transform', overwrite: true, ...o }); };
  let hush; const toast = t => { const e = $('#toast'); e.textContent = t; clearTimeout(hush); hush = setTimeout(() => { e.hidden = true; }, 5000); const was = e.hidden; e.hidden = false; if (was && !still && ready) gsap.fromTo(e, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .3, clearProps: 'opacity,transform', overwrite: true }); };
  const pop = e => { if (!still && ready) gsap.fromTo(e, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .4, clearProps: 'opacity,transform', overwrite: true }); };
  return {
    toast, pop, wide, enter: s => enter($$(s), { y: 6, stagger: .03 }), num, chart, cross, addTags, refresh, place, marks, gsap, still,
    tick: dt => gsap.updateRoot(time += dt),
    tab: n => { marks(); enter($$(`#t-${n}>*,#t-${n} #gear li:nth-child(-n+14),#t-${n} #docks li`)); },
    card: on => { gsap.killTweensOf(sel); sel.k = still ? 1 : 0; if (!on) return; if (!still) gsap.to(sel, { k: 1, duration: .8, delay: .15, ease: 'power2.inOut' }); gsap.killTweensOf('#card'); if (!still && ready) gsap.fromTo('#card', { opacity: 0, x: wide() ? 24 : 0, y: wide() ? 0 : 24 }, { opacity: 1, x: 0, y: 0, duration: .45, clearProps: 'opacity,transform' }); },
    rows: () => enter($$('#card dl div'), { y: 6, stagger: .03, delay: .1 }),
    alert: () => { if (!still && ready) gsap.fromTo('#alert', { opacity: 0, y: -14 }, { opacity: 1, y: 0, duration: .4, ease: 'back.out(1.6)', clearProps: 'opacity,transform' }); },
    sheet: () => { marks(); enter($$('#side>*'), { y: 24 }); },
    hintOff: () => gsap.to('#hint', { opacity: 0, duration: .6 }),
    // The opening: the camera glides in while the interface assembles around it.
    intro(orbit) {
      const go = () => { ready = true; }; marks(); if (still) { go(); $('#load').remove(); return; }
      go(); nums.forEach(n => { n.to = null; n.v = 0; }); const t = gsap.timeline();
      t.to('#load', { opacity: 0, duration: .6, ease: 'none', onComplete: () => $('#load').remove() }, 0); t.to('#lwrap', { scale: 1.18, duration: .6, ease: 'power2.in' }, 0);
      if (orbit) t.from(orbit, { d: orbit.d * 1.5, az: orbit.az + .7, el: orbit.el + .25, duration: 2.6 }, 0);
      const inn = (s, v, at) => { const e = $$(s); if (e.length) t.from(e, { opacity: 0, duration: .7, clearProps: 'opacity,transform', ...v }, at); };
      inn('#brand,#kpi>div,#find,#time,#dash', { y: -16, stagger: .06 }, .3); inn(wide() ? '#views' : '#nav', { x: wide() ? -24 : 0, y: wide() ? 0 : 24 }, .5); inn('#views button', { y: 8, stagger: .04, duration: .4 }, .7); if (wide()) { inn('#side', { x: 32 }, .5); inn('#side .tab:not([hidden])>*', { y: 16, stagger: .08 }, .8); inn('#tl', { y: 24 }, .6); inn('#strip', { y: 32 }, .7); inn('#strip>section', { y: 14, stagger: .08 }, .95); }
      t.fromTo('#chart svg', { clipPath: 'inset(-10px 100% 0 0)' }, { clipPath: 'inset(-10px 0% 0 0)', duration: 1.4, ease: 'power2.inOut', clearProps: 'clipPath' }, 1.0); t.from('#dot', { scale: 0, duration: .4, ease: 'back.out(2)', clearProps: 'scale,transform' }, 2.3);
      t.call(() => gsap.to('#hint', { opacity: 0, duration: .8, delay: 9 })); return t;
    },
  };
}
