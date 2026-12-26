// "Use your own data": choose a spreadsheet, check how it was read, and run the warehouse on it. The file never leaves the browser.
import { readFile, columns, build, example, FIELDS } from './importer.js';
import { FEED, DAY } from './feed.js';
import { makeLink } from './link.js';
import { KEY, LINK, setUp } from './start.js';
import { costs } from './cost.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, n0 = v => Math.round(v).toLocaleString('en'), many = (n, w) => `${n0(n)} ${w}${n === 1 ? '' : 's'}`;

export function makeData(A) {
  const { hud, sim } = A, box = $('#data'); let tables = [], made = null, day = null, worker = null;
  const at = (start, t) => { const m = Math.floor(start + t / 10) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }, say = (t, wrong) => { $('#dsay').textContent = t; $('#dsay').classList.toggle('wrong', !!wrong); };
  const bars = (into, H, start, names) => { const top = Math.max(1, ...H.map(h => h[0])); into.replaceChildren(...H.map((h, i) => { const li = el('li'), lane = el('span', 'lane'); h.slice(0, 1).forEach(v => { const b = el('i'); b.style.width = v / top * 100 + '%'; lane.append(b); }); li.append(el('time', '', at(start, i * 600)), lane, ...h.map((v, k) => { const b = el('b', k && v ? 'bad' : '', n0(v)); b.title = names[k]; return b; })); return li; })); into.style.setProperty('--n', names.length); };

  async function take(files) { // one file with one or two sheets, or two files
    made = null; link.forget(); $('#dgo').textContent = 'Run the warehouse on this data'; $('#dcheck').hidden = true; say('Reading the file.'); const all = [];
    try { for (const f of files) { if (f.size > 40e6) throw new Error('This file is larger than 40 MB.'); all.push(...await readFile(f.name, await f.arrayBuffer())); } } catch (e) { return say(e.message, true); }
    const T = all.filter(t => t.rows.length > 1).map(t => ({ ...t, ...columns(t.rows) })), p = T.filter(t => t.kind === 'parcels').sort((a, b) => Object.keys(b.map).length - Object.keys(a.map).length || b.rows.length - a.rows.length)[0], k = T.find(t => t.kind === 'trucks'); if (!T.length) return say('This file has no rows.', true); if (!p) return say('This looks like a truck list. Choose it together with a list of parcels.', true);
    tables = [p, k].filter(Boolean); if (files[0]) p.file = [...files].map(f => f.name).join(' and '); check(); $('#dcheck').hidden = false; if (!hud.wide()) $('#dcheck').scrollIntoView({ block: 'start', behavior: hud.still ? 'auto' : 'smooth' });
  }
  const link = makeLink(A, { say, hide() { made = null; $('#dcheck').hidden = true; }, show(T, name) { tables = T; T[0].file = name; check(); $('#dcheck').hidden = false; $('#dgo').textContent = 'Run live on this link'; } });
  function check() {
    $('#dcols').replaceChildren(...tables.map(t => { const s = el('div', 'dtable'); s.append(el('h3', '', `${t.kind === 'trucks' ? 'Trucks' : 'Parcels'}: ${t.name}`)); for (const [k, name, need] of FIELDS[t.kind]) { const l = el('label'), q = el('select'); q.append(new Option(need ? 'Choose a column' : 'Not in this file', '')); t.names.forEach((n, i) => q.append(new Option(n, i))); q.value = t.map[k] ?? ''; q.onchange = () => { if (q.value === '') delete t.map[k]; else t.map[k] = +q.value; judge(); }; l.append(el('span', '', name + (need ? '' : ' (optional)')), q); s.append(l); } return s; })); judge();
  }
  function judge() {
    const P = tables.find(t => t.kind === 'parcels'); let r; try { r = build(P, tables.find(t => t.kind === 'trucks'), P.file ?? P.name); } catch (e) { console.error(e); r = { error: 'These columns could not be read. Check that the right ones are chosen.' }; } made = r.error ? null : r; $('#dgo').disabled = !made; $('#dfound').hidden = !made; if (r.error) return say(r.error, true); const f = r.feed;
    say(`Ready: ${many(f.rows.t.length, f.every > 1 ? 'box' : 'parcel').replace('boxs', 'boxes')} to ${many(r.cities, 'destination')}, from ${at(f.start, 0)} to ${at(f.start, f.rows.t[f.rows.t.length - 1])}.`); bars($('#dhours'), r.hours.slice(0, r.hours.findLastIndex(Boolean) + 1).map(h => [h]), f.start, ['Parcels arriving']); $('#dnotes').replaceChildren(...r.notes.map(n => el('li', '', n)));
  }
  function keep() { if (link.waiting) return link.keep(tables, made.feed.name); try { localStorage.setItem(KEY, JSON.stringify(made.feed)); localStorage.removeItem(LINK); } catch (e) { console.warn(e); return say('This browser does not let the page keep the data. Turn off private browsing, or use a file with fewer rows.', true); } location.reload(); }
  function drop() { try { localStorage.removeItem(KEY); localStorage.removeItem(LINK); } catch { /* nothing was kept */ } location.reload(); }

  // The whole day at once, beside the page.
  function stop() { worker?.terminate(); worker = null; $('#dday').disabled = false; $('#dbar').hidden = true; $('#dday').textContent = day ? 'Simulate it again' : link.on ? 'Simulate the busiest day' : 'Simulate the whole day'; }
  function whole() {
    stop(); $('#dday').disabled = true; $('#dbar').hidden = false; $('#dbar i').style.width = '0'; $('#dday').textContent = 'Simulating the day'; worker = new Worker('plan.js', { type: 'module' }); setUp(worker); worker.onerror = e => { console.error(e.message); stop(); $('#dres').hidden = false; $('#dtold').textContent = 'The day could not be simulated. Try again.'; $('#dlate').replaceChildren(); };
    worker.onmessage = e => { if (e.data.part !== undefined) { $('#dbar i').style.width = e.data.part * 100 + '%'; $('#dday').textContent = `Simulating the day, ${Math.round(e.data.part * 100)}%`; return; } day = e.data.result; stop(); told(); }; worker.postMessage({ day: true, careful: sim.careful });
  }
  function told() {
    const d = day, C = costs({ kwh: d.kwh, late: d.late, full: d.full, robots: sim.plans.robots, forklifts: sim.plans.forklifts }, A.money.prices, d.time / 600), worst = d.hours.reduce((a, h, i) => h.late > d.hours[a].late ? i : a, 0); $('#dres').hidden = false;
    $('#dtold').textContent = `${n0(d.loaded)} of ${n0(d.loaded + d.full + d.left)} parcels are loaded, ${((1 - d.late / Math.max(1, d.loaded)) * 100).toFixed(1)}% on time.${d.full ? ` ${many(d.full, 'parcel')} had to be turned away, because the belts were full.` : ''}${d.left ? ` ${many(d.left, 'parcel')} still waited an hour after the end.` : ''}${d.late ? ` Most are late from ${at(DAY.start, worst * 600)} to ${at(DAY.start, (worst + 1) * 600)}: ${n0(d.hours[worst].late)}.` : ''} The day costs ${A.money.show(C.total)}, or ${A.money.show(C.total / Math.max(1, d.loaded))} per parcel.`;
    const H = [...d.hours]; while (H.length > 1 && !H[H.length - 1].loaded && !H[H.length - 1].full) H.pop(); bars($('#dlate'), H.map(h => [h.loaded, h.late]), DAY.start, ['Loaded', 'Late']);
  }
  A.money.onChange(() => { if (day) told(); });

  const open = () => { if (!box.hidden) return; box.hidden = false; box.scrollTop = 0; document.body.classList.add('plans'); hud.pop(box); }, close = () => { if (box.hidden) return; stop(); box.hidden = true; document.body.classList.remove('plans'); };
  const text = s => new Blob([s], { type: 'text/csv' }), save = (name, s) => { const a = el('a'), u = URL.createObjectURL(text('\ufeff' + s)); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
  $('#dfile').onchange = e => { const L = [...e.target.files]; e.target.value = ''; if (L.length) take(L); }; $('#dtry').onclick = () => { const x = example(); take([new File([x.parcels], 'example-parcels.csv'), new File([x.trucks], 'example-trucks.csv')]); }; $('#dsave').onclick = () => { const x = example(); save('example-parcels.csv', x.parcels); setTimeout(() => save('example-trucks.csv', x.trucks), 400); };
  $('#dgo').onclick = () => { if (made) keep(); }; $('#dback').onclick = drop; $('#dday').onclick = whole; $('#dclose').onclick = close; box.ondragover = e => e.preventDefault(); box.ondrop = e => { e.preventDefault(); if (e.dataTransfer.files.length) take([...e.dataTransfer.files]); };
  $('#dnow').hidden = !FEED; if (link.on) { $('#dname').textContent = `Live from ${FEED.name}`; $('#dabout').textContent = `${FEED.trucks ? 'Parcels and truck times come from the link. Vehicles' : 'Parcels come from the link. Truck times, vehicles'}, belts and workers are simulated around them, at the speed of the real clock, so everything moves slowly. Plans use the busiest day in the list: ${n0(DAY.rows.t.length)} ${DAY.every > 1 ? 'boxes' : 'parcels'}.`; $('#own').textContent = 'Live data'; $('#dday').textContent = 'Simulate the busiest day'; } else if (FEED) { $('#dname').textContent = `Running on ${FEED.name}`; $('#dabout').textContent = `${n0(FEED.rows.t.length)} ${FEED.every > 1 ? `boxes, each standing for ${FEED.every} parcels,` : 'parcels'} from ${at(FEED.start, 0)} to ${at(FEED.start, FEED.rows.t[FEED.rows.t.length - 1])}. The live view, predictions and plans all use them.`; document.querySelectorAll('.sample').forEach(e => { e.textContent = `Running on ${FEED.name}`; }); $('#own').textContent = 'Your data'; $('#dpick').textContent = 'Choose another file'; }
  return { open, close, take, link, get day() { return day; } };
}
