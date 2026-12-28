import * as THREE from 'three';
import QRCode from 'qrcode';
import { LOCATIONS } from './locations.js';
import { buildWorld, tex } from './world.js';
import { buildPlane } from './plane.js';
import { Post, fx, fxLayer } from './post.js';
import { Flight, ChaseCam } from './flight.js';
import { Sound } from './audio.js';
import { Host, newCode } from './net.js';
const $ = s => document.querySelector(s), body = document.body;
const PRESET = {
  low: { msaa: 0, ssr: 8, shadow: 1024, treeNear: 30, treeMid: 110, treeFar: 3000, terrain: 1.5, ao: false, petals: 1400, max: .75 },
  auto: { msaa: 2, ssr: 14, shadow: 2048, treeNear: 50, treeMid: 180, treeFar: 5200, terrain: 2.0, ao: true, petals: 3200, max: 1 },
  high: { msaa: 4, ssr: 22, shadow: 2048, treeNear: 85, treeMid: 330, treeFar: 9000, terrain: 2.4, ao: true, petals: 5200, max: 1.25 }
};
let q = 'auto'; try { q = localStorage.getItem('sky-q') || 'auto'; } catch { } if (!PRESET[q]) q = 'auto';
const params = new URLSearchParams(location.search); if (PRESET[params.get('q')]) q = params.get('q');

let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: false, powerPreference: 'high-performance' }); } catch { $('#nogl').hidden = false; throw new Error('WebGL2 unavailable'); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(1); renderer.getContext().getExtension('OES_texture_float_linear');
const v3 = () => ({ value: new THREE.Vector3() }), shared = { tSky: { value: null }, sunDir: v3(), sunCol: v3(), ambUp: v3(), ambDn: v3(), uTime: { value: 0 }, night: { value: 0 } };
const cam = new THREE.PerspectiveCamera(60, 16 / 9, .8, 24000), chase = new ChaseCam(cam), sound = new Sound(), input = { r: 0, p: 0 }, keys = new Set();
let post, world, flight, plane, state = 'menu', time = 0, fade = 0, fadeTo = 0, scale = .85, muted = false, phone = false, crashT = 0, busy = false, burst;

// ---------- picture size: follows the window, and drops resolution before it drops frames
function resize() { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2), cap = Math.min(dpr * PRESET[q].max, Math.sqrt(2560 * 1440 / (w * h))); renderer.setSize(Math.round(w * cap), Math.round(h * cap), false); const k = cap * scale; post && post.size(Math.max(320, Math.round(w * k)) & ~1, Math.max(180, Math.round(h * k)) & ~1); cam.aspect = w / h; cam.updateProjectionMatrix(); if (world && world.pointScale) world.pointScale.value = post.h / (2 * Math.tan(cam.fov * Math.PI / 360)); }
addEventListener('resize', resize);
let acc = 0, frames = 0, hold = 0; function adapt(ms) { if (params.has('fixed')) return; if (ms > 250) return; acc += ms; if (++frames < 45) return; const a = acc / frames; acc = frames = 0; if (hold-- > 0) return; let s = scale; if (a > 21.5) s *= Math.max(.8, 17.5 / a); else if (a < 17.4 && scale < 1) s *= 1.05; s = Math.min(1, Math.max(.45, s)); if (Math.abs(s - scale) > .02) { if (s > scale) hold = 5; scale = s; resize(); } }

// ---------- menu
const code = newCode(), url = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}c?r=${code}`;
$('#code').textContent = code; $('#url').textContent = url.replace(/^https?:\/\//, '').replace(/\?.*/, ''); QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1b1420', light: '#0000' } }).then(s => $('#qr').innerHTML = s);
const host = new Host(code, { link(ok) { phone = ok; body.classList.toggle('linked', ok); $('#pstate').textContent = ok ? 'Phone connected. Pick a place on this screen.' : 'Scan to use your phone as the controls'; if (!ok) input.r = input.p = 0; $('#lost').hidden = ok || state !== 'fly' || keys.used; if (ok) tell(); }, tilt(r, p) { input.r = Math.max(-1, Math.min(1, r)); input.p = Math.max(-1, Math.min(1, p)); } });
const tell = () => host.send({ t: 'state', s: state, name: world ? LOCATIONS[world.id].name : '' });
document.querySelectorAll('[data-place]').forEach(b => b.addEventListener('click', () => go(b.dataset.place)));
document.querySelectorAll('[name=q]').forEach(r => { r.checked = r.value === q; r.addEventListener('change', () => { q = r.value; try { localStorage.setItem('sky-q', q); } catch { } if (post) { post.dispose(); post = null; } if (world) { world.dispose(); world = null; } }); });
$('#back').addEventListener('click', menu); $('#full').addEventListener('click', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()); $('#mute').addEventListener('click', () => { muted = !muted; $('#mute').textContent = muted ? 'Sound on' : 'Mute'; sound.set(muted ? 0 : 1); });
addEventListener('keydown', e => { if (e.key === 'Escape' && state === 'fly') menu(); if (/^Arrow|^[wasd]$/i.test(e.key)) { keys.add(e.key.toLowerCase()); if (state === 'fly') { keys.used = true; $('#lost').hidden = true; e.preventDefault(); } } }); addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
function menu() { state = 'menu'; body.dataset.state = 'menu'; sound.set(0, .3); fadeTo = 0; tell(); }
async function go(id) {
  if (busy) return; busy = true; state = 'load'; body.dataset.state = 'load'; $('#loadname').textContent = LOCATIONS[id].name; $('#load').style.backgroundImage = `url(assets/ui/${id}.jpg)`; const bar = $('#bar'); bar.style.transform = 'scaleX(0)'; $('#err').hidden = true; tell();
  const snd = sound.start().then(() => sound.place(LOCATIONS[id].sound, LOCATIONS[id].soundGain)).catch(() => { });
  try {
    if (!post) post = new Post(renderer, shared, PRESET[q]);
    if (!plane) plane = await buildPlane();
    if (!world || world.id !== id) { if (world) { world.scene.remove(plane); world.dispose(); world = null; } world = await buildWorld(id, renderer, shared, PRESET[q], p => bar.style.transform = `scaleX(${p * .92})`); }
    const L = LOCATIONS[id], U = post.U, F = post.F, s = (u, a) => u.value.set(...a); s(U.absorb, L.water.absorb); s(U.scatter, L.water.scatter); s(U.fogSun, L.fog.sun); U.fogD.value = L.fog.d; U.fogH.value = L.fog.h; U.mist.value = L.fog.mist; U.mistTop.value = L.fog.top; U.waveAmp.value = L.water.amp; U.foamK.value = L.water.foam; U.deepK.value = L.water.deep; U.causticK.value = L.water.caustic; U.tWaterN = post.mComp.uniforms.tWaterN = { value: world.waterN }; U.tNoise = post.mComp.uniforms.tNoise = { value: world.noise }; s(F.lift, L.look.lift); s(F.gain, L.look.gain); F.exposure.value = L.look.exposure; F.bloomK.value = L.look.bloom; F.sat.value = L.look.sat; F.contrast.value = L.look.contrast;
    world.scene.add(plane); plane.userData.setNight(L.night); plane.userData.trails.forEach(t => { t.reset(); t.mesh.material.uniforms.c.value.setRGB(...(L.night ? [.25, .3, .45] : [1.6, 1.5, 1.45])); world.scene.add(t.mesh); }); burst ||= makeBurst(); world.scene.add(burst.mesh);
    flight = new Flight(world); chase.start(flight); sync(0); resize(); world.update(0, cam, flight.pos); await renderer.compileAsync(world.scene, cam).catch(() => { }); bar.style.transform = 'scaleX(1)'; await Promise.race([snd, new Promise(r => setTimeout(r, 2500))]);
    state = 'fly'; body.dataset.state = 'fly'; fade = 0; fadeTo = 1; keys.used = false; input.r = input.p = 0; $('#lost').hidden = phone; sound.set(muted ? 0 : 1, 1.2); $('#hint').classList.remove('gone'); setTimeout(() => $('#hint').classList.add('gone'), 9000); tell(); hold = 3; acc = frames = 0; host.send({ t: 'center' });
  } catch (e) { console.error(e); $('#err').hidden = false; $('#err').textContent = 'That place did not load. Check your internet connection, then pick it again.'; state = 'menu'; body.dataset.state = 'menu'; if (world && world.id !== id) world = null; }
  busy = false;
}
function sync(dt) { plane.position.copy(flight.pos); plane.quaternion.copy(flight.q); plane.updateMatrixWorld(true); plane.userData.animate(dt, flight, time); }
function makeBurst() { const n = 90, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = Array.from({ length: n }, () => new THREE.Vector3()); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('sd', new THREE.BufferAttribute(Float32Array.from({ length: n }, Math.random), 1)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: 0 }, h: { value: 500 }, l: { value: 1 }, w: { value: 0 } }, vertexShader: 'attribute float sd; uniform float a,h,w; varying float s; void main(){ s=sd; vec4 q=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(h*(w>.5?.45+a*2.6:1.2+a*5.)*(.5+s)/-q.z,2.,260.); }', fragmentShader: 'uniform float a,l,w; varying float s; void main(){ float r=length(gl_PointCoord-.5)*2.; float k=pow(max(1.-r,0.),1.4)*(1.-a); gl_FragColor=vec4(mix(mix(vec3(.62,.58,.54),vec3(3.,1.1,.3),step(.72,s)*(1.-a)),vec3(1.25,1.35,1.4),w)*l,k*mix(.55,.75,w)); }' }); const mesh = fxLayer(new THREE.Points(g, fx(m))); mesh.frustumCulled = false; mesh.visible = false; let t = 9, wet = false; return { mesh, fire(o, night, water) { t = 0; m.uniforms.w.value = water ? 1 : 0; wet = water; mesh.visible = true; m.uniforms.l.value = night ? .25 : 1; for (let i = 0; i < n; i++) { p.set([o.x, o.y, o.z], i * 3); v[i].set(Math.random() - .5, water ? .7 + Math.random() : Math.random() * .9, Math.random() - .5).normalize().multiplyScalar(3 + Math.random() * (water ? 19 : 13)); } }, step(dt) { if (!mesh.visible) return; t += dt; m.uniforms.a.value = Math.min(1, t / 1.6); m.uniforms.h.value = post.h * .87; for (let i = 0; i < n; i++) { p[i * 3] += v[i].x * dt; p[i * 3 + 1] += v[i].y * dt; p[i * 3 + 2] += v[i].z * dt; v[i].multiplyScalar(1 - dt * 1.6); if (wet) { v[i].y -= 13 * dt; if (p[i * 3 + 1] < .2) { p[i * 3 + 1] = .2; v[i].y = 0; } } } g.attributes.position.needsUpdate = true; if (t > 1.6) mesh.visible = false; } }; }
let last = performance.now(), hud = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = now - last; last = now; if (state !== 'fly' || !flight || !post || document.hidden) return; adapt(raw); tick(Math.min(raw / 1000, .05));
}
function tick(dt) {
  time += dt; shared.uTime.value = time; const k = a => a.some(x => keys.has(x)) ? 1 : 0; let I = input; if (keys.used || keys.size) { I = phone ? { ...input } : { r: 0, p: 0 }; const r = k(['arrowright', 'd']) - k(['arrowleft', 'a']), p = k(['arrowdown', 's']) - k(['arrowup', 'w']); if (r) I.r = r * .85; if (p) I.p = p * .8; }
  if (chase.intro > 1.2) I = { r: 0, p: 0 };
  if (flight.step(dt, I) === 'crash') { sound.crash(); burst.fire(flight.pos, world.L.night, world.height(flight.pos.x, flight.pos.z) < 0 && flight.pos.y < 5); plane.visible = false; crashT = 1.9; host.send({ t: 'crash' }); }
  if (crashT > 0) { crashT -= dt; if (crashT < .75) fadeTo = 0; if (crashT <= 0) { flight.respawn(); plane.visible = true; plane.userData.trails.forEach(t => t.reset()); chase.init = false; fadeTo = 1; } }
  fade += Math.sign(fadeTo - fade) * Math.min(Math.abs(fadeTo - fade), dt * 1.6); post.F.fade.value = fade * fade * (3 - 2 * fade);
  sync(dt); chase.update(dt, flight, time, world); const tr = Math.max(0, Math.abs(flight.bank) - .45) * 1.3; plane.userData.trails.forEach(t => t.update(dt, plane, plane.visible ? tr : 0)); burst.step(dt); world.update(dt, cam, flight.pos); post.render(world.scene, cam, world.L.look); sound.update(flight);
  if ((hud += dt) > .2) { hud = 0; $('#spd').textContent = Math.round(flight.speed * 3.6); $('#alt').textContent = Math.round(flight.pos.y); $('#edge').hidden = !flight.turned; }
}
body.dataset.state = 'menu'; requestAnimationFrame(frame); if (LOCATIONS[params.get('go')]) go(params.get('go'));
window.__sky = { get s() { return { state, world, flight, plane, cam, chase, post, input, phone, scale, renderer, time }; }, go, tick, code, frame(pos, look, t = time, showPlane = false, fov = 60) { time = t; shared.uTime.value = t; plane.visible = showPlane; cam.position.set(...pos); cam.up.set(0, 1, 0); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(...look); cam.updateMatrixWorld(); world.update(0, cam, cam.position); post.F.fade.value = 1; post.render(world.scene, cam, world.L.look); }, stop() { state = 'pause'; }, snap() { fade = fadeTo = 1; }, resize, setScale(x) { scale = x; resize(); } };
