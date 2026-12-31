/* Windward: missions, cameras, menus and the main loop. */
{
const $ = i => document.getElementById(i), q = new URLSearchParams(location.search);
const store = (() => { let d = {}; try { d = JSON.parse(localStorage.getItem('windward') || '{}'); } catch (e) {} return { d, save() { try { localStorage.setItem('windward', JSON.stringify(d)); } catch (e) {} } }; })();
const S = Object.assign({ mission: 0, plane: 0, port: 0, time: 1, wx: 0, assist: true, invert: false, sound: true, best: {} }, store.d); store.d = S;
const save = () => { try { localStorage.setItem('windward', JSON.stringify(S)); } catch (e) {} };
const MISSIONS = [
  { id: 'free', name: 'Free flight', text: 'Take off from any of four airfields and go where you like. Every landing is scored.' },
  { id: 'school', name: 'Flying lesson', text: 'Your first flight, one step at a time: take off, climb, turn and land.', plane: 0, port: 0 },
  { id: 'land', name: 'Landing challenge', text: 'You are three miles out with the runway ahead. Touch down softly, on the centreline, in the marked zone.' },
  { id: 'sprint', name: 'Harbor sprint', text: 'Race the clock through fourteen rings around Harbor Field.', port: 0, rings: 1 },
  { id: 'valley', name: 'Mountain run', text: 'Low and fast through the high country in the jet.', plane: 2, port: 0, rings: 1 },
];
const RINGS = {
  sprint: { r: 42, start: [0, 1900, 0], pts: [[0, 700, 80], [0, -1100, 90], [-500, -2700, 110], [200, -4100, 110], [1700, -4700, 110], [3100, -4000, 120], [3600, -2500, 110], [2900, -1100, 100], [2500, 500, 90], [1800, 1900, 60], [400, 2800, 45], [-1200, 2500, 45], [-1700, 1100, 60], [-900, -300, 80]] },
  valley: { r: 95, start: [-2600, -2600, 10], pts: [[-1900, -5200, 170], [-700, -7400, 170], [1200, -9100, 170], [3400, -10300, 170], [5700, -12000, 180], [8200, -12600, 180], [10500, -12000, 180], [12000, -10100, 180], [12100, -7800, 180], [10700, -5900, 180], [8400, -5000, 180], [5900, -5000, 170], [3600, -5500, 170], [1600, -5500, 170], [-300, -4600, 170]] }
};
const canvas = $('view'), rnd = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
rnd.toneMapping = THREE.ACESFilmicToneMapping; rnd.shadowMap.enabled = true; rnd.shadowMap.type = THREE.PCFSoftShadowMap; rnd.autoClear = false;
const scene = new THREE.Scene(), inside = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .5, 90000), cam2 = new THREE.PerspectiveCamera(62, 1, .02, 12);
const cSun = new THREE.DirectionalLight(0xffffff, 2), cHemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); inside.add(cSun, cHemi);
const world = new World(scene, rnd), input = new Input(), snd = new Sound(); input.invert = S.invert; snd.on = S.sound;
let ac, model, cock, mode = 'load', view = 0, t = 0, run = {}, holder = new THREE.Group(), hudOn = true, pr = Math.min(devicePixelRatio || 1, 2), prMax = pr, screenStack = [], last = 0, fAvg = 16, demo = 0;
scene.add(holder); const prev = new THREE.Vector3(), ctl0 = { pitch: 0, roll: 0, yaw: 0, brake: 1 };
const VIEWS = ['Cockpit', 'Chase', 'Wing', 'Fly-by'];

/* particles: smoke, spray, fire, tyre puffs */
const FX = (() => {
  const N = 900, P = new Float32Array(N * 3).fill(-9999), C = new Float32Array(N * 4), Z = new Float32Array(N), V = [], g = new THREE.BufferGeometry(); for (let i = 0; i < N; i++) V.push({ l: 0, m: 1, x: 0, y: 0, z: 0, g: 0, s0: 1, s1: 1, a: 1 });
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); g.setAttribute('aS', new THREE.BufferAttribute(Z, 1)); const u = { uH: { value: 800 } };
  const m = rawMat('attribute vec4 aC; attribute float aS; uniform float uH; varying vec4 vC; varying vec3 vWP; void main(){ vC=aC; vWP=position; vec4 p=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(aS*uH/max(.1,-p.z),240.); }', 'varying vec4 vC; varying vec3 vWP; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float n=texture2D(uNoise,gl_PointCoord*.35+vC.r*7.+floor(vWP.xz*.1)*.13).r; float a=smoothstep(1.,.1,r+(n-.5)*.8)*vC.a; if(a<.01) discard; gl_FragColor=vec4(haze(vC.rgb,vWP),a);' + OUT + '}', { uniforms: u, opts: { transparent: true, depthWrite: false } });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; let k = 0;
  return { o, u, add(p, v, c, life, s0, s1, a = .7, gr = 0) { const q = V[k]; P.set([p.x, p.y, p.z], k * 3); C.set([c[0], c[1], c[2], a], k * 4); Object.assign(q, { l: life, m: life, x: v[0], y: v[1], z: v[2], g: gr, s0, s1, a }); k = (k + 1) % N; },
    up(dt) { for (let i = 0; i < N; i++) { const q = V[i]; if (q.l <= 0) continue; q.l -= dt; if (q.l <= 0) { P[i * 3 + 1] = -9999; Z[i] = 0; continue; } q.y -= q.g * dt; P[i * 3] += q.x * dt; P[i * 3 + 1] += q.y * dt; P[i * 3 + 2] += q.z * dt; const f = 1 - q.l / q.m; Z[i] = lerp(q.s0, q.s1, Math.sqrt(f)); C[i * 4 + 3] = q.a * (1 - f) * Math.min(1, f * 12 + .2); } for (const k of ['position', 'aC', 'aS']) g.attributes[k].needsUpdate = true; },
    clear() { for (const q of V) q.l = .0001; } };
})(); scene.add(FX.o);

/* rings */
const ringGeo = new THREE.TorusGeometry(1, .035, 12, 64), ringMat = [0xff6a1a, 0xffffff, 0x9fdcff].map((c, i) => hazed(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: [1, .55, .3][i] })));
function makeRings(def) {
  const p = def.pts.map(a => new THREE.Vector3(a[0], Math.max(terrainHeight(a[0], a[1]), 0) + a[2], a[1]));
  for (let pass = 0; pass < 4; pass++) for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], d = Math.hypot(a.x - b.x, a.z - b.z); for (let k = 1; k < 12; k++) { const u = k / 12, h = terrainHeight(lerp(a.x, b.x, u), lerp(a.z, b.z, u)) + def.r + 25 - lerp(a.y, b.y, u); if (h > 0) { a.y += h * (1 - u) * 1.4; b.y += h * u * 1.4; } } const mx = d * .13; if (a.y < b.y - mx) a.y = b.y - mx; if (b.y < a.y - mx) b.y = a.y - mx; }
  return p.map((v, i) => { const n = new THREE.Vector3().subVectors(p[Math.min(p.length - 1, i + 1)], p[Math.max(0, i - 1)]).normalize(), m = new THREE.Mesh(ringGeo, ringMat[2]); m.position.copy(v); m.scale.setScalar(def.r); m.lookAt(v.clone().add(n)); m.renderOrder = 5; scene.add(m); return { p: v, n, m, r: def.r }; });
}

/* ---------- setting up a flight ---------- */
const planes = {}, cocks = {};
function setPlane(i) {
  const s = PLANES[i]; if (ac && ac.s === s) return; holder.clear(); inside.children.filter(o => o.isGroup).forEach(o => inside.remove(o));
  model = planes[i] || (planes[i] = buildPlane(s)); holder.add(model.root); cock = cocks[i] || (cocks[i] = new Cockpit(s, world)); inside.add(cock.root);
  if (model.disc && !cock.disc) { cock.disc = new THREE.Mesh(model.disc.geometry, model.disc.material); cock.disc.position.set(s.id === 'trainer' ? .28 : 0, -.55, -2.9); cock.root.add(cock.disc); }
  ac = new Aircraft(s, world.env); for (const m of model.mats) { m.envMap = world.envTex; m.needsUpdate = true; } inside.environment = world.envTex;
}
function onRunway(p) { const d = p.len / 2 - 45, y = p.elev + (-ac.s.gear[0][1]) - .05; ac.reset(p.x - p.dx * d, y, p.z - p.dz * d, p.h, 0); ac.gearP = ac.gearT = 1; }
function onFinal(p, dist) { const d = p.len / 2 - 250 + dist, v = ac.s.vApp / KT * 1.08, g = 3.1 * D2R; ac.reset(p.x - p.dx * d, p.elev + Math.tan(g) * dist + 3, p.z - p.dz * d, p.h, v, -g); ac.thr = ac.eng = ac.s.jet ? .3 : .42; ac.gearP = ac.gearT = 1; ac.flapT = ac.flaps = .33; }
function begin() {
  const m = MISSIONS[S.mission]; for (const r of run.rings || []) scene.remove(r.m);
  setPlane(m.plane ?? S.plane); const port = AIRPORTS[m.port ?? S.port]; run = { m, port, t: 0, score: 0, stage: 0, air: false, landings: 0, called: 9999, over: false }; FX.clear();
  if (m.id === 'land') onFinal(port, 5200); else if (m.rings) { const d = RINGS[m.id]; run.rings = makeRings(d); run.next = 0; const f = run.rings[0].p, h = Math.atan2(f.x - d.start[0], -(f.z - d.start[1])); ac.reset(d.start[0], Math.max(f.y, terrainHeight(d.start[0], d.start[1]) + 100), d.start[1], h, ac.s.jet ? 170 : ac.s.id === 'stunt' ? 72 : 55); ac.thr = ac.eng = .85; ac.gearP = ac.gearT = 0; if (!ac.s.retract) ac.gearP = ac.gearT = 1; } else onRunway(port);
  ac.derive(); prev.copy(ac.pos); world.setConditions(TIMES[S.time], WEATHER[S.wx]); applyLight(); camReset(); mode = 'fly'; show(null); $('hud').hidden = $('touch').hidden = false; $('tgear').hidden = !ac.s.retract; $('coach').hidden = m.id !== 'school'; demo = 0;
  if (m.id === 'school') coach(); if (m.rings) toast('Go', 'Fly through the orange ring'); else if (m.id === 'land') toast(port.name, `Runway ${port.num[0]}. Aim for ${ac.s.vApp} knots`); else if (m.id === 'free') toast(port.name, `Full power, then pull back at ${ac.s.vr} knots`);
}
function applyLight() { const T = TIMES[S.time]; rnd.toneMappingExposure = { dawn: .92, day: .82, sunset: .9, night: 1.5 }[T.id]; cSun.color.copy(world.sun.color); cSun.intensity = world.sun.intensity * .8; cSun.position.copy(U.uSun.value); cHemi.color.copy(world.hemi.color); cHemi.groundColor.copy(world.hemi.groundColor); cHemi.intensity = world.hemi.intensity * .7; for (const k in planes) for (const m of planes[k].mats) m.envMap = world.envTex; inside.environment = world.envTex; }

/* ---------- on-screen messages ---------- */
let toastT = 0; const toast = (a, b = '', s = 3.6) => { const e = $('toast'); e.textContent = a; if (b) { const k = document.createElement('small'); k.textContent = b; e.append(k); } e.classList.add('on'); toastT = s; };
const KEYS = { pad: { thr: 'R2', cut: 'L2', stick: 'left stick', rud: 'L1 and R1', view: '△', flap: 'D-pad down', brake: '×', ok: '×', gear: '○' }, keys: { thr: 'Shift', cut: 'Ctrl', stick: 'arrow keys', rud: 'Q and E', view: 'C', flap: 'F', brake: 'Space', ok: 'Enter', gear: 'G' }, touch: { thr: 'Power slider', cut: 'Power slider', stick: 'stick', rud: 'stick', view: 'View', flap: 'Flaps +', brake: 'Brake', ok: 'Brake', gear: 'Gear' } };
const LESSON = [
  [k => `Use [${k.thr}] for full power and let her roll.`, a => a.thr > .95 && a.ias * KT > 25],
  [k => `Keep straight with [${k.rud}]. At 55 knots, ease back on the [${k.stick}].`, a => a.airT > 1 && a.agl > 12],
  [k => `You're flying. Let go of the stick and she holds her path. Climb through 700 feet.`, a => a.pos.y * FT > 740],
  [k => `Push the [${k.stick}] gently left or right to bank, then let go. Turn until you head south, 180°.`, a => Math.abs(a.hdg / D2R - 180) < 18],
  [k => `Lovely. Press [${k.view}] to look from outside.`, () => run.viewed],
  [k => `Now the landing. Press [${k.ok}] and we'll set you up on final approach.`, () => input.hit.cross],
  [k => `Lower flaps with [${k.flap}] and aim for 65 knots. Two white and two red lights beside the runway means you're on the right slope.`, a => a.agl < 14 && a.airT > 3],
  [k => `Use [${k.cut}] to cut power, and raise the nose just a touch. Let her settle.`, a => a.wheels > 0],
  [k => `Down. Hold [${k.brake}] to brake to a stop.`, a => a.gs < 1.5],
];
function coach() { const e = $('coach'), k = KEYS[input.last], s = LESSON[run.stage]; if (!s) return; e.textContent = ''; s[0](k).split(/\[(.*?)\]/).forEach((p, i) => { if (i % 2) { const b = document.createElement('kbd'); b.textContent = p; e.append(b); } else e.append(p); }); run.coachFor = input.last; }

/* ---------- screens and menu navigation ---------- */
let cur = null, focus = null;
function show(id) { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; cur = id; focus = null; if (id) setFocus(id === 'menu' ? $('fly') : $(id).querySelector('[data-nav]')); else canvas.focus({ preventScroll: true }); if (id === 'padscreen') padInfo(); }
function setFocus(e) { if (focus) focus.classList.remove('on'); focus = e; if (e) { if (input.last !== 'touch') e.classList.add('on'); e.scrollIntoView({ block: 'nearest' }); } }
function open(id) { screenStack.push([cur, mode]); mode = mode === 'fly' ? 'pause' : mode; show(id); } function back() { const s = screenStack.pop(); if (!s) return; show(s[0]); mode = s[1]; }
const ROWS = [
  { k: 'mission', l: 'Flight', v: MISSIONS }, { k: 'plane', l: 'Aircraft', v: PLANES }, { k: 'port', l: 'Airfield', v: AIRPORTS }, { k: 'time', l: 'Time of day', v: TIMES }, { k: 'wx', l: 'Weather', v: WEATHER },
  { k: 'assist', l: 'Handling', v: [{ name: 'Assisted' }, { name: 'Realistic' }], get: () => S.assist ? 0 : 1, set: i => S.assist = !i },
];
ROWS.forEach((r, i) => { const d = document.createElement('div'); d.className = 'row'; d.dataset.nav = ''; d.innerHTML = '<button aria-label="Previous">‹</button><span><small></small><b></b></span><button aria-label="Next">›</button>'; d.querySelector('small').textContent = r.l; const b = d.querySelectorAll('button'); b.forEach(x => x.tabIndex = -1); b[0].onclick = () => change(i, -1); b[1].onclick = () => change(i, 1); d.querySelector('span').onclick = () => change(i, 1); r.e = d; $('rows').append(d); });
function change(i, d) { const r = ROWS[i], n = r.v.length, m = MISSIONS[S.mission]; if ((r.k === 'plane' && m.plane !== undefined) || (r.k === 'port' && m.port !== undefined)) return; const c = r.get ? r.get() : S[r.k], v = (c + d + n) % n; r.set ? r.set(v) : S[r.k] = v; snd.ui(); save(); drawMenu(); if (r.k !== 'assist') park(); }
function drawMenu() { const m = MISSIONS[S.mission]; ROWS.forEach(r => { const f = m[r.k], v = f !== undefined && (r.k === 'plane' || r.k === 'port') ? f : r.get ? r.get() : S[r.k]; r.e.querySelector('b').textContent = r.v[v].name; r.e.style.opacity = f !== undefined && (r.k === 'plane' || r.k === 'port') ? .5 : 1; }); const b = S.best[m.id]; $('mdesc').textContent = focus === ROWS[1].e ? PLANES[m.plane ?? S.plane].blurb : m.text + (b ? ` Best: ${m.rings ? clock(b) : b + ' points'}.` : ''); }
const clock = s => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0');
function park() { const m = MISSIONS[S.mission]; setPlane(m.plane ?? S.plane); const p = AIRPORTS[m.port ?? S.port]; onRunway(p); ac.derive(); world.setConditions(TIMES[S.time], WEATHER[S.wx]); applyLight(); }
function menu() { for (const r of run.rings || []) scene.remove(r.m); run = {}; screenStack = []; mode = 'menu'; $('hud').hidden = $('touch').hidden = true; park(); show('menu'); drawMenu(); }
function pause() { if (mode !== 'fly') return; open('pause'); setLabels(); }
const setLabels = () => { $('invv').textContent = S.invert ? 'On' : 'Off'; $('sndv').textContent = S.sound ? 'On' : 'Off'; $('asv').textContent = S.assist ? 'Assisted' : 'Realistic'; };
const ACT = { resume: back, restart() { screenStack = []; begin(); }, controls: () => open('padscreen'), invert() { S.invert = input.invert = !S.invert; setLabels(); save(); }, assist() { S.assist = !S.assist; setLabels(); save(); }, sound() { S.sound = snd.on = !S.sound; setLabels(); save(); }, menu, back };
document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { snd.start(); snd.ok(); ACT[b.dataset.act](); });
$('fly').onclick = () => { snd.start(); snd.ok(); begin(); }; $('padbtn').onclick = () => open('padscreen');
function nav() {
  if (!cur || mode === 'fly') return; const l = [...$(cur).querySelectorAll('[data-nav]')], i = l.indexOf(focus), n = input.nav, h = input.hit;
  if (n.up || n.down) { setFocus(l[(i + (n.down ? 1 : -1) + l.length) % l.length]); snd.ui(); if (cur === 'menu') drawMenu(); }
  const row = ROWS.findIndex(r => r.e === focus); if (cur === 'menu' && row >= 0) { if (n.left) change(row, -1); if (n.right) change(row, 1); }
  if (h.cross) { if (cur === 'menu' && row >= 0) change(row, 1); else if (focus) focus.click(); } else if (h.options && cur === 'menu') $('fly').click(); else if (h.circle || (h.options && cur !== 'result')) { if (cur !== 'menu' && cur !== 'result') back(); else if (cur === 'result') menu(); }
}
/* ---------- controller screen ---------- */
const DS = { l2: [186, 46, 'Power down', 100, 44], l1: [186, 72, 'Rudder left', 100, 72], r2: [574, 46, 'Power up', 660, 44], r1: [574, 72, 'Rudder right', 660, 72], up: [190, 138], down: [190, 186, 'Flaps', 66, 150], left: [166, 162], right: [214, 162], triangle: [570, 128, 'Change view', 690, 118], circle: [604, 162, 'Landing gear', 690, 158], cross: [570, 196, 'Brakes', 694, 200], square: [536, 162], share: [256, 116, 'Restart', 256, 28], options: [504, 116, 'Pause', 504, 28], pad: [380, 140, 'Hide readouts', 380, 28], l3: [290, 236, 'Fly', 290, 348], r3: [470, 236, 'Look around', 470, 348], ps: [380, 240] };
$('dsb').innerHTML = Object.entries(DS).map(([k, [x, y]]) => k === 'pad' ? `<rect class="k" data-k="pad" x="300" y="98" width="160" height="82" rx="10"/>` : /^[lr][12]$/.test(k) ? `<rect class="k" data-k="${k}" x="${x - 36}" y="${y - (k[1] === '2' ? 13 : 9)}" width="72" height="${k[1] === '2' ? 24 : 17}" rx="8"/>` : /3$/.test(k) ? `<circle class="k" cx="${x}" cy="${y}" r="40"/><circle class="k" data-k="${k}" id="s${k}" cx="${x}" cy="${y}" r="27" style="stroke:#6f7a80"/>` : /share|options/.test(k) ? `<rect class="k" data-k="${k}" x="${x - 8}" y="${y - 14}" width="16" height="28" rx="7"/>` : /up|down|left|right/.test(k) ? `<rect class="k" data-k="${k}" x="${x - 12}" y="${y - 12}" width="24" height="24" rx="5"/>` : `<circle class="k" data-k="${k}" cx="${x}" cy="${y}" r="${k === 'ps' ? 13 : 19}"/>`).join('') + '<path class="g" stroke="#5fd3b0" d="M570 118l9 16h-18z"/><circle class="g" stroke="#ff7a7a" cx="604" cy="162" r="9"/><path class="g" stroke="#8fb4ff" d="M563 189l14 14M577 189l-14 14"/><rect class="g" stroke="#f0a0d8" x="528" y="154" width="16" height="16"/>';
$('dst').innerHTML = Object.entries(DS).filter(e => e[1][2]).map(([k, [x, y, s, tx, ty]]) => { const c = tx < 150 ? 'end' : tx > 620 ? 'start' : 'middle'; return `<text x="${c === 'end' ? tx + 40 : c === 'start' ? tx - 32 : tx}" y="${ty + 6}" text-anchor="${c}">${s}</text>`; }).join('') + '<text x="380" y="384" text-anchor="middle">Square: autopilot. Press the left stick for smoke. D-pad left and right: trim.</text><line x1="256" y1="36" x2="256" y2="98"/><line x1="504" y1="36" x2="504" y2="98"/><line x1="380" y1="36" x2="380" y2="96"/><line x1="290" y1="330" x2="290" y2="278"/><line x1="470" y1="330" x2="470" y2="278"/>';
const padName = () => input.pad ? (/054c|dualshock|wireless controller/i.test(input.pad.id) ? 'PS4 controller' : 'Controller') : '';
function padInfo() { const p = input.pad; document.body.classList.toggle('linked', !!p); $('padstat').textContent = p ? padName() + ' connected' : 'Connect a PS4 controller'; $('padlong').textContent = p ? padName() + ' connected. Try the buttons and sticks: they light up here.' : input.blocked ? 'This browser is not letting the page read controllers. Open the page in its own Safari or Chrome tab, or use touch or the keyboard.' : 'No controller seen yet. Pair it, then press any button on it.'; }
input.onchange = (on) => { padInfo(); if (on) { input.use('pad'); if (mode === 'fly') toast(padName() + ' connected'); snd.ok(); } else if (mode === 'fly') { pause(); $('padlong').textContent = 'Controller disconnected.'; } };
function padLive() { if (cur !== 'padscreen') return; for (const e of $('dsb').querySelectorAll('[data-k]')) e.classList.toggle('d', !!input.now[e.dataset.k]); for (const [k, i] of [['l3', 0], ['r3', 2]]) { const e = $('s' + k); e.setAttribute('cx', DS[k][0] + input.axes[i] * 13); e.setAttribute('cy', DS[k][1] + input.axes[i + 1] * 13); } }

/* ---------- touch ---------- */
{
  const st = $('tstick'), k = st.firstElementChild, th = $('tthr'); addEventListener('pointerdown', e => { snd.start(); if (e.pointerType === 'touch') { input.use('touch'); if (focus) focus.classList.remove('on'); } }, true);
  const drag = (el, f, end) => { el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); f(e); e.preventDefault(); }); el.addEventListener('pointermove', e => { if (el.hasPointerCapture(e.pointerId)) f(e); }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, end); };
  drag(st, e => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const m = Math.max(1, Math.hypot(x, y)); x /= m; y /= m; input.touch.x = x; input.touch.y = y; k.style.transform = `translate(${x * 60}px,${y * 60}px)`; }, () => { input.touch.x = input.touch.y = 0; k.style.transform = ''; });
  drag(th, e => { const r = th.getBoundingClientRect(); if (ac) ac.thr = clamp(1 - (e.clientY - r.top - 8) / (r.height - 16), 0, 1); }, () => {});
  for (const b of $('tbtn').children) { b.onpointerdown = e => { input.touch.btn.add(b.dataset.b); e.preventDefault(); }; b.onpointerup = b.onpointercancel = b.onpointerleave = () => setTimeout(() => input.touch.btn.delete(b.dataset.b), 40); }
  let lk = null; canvas.addEventListener('pointerdown', e => { lk = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', e => { if (lk) input.touch.look = [clamp((e.clientX - lk[0]) / 160, -1, 1), clamp((e.clientY - lk[1]) / 160, -1, 1)]; }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { lk = null; input.touch.look = [0, 0]; });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (snd.c) snd.c.suspend(); } else if (snd.c) snd.c.resume(); });

/* ---------- cameras ---------- */
const cs = { dir: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0), lx: 0, ly: 0, fly: new THREE.Vector3(), flyT: 0, shake: 0, g: 0 }, v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
function camReset() { cs.dir.copy(ac.fwd); cs.lx = cs.ly = 0; cs.flyT = 0; cs.shake = 0; }
function camera(dt, c) {
  const k = 1 - Math.exp(-dt * 7); cs.lx += (c.lx - cs.lx) * k; cs.ly += (c.ly - cs.ly) * k; cs.shake = Math.max(0, cs.shake - dt * 2.2);
  const rough = (ac.wheels ? Math.min(1, ac.gs / 45) * (onPaved(ac.pos.x, ac.pos.z) ? .16 : .7) : world.env.turb * .22 + (ac.stalled ? .5 : 0)) + cs.shake * 4, j = () => (Math.random() - .5) * rough * .012;
  const vw = mode === 'menu' ? 9 : ac.crashed && view === 0 ? 1 : view; let fov = 60, near = 1;
  if (vw === 0) {
    const s = ac.s, yaw = -cs.lx * 2.3, pit = -cs.ly * .95; e1.set((s.jet ? -.05 : -.15) + pit, yaw, 0, 'YXZ'); q1.setFromEuler(e1); cam.quaternion.copy(ac.q).multiply(q1);
    cs.g += ((ac.nz - 1) * .008 - cs.g) * Math.min(1, dt * 5); v1.set(j(), -clamp(cs.g, -.04, .04) + j(), 0); cam2.position.copy(v1).applyQuaternion(ac.q); v2.fromArray(s.eye).add(v1).applyQuaternion(ac.q).add(ac.pos); cam.position.copy(v2); cam2.quaternion.copy(cam.quaternion); fov = 66; near = .5; cock.root.quaternion.copy(ac.q);
  } else if (vw === 1 || ac.crashed) {
    const L = ac.s.jet ? 17 : ac.s.id === 'stunt' ? 11.5 : 13; if (!ac.crashed) { v1.copy(ac.vel.lengthSq() > 25 ? ac.vel : ac.fwd).normalize().lerp(ac.fwd, .5).normalize(); cs.dir.lerp(v1, 1 - Math.exp(-dt * 4.5)).normalize(); }
    const h = Math.atan2(cs.dir.x, -cs.dir.z) + cs.lx * 3, p = clamp(-Math.asin(clamp(cs.dir.y, -1, 1)) * .85 + .16 + cs.ly * 1.1, -1.35, 1.45), D = L * (1 + clamp(ac.eng, 0, 1) * .06); v1.set(-Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p)); cam.position.copy(ac.pos).addScaledVector(v1, D); cam.position.x += j() * 6; cam.position.y += j() * 6;
    const g = Math.max(terrainHeight(cam.position.x, cam.position.z), 0) + 1.2; if (cam.position.y < g) cam.position.y = g; cam.up.set(0, 1, 0); cam.lookAt(v2.copy(ac.pos).addScaledVector(v1, -L * .7).addScaledVector(cam.up, 1.1)); fov = 58 + clamp(ac.V / 12, 0, 12);
  } else if (vw === 2) { v1.set(ac.s.b * .62, 1.6, ac.s.jet ? 6 : 4.4).applyQuaternion(ac.q); cam.position.copy(ac.pos).add(v1); cam.up.copy(ac.up); v2.set(-3 + cs.lx * 14, -.2 - cs.ly * 6, -9).applyQuaternion(ac.q).add(ac.pos); cam.lookAt(v2); cam.up.set(0, 1, 0); near = .5; }
  else if (vw === 3) { cs.flyT -= dt; if (cs.flyT <= 0 || cs.fly.distanceTo(ac.pos) > Math.max(260, ac.V * 5)) { cs.flyT = 9; v1.copy(ac.vel).setLength(clamp(ac.V * 2.6, 26, 420)); cs.fly.copy(ac.pos).add(v1); cs.fly.x += (Math.random() < .5 ? 1 : -1) * 22; cs.fly.y = Math.max(cs.fly.y - 6, Math.max(terrainHeight(cs.fly.x, cs.fly.z), 0) + 2.5); } cam.position.copy(cs.fly); cam.lookAt(ac.pos); fov = clamp(1500 / Math.max(30, cs.fly.distanceTo(ac.pos)), 9, 55); }
  else { demo += dt; const a = ac.hdg + .78 + Math.sin(demo * .11) * .4, L = ac.s.jet ? 15 : 10.5; cam.position.set(ac.pos.x + Math.sin(a) * L, ac.pos.y + 1.1 + Math.sin(demo * .17) * .5, ac.pos.z - Math.cos(a) * L); cam.lookAt(ac.pos.x, ac.pos.y + .35, ac.pos.z); fov = 44; }
  const W = innerWidth, H = innerHeight; if (mode === 'menu' && W > 760) cam.setViewOffset(W, H, -200, 0, W, H); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
  const pf = W < H ? 1.25 : 1; cam.fov = Math.min(95, fov * pf); cam.near = near; cam.aspect = cam2.aspect = W / H; cam2.fov = cam.fov; cam.updateProjectionMatrix(); cam2.updateProjectionMatrix();
  model.body.visible = vw !== 0; if (model.canopy) model.canopy.visible = true; return vw === 0;
}
/* ---------- HUD ---------- */
const mini = $('mini').getContext('2d'); let hudT = 0;
function hud(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  hudT -= dt; const a = ac; marker(); if (hudT > 0) return; hudT = .1; $('strip').style.display = hudOn ? '' : 'none'; $('mini').style.display = hudOn && view !== 0 ? '' : 'none';
  const it = [[Math.round(a.ias * KT), 'knots', a.stalled], [Math.round(a.pos.y * FT).toLocaleString('en-US'), 'feet'], [String(Math.round(a.hdg / D2R) % 360).padStart(3, '0') + '°', 'heading'], [(a.vel.y >= 0 ? '+' : '−') + Math.abs(Math.round(a.vel.y * FT * 6) * 10), 'ft/min', false, 1], [Math.round(a.thr * 100) + '%', 'power', a.s.jet && a.eng > .93], [Math.round(a.flapT * 30) + '°', 'flaps', false, 1]]; if (a.s.retract) it.push([a.gearP > .95 ? 'Down' : a.gearP < .05 ? 'Up' : '…', 'gear', false, 1]); if (a.ap) it.push(['On', 'autopilot', true, 1]); if (run.rings) it.unshift([clock(run.t), `ring ${Math.min(run.next + 1, run.rings.length)} of ${run.rings.length}`]); else if (run.landings) it.unshift([run.score, 'score', false, 1]);
  $('strip').innerHTML = it.map(i => `<div class="${i[2] ? 'hi ' : ''}${i[3] ? 'x' : ''}"><b>${i[0]}</b>${i[1]}</div>`).join(''); $('tthr').firstElementChild.style.height = a.thr * 100 + '%';
  a.warn = a.stalled && a.agl > 8 ? 'STALL' : a.agl < 220 && a.vel.y < -8 && a.agl / -a.vel.y < 5 ? 'PULL UP' : ''; $('warn').style.display = a.warn && !a.crashed ? 'block' : 'none'; $('warn').textContent = a.warn === 'STALL' ? 'Stall: lower the nose' : 'Pull up'; if (a.warn === 'PULL UP' && !a.crashed) snd.say('Pull up');
  if (run.m.id === 'school' && run.coachFor !== input.last) coach();
  if (hudOn && view !== 0) { const g = mini, sc = 320 / 9000, k = world.mapE * sc; g.save(); g.fillStyle = '#184a6c'; g.fillRect(0, 0, 320, 320); g.translate(160, 160); g.rotate(-a.hdg); g.drawImage(world.mapImg, -(a.pos.x + world.mapE / 2) * sc, -(a.pos.z + world.mapE / 2) * sc, k, k); for (const p of AIRPORTS) { g.save(); g.translate((p.x - a.pos.x) * sc, (p.z - a.pos.z) * sc); g.rotate(p.h); g.fillStyle = '#fff'; g.fillRect(-3.5, -p.len * sc / 2, 7, p.len * sc); g.restore(); } if (run.rings) run.rings.forEach((r, i) => { if (i < run.next) return; g.fillStyle = i === run.next ? '#ff6a1a' : '#fff'; g.beginPath(); g.arc((r.p.x - a.pos.x) * sc, (r.p.z - a.pos.z) * sc, i === run.next ? 9 : 5, 0, 7); g.fill(); }); g.restore(); g.fillStyle = '#fff'; g.strokeStyle = '#0c2a33'; g.lineWidth = 4; g.beginPath(); g.moveTo(160, 142); g.lineTo(173, 176); g.lineTo(160, 168); g.lineTo(147, 176); g.closePath(); g.stroke(); g.fill(); }
}
function marker() {
  const m = $('mark'); let p = null, s = ''; if (run.rings && run.next < run.rings.length) { p = run.rings[run.next].p; s = Math.round(p.distanceTo(ac.pos) / 10) * 10 + ' m'; } else if (!ac.wheels && ac.agl > 30 && hudOn) { const [a, d] = run.m.id === 'free' ? nearestAirport(ac.pos.x, ac.pos.z) : [run.port, Math.hypot(run.port.x - ac.pos.x, run.port.z - ac.pos.z)]; if (d > 900) { p = v1.set(a.x, a.elev + 40, a.z); s = a.id + ' ' + (d / 1852).toFixed(1) + ' nm'; } }
  if (!p || ac.crashed || !hudOn) { m.style.display = 'none'; return; } v2.copy(p).applyMatrix4(cam.matrixWorldInverse); const beh = v2.z > 0; v2.applyMatrix4(cam.projectionMatrix); let x = v2.x, y = v2.y; const off = beh || Math.abs(x) > .93 || Math.abs(y) > .8; if (off) { if (beh) { x = -x; y = -y; } const k = Math.max(Math.abs(x) / .9, Math.abs(y) / .62, .001); x /= k; y /= k; if (view === 0) y = Math.max(y, .12); m.firstElementChild.style.transform = `rotate(${Math.atan2(x * innerWidth, y * innerHeight)}rad)`; } else m.firstElementChild.style.transform = ''; m.className = off ? 'off' : ''; m.style.display = 'block'; m.style.transform = `translate(${(x * .5 + .5) * innerWidth}px,${(.5 - y * .5) * innerHeight}px)`; m.lastElementChild.textContent = s;
}
/* ---------- rules ---------- */
function finish(title, text, stats, best) { if (run.over) return; run.over = true; const m = run.m; if (best !== undefined) { const b = S.best[m.id]; if (b === undefined || (m.rings ? best < b : best > b)) { S.best[m.id] = best; if (b !== undefined) text += ' New personal best.'; save(); } } $('rtitle').textContent = title; $('rtext').textContent = text; $('rstats').innerHTML = stats.map(s => `<div><b>${s[0]}</b><span>${s[1]}</span></div>`).join(''); mode = 'result'; screenStack = []; show('result'); }
function gradeLanding(h) {
  const [a, d] = nearestAirport(h.x, h.z), rx = h.x - a.x, rz = h.z - a.z, sgn = Math.cos(ac.hdg - a.h) > 0 ? 1 : -1, al = (rx * a.dx + rz * a.dz) * sgn + a.len / 2, off = Math.abs(-rx * a.dz + rz * a.dx), fpm = Math.round(Math.abs(h.vs) * FT * 60), on = off < a.wid / 2 && al > 0 && al < a.len;
  const p1 = 400 * clamp(1 - (fpm - 70) / 530, 0, 1), p2 = on ? 300 * clamp(1 - off / (a.wid / 2), 0, 1) : 0, p3 = on ? 300 * clamp(1 - Math.max(0, Math.abs(al - 330) - 90) / 600, 0, 1) : 0, pts = Math.round(p1 * (on ? 1 : .4) + p2 + p3);
  return { a, on, fpm, off, al, pts, word: !on ? 'Off-field landing' : fpm < 120 ? 'Butter-smooth landing' : fpm < 260 ? 'Good landing' : fpm < 480 ? 'Firm landing' : 'Hard landing' };
}
const landStats = g => [[g.pts, 'points of 1,000'], [g.fpm, 'ft/min at touchdown'], [g.on ? Math.round(g.off * FT) + ' ft' : 'Off', 'from centreline'], [g.on ? Math.round(g.al) + ' m' : '–', 'past threshold']];
function rules(dt) {
  const a = ac; run.t += dt; if (a.airT > 2) run.air = true;
  if (a.touch) { const h = a.touch, g = gradeLanding(h); a.touch = null; const f = clamp(-h.vs / 4, .15, 1); snd.chirp(); input.rumble(f, .5, 180 + f * 200); cs.shake = f * .6; for (let i = 0; i < 16; i++) FX.add(v1.copy(a.pos).addScaledVector(a.right, (i % 2 ? 1 : -1) * 1.2).setY(a.pos.y - 1), [a.vel.x * .25 + Math.random() * 2, .8 + Math.random(), a.vel.z * .25 + Math.random() * 2], [.75, .75, .75], 1.3, .5, 3.2, .4); if (run.air && !run.graded) { run.graded = g; run.landings++; run.score += g.pts; toast(g.word, `${g.fpm} ft/min, ${g.pts} points`, 5); } }
  if (run.graded && a.airT > 8 && run.m.id !== 'land') run.graded = null;
  if (a.airT > 1.5 && a.vel.y < 0) { const f = a.agl * FT; for (const c of [500, 100, 50, 30, 20, 10]) if (f < c && run.called > c) { run.called = c; if (a.gearP > .5) snd.say(String(c)); break; } } else if (a.agl * FT > 650) run.called = 9999;
  if (run.m.id === 'land' && run.graded && a.gs < 2.5) { const g = run.graded; finish(g.word, g.on ? `${g.a.name}, ${a.s.name}.` : 'You missed the runway, but you walked away.', landStats(g), g.pts); if (g.pts > 600) snd.win(); }
  if (run.m.id === 'school') { const s = LESSON[run.stage]; if (s && s[1](a)) { run.stage++; snd.ok(); if (run.stage === 6) { onFinal(AIRPORTS[0], 3800); a.derive(); prev.copy(a.pos); run.graded = null; run.air = true; camReset(); view = 0; } if (run.stage >= LESSON.length) { const g = run.graded || gradeLanding({ x: a.pos.x, z: a.pos.z, vs: 0 }); snd.win(); finish('Lesson complete', 'You took off, turned and brought her home. Try the landing challenge next.', landStats(g), g.pts); } else coach(); } }
  if (run.rings && run.next < run.rings.length) { const r = run.rings[run.next], d0 = v1.copy(prev).sub(r.p).dot(r.n), d1 = v2.copy(a.pos).sub(r.p).dot(r.n); if (d0 * d1 <= 0 && d0 !== d1) { v1.copy(prev).lerp(a.pos, d0 / (d0 - d1)); if (v1.distanceTo(r.p) < r.r + 4) { run.next++; snd.ring(); input.rumble(.2, .6, 120); if (run.next === run.rings.length) { const tm = Math.round(run.t * 10) / 10; snd.win(); finish('Course complete', `All ${run.rings.length} rings in the ${a.s.name}.`, [[clock(tm), 'your time'], [S.best[run.m.id] ? clock(Math.min(tm, S.best[run.m.id])) : clock(tm), 'best time']], tm); } } } run.rings.forEach((q, i) => { q.m.visible = i >= run.next && i < run.next + 4; q.m.material = ringMat[i === run.next ? 0 : i === run.next + 1 ? 1 : 2]; }); }
  prev.copy(a.pos);
  if (a.crashed && !run.dead) {
    run.dead = 2.6; const w = a.crashed === 'water'; input.rumble(1, 1, 700); cs.shake = 1; w ? snd.splash() : snd.boom(); cs.dir.copy(a.fwd); if (a.crashVel > 0) for (let i = 0; i < 70; i++) { const s = 4 + Math.random() * 14, an = Math.random() * 6.28; if (w) FX.add(a.pos, [Math.cos(an) * s * .5, s * 1.3, Math.sin(an) * s * .5], [.9, .95, 1], 2.4, 1.5, 7, .8, 9.8); else if (a.crashed !== 'hard') { FX.add(a.pos, [Math.cos(an) * s * .7, s * .7, Math.sin(an) * s * .7], [1.9, .5 + Math.random() * .4, .06], .9 + Math.random() * .5, 3, 8, .95, 3); if (i % 2) FX.add(a.pos, [Math.cos(an) * s * .25, 3 + s * .4, Math.sin(an) * s * .25], [.06, .06, .065], 4.5, 4, 18, .8, 0); } } if (a.crashed !== 'hard') holder.visible = w ? false : false;
  }
  if (run.dead && (run.dead -= dt) <= 0) finish({ water: 'Splashdown', ground: 'Crashed', building: 'Hit a building', hard: 'Landing gear collapsed' }[a.crashed], { water: 'You went into the sea.', ground: 'You hit the ground. Watch the altitude and the pull-up warning.', building: 'Give the skyline a bit more room.', hard: 'You came down too fast. Aim for under 300 feet per minute.' }[a.crashed], [[Math.round(a.crashVel * KT), 'knots at impact'], [clock(Math.floor(run.t)), 'flight time']]);
}
function controls(dt) {
  const c = input.flight(), h = input.hit, a = ac; const rate = a.s.jet ? .55 : .6; if (!a.crashed) a.thr = clamp(a.thr + (c.up - c.dn) * rate * dt, 0, 1); if (a.wheels && a.thr === 0 && c.dn > .3) c.brake = Math.max(c.brake, c.dn);
  if (h.triangle) { view = (view + 1) % 4; run.viewed = true; cs.flyT = 0; cs.dir.copy(a.fwd); toast(VIEWS[view] + ' view', '', 1.1); }
  if (h.down || h.up) { const f = clamp(Math.round(a.flapT * 3) + (h.down ? 1 : -1), 0, 3) / 3; if (f !== a.flapT) { a.flapT = f; snd.motor(); toast(`Flaps ${Math.round(f * 30)}°`, '', 1.1); } }
  if (h.circle) { if (a.s.retract) { if (!a.wheels) { a.gearT = a.gearT ? 0 : 1; snd.motor(); toast(a.gearT ? 'Gear down' : 'Gear up', '', 1.1); } } else toast('Fixed landing gear', '', 1.1); }
  if (h.square && !a.wheels) { a.ap = a.ap ? null : { alt: a.pos.y, hdg: a.hdg }; if (!a.ap) { a.bankHold = a.bank; a.gammaHold = 0; } toast(a.ap ? 'Autopilot on' : 'Autopilot off', a.ap ? 'Holding height and heading' : '', 1.6); } if (a.ap && (Math.abs(c.pitch) > .35 || Math.abs(c.roll) > .35 || a.wheels)) { a.ap = null; toast('Autopilot off', '', 1.2); }
  if (input.now.left || input.now.right) a.trim = clamp(a.trim + (input.now.right ? 1 : -1) * dt * .12, -.4, .4); if (h.pad) hudOn = !hudOn; if (h.r3) cs.lx = cs.ly = 0; if (h.share) { ACT.restart(); return null; } if (h.options) { pause(); return null; }
  if (c.smoke && !a.crashed && a.V > 15) { run.sm = (run.sm || 0) + dt; while (run.sm > .03) { run.sm -= .03; FX.add(v1.copy(a.pos).addScaledVector(a.fwd, -5 - Math.random() * a.V * .03), [Math.random() - .5, Math.random() - .5, Math.random() - .5], [1, 1, 1], 7, .9, 7, .75); } }
  return c;
}
/* ---------- loop ---------- */
function resize() { rnd.setPixelRatio(pr); rnd.setSize(innerWidth, innerHeight, false); world.lights.material.uniforms.uPx.value = pr; } addEventListener('resize', () => world.lights && resize());
function adapt(ms) { fAvg = fAvg * .96 + Math.min(ms, 80) * .04; if ((adapt.n = (adapt.n || 0) + 1) < 90) return; if (fAvg > 24 && pr > .75) { pr = Math.max(.75, pr - .2); adapt.n = 0; world.lod = Math.max(1.15, world.lod - .06); resize(); } else if (fAvg < 14 && pr < prMax && adapt.n > 600) { pr = Math.min(prMax, pr + .15); adapt.n = 0; resize(); } }
let ctl = { ...ctl0, lx: 0, ly: 0 };
function frame(now) {
  requestAnimationFrame(frame); tick(Math.min(.05, (now - last) / 1000 || .016), now - last); last = now;
}
function tick(dt, ms) {
  t += dt; input.poll(dt); if (!!input.pad !== document.body.classList.contains('linked')) padInfo(); padLive(); nav();
  let c = null; if (mode === 'fly') { c = controls(dt); if (c) { ctl = c; ac.update(dt, c, S.assist); rules(dt); } } else ctl = { ...ctl0, lx: input.flight().lx, ly: input.flight().ly }; if (mode === 'menu') { ac.eng = .15; ac.derive(); }
  if (mode === 'fly' && !run.dead) holder.visible = true; if (mode === 'menu') holder.visible = true;
  holder.position.copy(ac.pos); holder.quaternion.copy(ac.q); if (mode !== 'pause') { animatePlane(model, ac, dt, t); FX.up(dt); }
  const inCock = camera(mode === 'pause' ? 0 : dt, ctl); cam.updateMatrixWorld(); const w = world.update(mode === 'pause' ? 0 : dt, cam, ac.pos, ms > 26 ? 3 : 5); if (w.thunder) snd.thunder();
  if (mode === 'fly' || mode === 'pause') hud(dt); FX.u.uH.value = innerHeight * pr / (2 * Math.tan(cam.fov * D2R / 2)); snd.update(ac, ac.s.jet, inCock, mode === 'fly', world.wx);
  rnd.clear(); rnd.render(scene, cam); if (inCock) { cock.animate(ac, ctl); if ((tick.k = (tick.k || 0) + 1) % 2 || ms > 1000) cock.draw({ ac, rings: run.rings, next: run.next, brake: ctl.brake }, dt * 2); rnd.clearDepth(); rnd.render(inside, cam2); } if (ms < 200) adapt(ms);
}
async function boot() {
  if (document.fonts && document.fonts.load) await Promise.race([Promise.all([document.fonts.load('700 40px "Barlow Condensed"'), document.fonts.load('600 20px "Barlow Condensed"')]).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  let y = performance.now(); for (const p of world.build()) { $('loadbar').style.width = p * 100 + '%'; if (performance.now() - y > 30) { await new Promise(r => setTimeout(r)); y = performance.now(); } }
  world.setConditions(TIMES[S.time], WEATHER[S.wx]); resize(); menu(); mode = 'load'; cam.position.copy(ac.pos); cam.position.y += 5; let left = 1, n = 0, most = 1;
  while (left && n++ < 400) { left = world.updateTerrain(cam.position, 25); most = Math.max(most, left); $('loadbar').style.width = 80 + 20 * (1 - left / most) + '%'; await new Promise(r => setTimeout(r)); } world.updateTrees(cam.position, 99);
  mode = 'menu'; $('load').hidden = true; padInfo(); last = performance.now(); if (!q.has('step')) requestAnimationFrame(frame);
}
window.sim = { get ac() { return ac; }, get run() { return run; }, get mode() { return mode; }, S, world, input, tick, begin, menu, set view(v) { view = v; }, get view() { return view; }, cam, rnd, open, onFinal, AIRPORTS };
boot().catch(e => { document.querySelector('#load p').textContent = 'Could not start: ' + e.message; console.error(e); });
}
