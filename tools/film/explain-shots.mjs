// The explainer film: every cut, on the clock of the recorded voice. Cut times are seconds after that line starts.
// cam: orb = [time, {x,z,az,el,d}] around a point, path = [time, position, look at], of = [time, {az,el,d}] around what is selected.
// pre runs before the clip in real time, at runs inside it. ui: '' hides the interface.
export const FPS = 60, W = 1280, H = 720, LEAD = 1, GAP = .9, FADE = .35, TAIL = 4.2;
export const NAMES = ['01', 's1', 's2', ...Array.from({ length: 15 }, (_, i) => String(i + 2).padStart(2, '0'))]; // the recorded lines, in the order they are heard
export const VOICE = [14.712, 19.104, 14.904, 7.872, 9.648, 10.32, 6.864, 7.248, 12.504, 11.472, 6.864, 6.504, 9.792, 7.272, 10.272, 8.28, 7.08, 13.896];
export const WORDS = [
  'Welcome to the Halden warehouse. This is a digital twin: a live copy of a warehouse, built to run on real-time sensor data. This demo uses simulated data, so you can try anything. Let me show you around.',
  'The heart of this project is real-time sensor data. Every second, each vehicle reports its position, speed, battery and load. Each belt motor reports its speed and temperature. The twin follows those messages.',
  'If a robot loses its signal, the twin shows where it was last seen. If a belt motor stops, you get an alert. In this demo the sensors are pretend. Real devices can take their place.',
  'These numbers show how the shift is going: parcels on time, parcels per hour, and how full the storage is.',
  'Over three thousand pallet places fill these aisles. Robots and forklifts bring pallets in and out, while drones check the labels.',
  'Parcels arrive on these belts. A scanner reads each label and sends the parcel to the right dock. Tap any parcel to follow its journey.',
  'Ten docks load trucks for ten cities. The boards show how full each truck is and when it leaves.',
  'Have a question? Just type or say it. Try: which trucks are late?',
  'When something needs attention, it appears here. The twin looks ahead, tests a fix, and suggests it. You decide, or let the autopilot act alone.',
  'Now break something. Stop a belt, drop some boxes, or stop a robot. Traffic finds another way, and a worker comes to fix it.',
  'Missed what happened? Rewind the shift, watch it again, and carry on from any moment.',
  'Rain and busy roads make trucks late. See how the plan copes, and which answer helps most.',
  'The safety view marks where vehicles come too close to people. The fire drill shows how fast everyone gets out, and where they crowd.',
  'Set a goal, and the twin searches hundreds of plans for the best one. Or compare two plans side by side.',
  'Find the cheapest team that still loads on time. Move fast sellers closer to the belts. Even move the racks, and test the new layout first.',
  'Here, returned items are checked. They go back to the shelf, to the maker, or to recycling.',
  'See what each parcel costs, in rupees and in carbon, and which machine may fail next.',
  'Finally, make it yours. Load your own file or a live link, and save the shift report as a PDF. That’s the tour. Now it’s your turn.',
];
const find = (test, max = 20000) => `{let k=-1;for(let i=0;i<${max}&&k<0;i++){k=sim.fleet.findIndex(v=>${test});if(k<0)sim.step(1/30)}F.k=k}`;
const over = (a, b) => ({ orb: [[0, { x: 10, z: -4, ...a }], [1, { x: 10, z: -4, ...b }]] });
const side = (n, on = true) => `document.body.classList.toggle('noside',${!on});${n ? `F.page('${n}');` : ''}`;
export const STOPS = [
  [ // welcome
    { at0: -LEAD, warm: 300, ui: 'tags', cam: over({ az: 1.0, el: .40, d: 150 }, { az: .66, el: .56, d: 112 }), title: ['Halden warehouse', 'A digital twin for real-time sensor data'] },
    { at0: 4.2, warm: 320, cam: { path: [[0, [45, 1.7, -7.75], [25, 2, -8.3]], [1, [36.5, 1.9, -7.75], [16, 2.2, -8.3]]] } },
    { at0: 8.9, warm: 500, pre: `const P=twin.pods;for(let i=0;i<9000;i++){const b=P.bots[1];if(b.ph===4&&Math.abs(b.z-b.desk)<4.6)break;P.step(.05)}`, cam: { path: [[0, [-33.9, 1.8, -21.0], [-32.3, .8, -28]], [1, [-34.0, 1.55, -22.0], [-32.2, .8, -27]]] } },
    { at0: 11.4, warm: 890, ui: 'all', pre: side('', true) + `twin.view('cctv');Object.defineProperty(twin.tv,'fresh',{get:()=>true,set(){}});for(const q of twin.tv.list)q.rt.setSize(1600,900)` },
    { at0: 13.1, warm: 340, ui: 'all', cam: over({ az: .62, el: .74, d: 146 }, { az: .56, el: .74, d: 134 }) },
  ],
  [ // live sensors: the heart of the project
    { at0: -.45, warm: 345, ui: 'all', pre: side('tools') + `$('#sensors').click()`, settle: 200, cam: over({ az: .56, el: .74, d: 134 }, { az: .44, el: .7, d: 122 }), zoom: [[.3, 1], [1.7, 1.5, 1240, 180], [6, 1.5, 1240, 180]], cursor: [[0, [800, 420]], [1.5, '#x-demo'], [4.5, '#x-demo']], clicks: [1.75], at: [[1.75, `$('#x-demo').click()`]] },
    { at0: 5.1, warm: 350, ui: 'all', pre: side('', false) + find(`v.kind==='Robot'&&v.carry&&!v.act&&v.u>1.2&&Math.abs(v.z+1.5)<.1&&v.x>16&&v.x<36&&v.battery>40`) + `twin.sensing.start('demo');twin.select({veh:F.k},true)`, settle: 170, cam: { of: [[0, { az: .7, el: .34, d: 7 }], [1, { az: .4, el: .28, d: 5.8 }]] } },
    { at0: 11.9, warm: 470, ui: 'all', pre: side('tools') + `$('#sensors').click();twin.view('sorting');twin.sensing.start('demo');$('#t-sense details').open=true`, settle: 260, app: true, at: [[-9, `$('#side').scrollTop=9999`]], zoom: [[.2, 1], [1.5, 1.4, 1240, 560], [7, 1.4, 1240, 560]] },
  ],
  [ // a lost signal, a stopped motor, and real devices
    { at0: -.45, warm: 540, ui: 'all', pre: side('', false) + find(`v.kind==='Robot'&&v.carry&&!v.act&&v.u>1.2&&v.z<-8&&v.x>-6&&v.x<16&&v.battery>40&&!sim.ground.some(o=>o!==v&&Math.abs(o.z-v.z)<3&&Math.abs(o.x-v.x)<16)`) + `twin.sensing.start('demo');twin.select({veh:F.k},true);{const f=twin.sensing.step;let n=0;twin.sensing.step=(a,b)=>{if(++n===106)twin.sensing.P.cut.add(sim.fleet[F.k].id);f(a,b)}}`, settle: 200, cam: { of: [[0, { az: .6, el: .34, d: 7 }], [1, { az: .35, el: .3, d: 5.6 }]] } },
    { at0: 5.5, warm: 90, ui: 'all', pre: side('alerts') + `for(let i=0;i<20000&&sim.faults().some(f=>f.sev==='late');i++)sim.step(1/30);twin.view('sorting');twin.sensing.start('demo')`, settle: 200, app: true, at: [[.6, `twin.sensing.P.stopped.add('M-01')`]], zoom: [[.5, 1], [1.7, 1.45, 1240, 160], [6, 1.45, 1240, 160]] },
    { at0: 9.2, warm: 600, ui: 'all', pre: side('tools') + `$('#sensors').click();twin.sensing.start('demo');[...document.querySelectorAll('#t-sense details')].at(-1).open=true`, settle: 200, cam: over({ az: .5, el: .72, d: 128 }, { az: .36, el: .68, d: 114 }), at: [[-9, `$('#side').scrollTop=9999`]], zoom: [[2, 1], [3.6, 1.45, 1240, 640], [7, 1.45, 1240, 640]], cursor: [[1.6, [760, 420]], [3.8, '#x-url'], [4.4, '#x-url'], [5.4, '#x-form .solid']] },
  ],
  [ { at0: -.45, warm: 342.3, ui: 'all', cam: over({ az: .56, el: .74, d: 134 }, { az: .38, el: .7, d: 122 }), zoom: [[.6, 1], [1.8, 1.55, 420, 30], [4.6, 1.55, 420, 30], [5.6, 1]], cursor: [[4.7, [800, 520]], [5.75, '#tcharts'], [7, '#tcharts']], clicks: [6.0], at: [[6.0, `$('#tcharts').click()`]] } ],
  [ // storage
    { at0: -.45, warm: 360, cam: { path: [[0, [41.2, 2.6, -7.9], [38.9, 2.5, -11]], [1, [36.6, 2.9, -7.9], [34.3, 2.6, -11]]] } },
    { at0: 3.85, warm: 430, pre: find(`v.kind!=='Forklift'&&v.kind!=='Drone'&&v.carry&&v.u>1&&v.x>0&&v.x<36&&v.z<-6&&v.path.length>4`) + `twin.select({veh:F.k},true)`, cam: { of: [[0, { az: .62, el: .36, d: 5.4 }], [1, { az: .36, el: .26, d: 4.4 }]] } },
    { at0: 5.75, warm: 460, pre: `for(let i=0;i<20000;i++){const k=sim.fleet.findIndex(v=>{if(v.kind!=='Forklift'||!v.carry||v.act||v.u<.8)return;const p=v.path.slice(v.k).find(p=>p.act);if(p?.act!=='raise'||!p.slot||p.slot.l<1)return;const d=p.s-v.s;return d>.3&&d<2.4});if(k>=0){const v=sim.fleet[k];F.side=Math.sign(v.path.slice(v.k).find(p=>p.act).slot.z-v.z);F.k=k;break}sim.step(1/30)};twin.select({veh:F.k},true)`, cam: { of: [[0, { az: 'F.side*-.30', el: .16, d: 5.4 }], [1, { az: 'F.side*-.38', el: .2, d: 4.9 }]] } },
    { at0: 7.55, warm: 520, pre: find(`v.kind==='Drone'&&v.route.length&&/Scanning/.test(v.task)&&v.seen>8&&v.y>2&&v.x>2&&v.x<15`) + `twin.select({veh:F.k},true)`, cam: { of: [[0, { az: .5, el: .12, d: 3.8 }], [1, { az: .68, el: .14, d: 3.4 }]] } },
  ],
  [ // sorting
    { at0: -.45, warm: 420, cam: { path: [[0, [-17.5, 3.6, 2.2], [8, .4, 11.5]], [1, [-12.4, 2.9, 4.0], [10, .5, 11.5]]] } },
    { at0: 2.4, warm: 440, pre: `{let p;for(let i=0;i<9000&&!p;i++){p=sim.lines.main.find(p=>p.s>7&&p.s<8.2&&!p.fault);if(!p)sim.step(1/30)}F.p=p.id;twin.select({parcel:p.id},true)}`, cam: { of: [[0, { az: .55, el: .42, d: 4.6 }], [1, { az: .15, el: .34, d: 3.9 }]] } },
    { at0: 7.4, warm: 470, ui: 'all', pre: side('tools') + `twin.view('sorting')`, app: true, settle: 200, cursor: [[-.2, [700, 480]], [.75, '#track'], [2, '#track'], [2.8, [560, 560]]], clicks: [1.0], at: [[1.0, `$('#track').click()`]] },
  ],
  [ // docks
    { at0: -.45, warm: 600, cam: { path: [[0, [-3.4, 2.5, 12.2], [13.5, 1.2, 22.4]], [1, [2.2, 2.3, 13.6], [18, 1.4, 22.4]]] } },
    { at0: 2.9, warm: 640, cam: { path: [[0, [-13.5, 2.6, 45], [14, 1.6, 24]], [1, [-6.5, 3.4, 42], [19, 1.6, 24]]] } },
  ],
  [ { at0: -.45, warm: 560, ui: 'all', pre: `sim.setRoad({jam:2});for(let i=0;i<30*330;i++)sim.step(1/30);` + side('docks'), cam: over({ az: .5, el: .72, d: 124 }, { az: .36, el: .68, d: 112 }), zoom: [[.4, 1], [1.7, 1.6, 1040, 40], [4.1, 1.6, 1040, 40], [5.2, 1.45, 100, 160], [8, 1.45, 100, 160]], cursor: [[0, [860, 430]], [1.5, '#q'], [3.4, '#q'], [3.85, '#find .solid'], [4.4, '#find .solid'], [5.3, [520, 420]]], clicks: [1.7, 4.0], type: ['#q', 'which trucks are late?', 1.9, 3.5], at: [[4.0, `twin.panel.ask($('#q').value);$('#q').value=''`]] } ],
  [ { at0: -.45, warm: 380, ui: 'all', pre: side('alerts') + `await F.wait(()=>document.querySelectorAll('#ahead .sm').length>0,170000)`, cam: over({ az: .5, el: .72, d: 124 }, { az: .2, el: .66, d: 104 }), zoom: [[.8, 1], [2.0, 1.5, 1200, 170], [3.3, 1.5, 1200, 170], [4.6, 1.5, 1200, 600], [11.4, 1.5, 1200, 600], [12.5, 1]], cursor: [[3.4, [700, 460]], [5.6, 'F.fix'], [7.6, 'F.fix'], [9.6, '#pilot [data-o=auto],#pilot button:last-child'], [12, '#pilot button:last-child']], clicks: [6.95, 10.2], at: [[6.95, `F.el('F.fix')?.click()`], [10.2, `$('#pilot button:last-child').click()`]] } ],
  [ // cause a problem
    { at0: -.45, warm: 700, ui: 'all', pre: side('try'), app: true, orbit0: { az: .5, el: .74, d: 128 }, zoom: [[.2, 1], [1.3, 1.35, 1200, 200], [3.1, 1.35, 1200, 200], [4.2, 1]], cursor: [[0, [700, 460]], [1.3, '#i-belt'], [1.9, '#i-belt'], [2.75, '#i-boxes'], [3.6, '#i-boxes'], [4.8, [760, 600]]], clicks: [3.0], at: [[3.0, `$('#i-boxes').click()`]] },
    { at0: 7.6, warm: 700, pre: `const r=twin.panel.trouble('boxes');const q=r.r;twin.panel.ops.sendWorker(q.n);for(let i=0;i<30*400;i++){sim.step(1/30);const c=sim.crew[q.crew];if(q.state==='work')break}for(let i=0;i<20;i++)sim.step(1/30);twin.select({inc:q.n},true)`, cam: { of: [[0, { az: .55, el: .3, d: 7.4 }], [1, { az: .2, el: .24, d: 5.6 }]] } },
  ],
  [ { at0: -.45, warm: 900, ui: 'all', pre: side('alerts'), cam: over({ az: .3, el: .66, d: 108 }, { az: .12, el: .6, d: 96 }), zoom: [[.2, 1], [1.4, 1.35, 300, 700], [5.6, 1.35, 500, 700], [6.6, 1]], seek: [[1.7, 1], [3.0, .52]], play: 3.05, cursor: [[0, [760, 480]], [1.5, 'F.head'], [3.05, 'F.head'], [4.7, '#tgo'], [7, '#tgo']], clicks: [1.65, 5.4], at: [[5.4, `$('#tgo').click()`]] } ],
  [ // weather
    { at0: -.45, warm: 600, pre: `sim.setRoad({rain:2,jam:1});for(let i=0;i<30*200;i++)sim.step(1/30)`, settle: 90, cam: { path: [[0, [-12, 2.4, 46], [14, 2.0, 24]], [1, [-7.5, 3.0, 43], [18, 2.0, 24]]] } },
    { at0: 2.6, warm: 600, ui: 'all', pre: `sim.setRoad({rain:2,jam:1});for(let i=0;i<30*200;i++)sim.step(1/30);` + side('road') + `$('#w-test').click();await F.wait(()=>document.querySelectorAll('#w-list li').length>3&&!/Testing/.test($('#w-say').textContent),150000);$('#side').scrollTop=9999`, settle: 90, cam: { path: [[0, [-13, 3.2, 44], [14, 1.4, 24]], [1, [-9, 3.6, 42], [17, 1.4, 24]]] }, zoom: [[0, 1], [1.5, 1.45, 1200, 560], [5, 1.45, 1200, 560]] },
  ],
  [ // safety and drill
    { at0: -.45, warm: 1500, ui: 'all', pre: side('', false) + `$('#safety').click()`, app: true, zoom: [[1.6, 1], [3.4, 1.18, 500, 420], [6, 1.18, 500, 420]] },
    { at0: 4.55, warm: 700, pre: `sim.startDrill({size:2,shut:[],guide:false});for(let i=0;i<20*20;i++)sim.step(1/20)`, cam: { orb: [[0, { x: 54.5, z: -9, az: -.75, el: .44, d: 21 }], [1, { x: 55.5, z: -9, az: -.45, el: .4, d: 17 }]] } },
    { at0: 7.9, warm: 700, ui: 'all', pre: side('drill') + `$('#dstart').click();$('#dskip').click();`, app: true, at: [[0, `$('#dlanes').scrollIntoView({block:'end'})`]], zoom: [[0, 1], [1.2, 1.35, 1200, 420], [4, 1.35, 1200, 420]] },
  ],
  [ // better plans
    { at0: -.45, warm: 700, ui: 'all', pre: side('', false) + `$('#bestplan').click();$('#frun').click();await F.wait(()=>twin.panel.whatif.finder.result&&!twin.panel.whatif.finder.running,170000)`, zoom: [[.8, 1], [4.4, 1.05, 900, 300]] },
    { at0: 4.45, warm: 700, ui: 'all', pre: side('', false) + `$('#plans').click();$('#wrun').click();await F.wait(()=>!$('#wrun').disabled&&twin.panel.whatif.result,150000)`, zoom: [[0, 1], [4, 1.05, 1000, 300]] },
  ],
  [ // team, storage, layout
    { at0: -.45, warm: 700, ui: 'all', pre: side('', false) + `$('#staffing').click();$('#bfind').click();await F.wait(()=>!twin.panel.better.busy&&twin.panel.better.team,170000);$('#better').scrollTop=9999`, zoom: [[0, 1], [3.6, 1.12, 560, 420]] },
    { at0: 3.15, warm: 800, ui: 'legend', pre: `twin.option('color','activity')`, cam: { orb: [[0, { x: 13, z: -25, az: .52, el: .62, d: 62 }], [1, { x: 13, z: -25, az: .42, el: .6, d: 56 }]] } },
    { at0: 4.75, warm: 700, ui: 'all', pre: side('', false) + `$('#storing').click()`, zoom: [[0, 1], [2, 1.08, 560, 420]] },
    { at0: 6.25, warm: 700, ui: 'all', pre: side('', false) + `$('#relayout').click()`, zoom: [[0, 1], [1.2, 1.3, 300, 340], [5, 1.3, 300, 340]], cursor: [[0, [560, 300]], [.9, 'F.row'], [2.2, 'F.row'], [2.9, '#btestlay'], [4.6, '#btestlay']], clicks: [.95], drag: [1.0, 2.15, 0, 3.4] },
  ],
  [ // returns
    { at0: -.45, warm: 900, cam: { orb: [[0, { x: 51.6, z: -18.2, az: -.5, el: .42, d: 16 }], [1, { x: 51.8, z: -18.2, az: -.12, el: .44, d: 13 }]] } },
    { at0: 3.0, warm: 1000, ui: 'all', pre: side('back'), cam: { orb: [[0, { x: 52.4, z: -18.2, az: .3, el: .52, d: 16.5 }], [1, { x: 51.8, z: -18.0, az: .1, el: .5, d: 13.5 }]] } },
  ],
  [ // cost, carbon, breakdowns
    { at0: -.45, warm: 1100, ui: 'all', pre: side('') + `$('#cost').click()`, cam: over({ az: .4, el: .7, d: 118 }, { az: .32, el: .7, d: 110 }), zoom: [[.1, 1], [1.4, 1.5, 1200, 170], [5, 1.5, 1200, 170]] },
    { at0: 2.35, warm: 1100, ui: 'all', pre: side('', false) + `$('#carbon').click()`, zoom: [[0, 1], [2.6, 1.12, 500, 250]] },
    { at0: 4.3, warm: 1100, ui: 'all', pre: side('', false) + `$('#upkeeping').click()`, zoom: [[0, 1], [4, 1.14, 500, 250]] },
  ],
  [ // your own data, and the end
    { at0: -.45, warm: 700, ui: 'all', pre: side('', false) + `$('#own').click()`, zoom: [[.6, 1], [6, 1.14, 400, 300]], cursor: [[1, [760, 520]], [3.7, 'F.choose'], [4.6, 'F.choose'], [5.6, '#dlink,#data input'], [7, '#dlink,#data input']] },
    { at0: 6.45, warm: 2600, ui: 'all', pre: side('', false) + `$('#rep').click()`, zoom: [[0, 1], [3, 1.1, 640, 250]], cursor: [[.2, [800, 520]], [1.6, 'F.pdf'], [4, 'F.pdf']], clicks: [1.9] },
    { at0: 9.35, warm: 910, night: 1.0, cam: { orb: [[0, { x: 8, z: 4, az: .62, el: .46, d: 88 }], [1, { x: 8, z: 4, az: .2, el: .42, d: 70 }]] }, title: ['Halden warehouse', 'Digital twin demo, sample data', 5.0] },
  ],
];
let t = LEAD; export const START = VOICE.map(d => { const a = t; t += d + GAP; return a; });
export const CLIPS = STOPS.flatMap((L, i) => L.map((c, k) => ({ ...c, id: NAMES[i] + 'abcdef'[k], from: START[i] + c.at0 })));
CLIPS.forEach((c, i) => { c.end = CLIPS[i + 1]?.from ?? START.at(-1) + VOICE.at(-1) + TAIL; c.dur = c.end - c.from; c.u0 = Math.min(c.at0, 0); }); // u0: where the clip's own clock starts. Only a line's first clip starts before the voice.
export const DUR = CLIPS.at(-1).end;
