import * as THREE from 'three';
import { makeTextures, LIGHTS, uni, clamp, lerp } from './util.js';
import { buildTrees } from './trees.js';
import { buildShop, FONT } from './shop.js';
import { buildGarden, buildEnvironment } from './garden.js';
import { buildWeather } from './weather.js';
import { Pipeline } from './post.js';
import { makeSound } from './sound.js';

const $ = id => document.getElementById(id);
const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const Q = phone
  ? { tex: 512, blossom: 0.55, grass: 6500, rain: 4200, drips: 170, splash: 700, petals: 420, settled: 1700, pebbles: 700, koi: 7, msaa: 2, bloom: 5, ao: 7, march: 8, refl: 0.45, dpr: 1.5, shadow: 1024 }
  : { tex: 512, blossom: 1, grass: 17000, rain: 9500, drips: 260, splash: 1500, petals: 900, settled: 3800, pebbles: 1500, koi: 9, msaa: 4, bloom: 6, ao: 12, march: 14, refl: 0.5, dpr: 1.75, shadow: 2048 };

const progress = async (p, msg) => { $('bar').style.transform = `scaleX(${p})`; $('msg').textContent = msg; await new Promise(r => setTimeout(r, 16)); };

async function boot() {
  const canvas = $('view');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false }); }
  catch (e) { $('msg').textContent = 'This scene needs WebGL 2, and this browser has it switched off. Try Chrome, Edge, Firefox or Safari with hardware acceleration on.'; $('track').hidden = true; return; }
  renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;

  await progress(0.05, 'Inking the signs');
  const glyphs = 'らーめん桜拉麺屋営業中本日特製醤油味噌塩餃子替玉';
  await Promise.race([Promise.all([900, 700].map(w => document.fonts.load(`${w} 64px ${FONT}`, glyphs))).catch(() => {}), new Promise(r => setTimeout(r, 3500))]);
  await progress(0.15, 'Weathering wood and stone');
  const tex = makeTextures(Q.tex);
  const scene = new THREE.Scene(), soft = new THREE.Scene();
  scene.fog = new THREE.FogExp2(new THREE.Color(uni.uFog.value.x, uni.uFog.value.y, uni.uFog.value.z), uni.uFog.value.w);
  await progress(0.35, 'Growing the cherry trees');
  const trees = buildTrees(scene, tex, Q);
  await progress(0.6, 'Raising the shop');
  const shop = buildShop(scene, tex);
  await progress(0.72, 'Filling the pond');
  const garden = buildGarden(scene, tex, Q);
  const pipe = new Pipeline(renderer, Q);
  await progress(0.86, 'Calling the rain');
  const weather = buildWeather(scene, soft, Q, trees, garden.stones, pipe.depthUniforms);
  scene.environment = buildEnvironment(renderer); scene.environmentIntensity = 0.85;

  // ---- real lights for the standard materials, matching the shared list
  scene.add(new THREE.HemisphereLight(new THREE.Color(0.17, 0.135, 0.33), new THREE.Color(0.05, 0.035, 0.05), 2.2));
  const moon = new THREE.DirectionalLight(new THREE.Color(0.36, 0.34, 0.72), 2.6);
  moon.position.copy(uni.uMoonDir.value).multiplyScalar(30); moon.target.position.set(0, 0, 2); moon.castShadow = true;
  moon.shadow.mapSize.setScalar(Q.shadow); Object.assign(moon.shadow.camera, { left: -17, right: 17, top: 16, bottom: -14, near: 4, far: 62 });
  moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.05; moon.shadow.radius = 3; scene.add(moon, moon.target);
  const lamp = (p, c, i, dist = 0) => { const l = new THREE.PointLight(new THREE.Color(...c), i * Math.PI, dist, 2); l.position.set(...p); scene.add(l); return l; };
  const inside = lamp([-0.7, 2.62, 0.25], [1.0, 0.63, 0.3], 3.3, 12);
  inside.castShadow = true; inside.shadow.mapSize.setScalar(phone ? 512 : 1024); inside.shadow.radius = 5; inside.shadow.bias = -0.004; inside.shadow.normalBias = 0.03; inside.shadow.camera.near = 0.1;
  lamp([-1.6, 2.2, -1.0], [1.0, 0.66, 0.34], 1.0, 5);
  LIGHTS.forEach(([p, c, i], k) => { if (phone && k > 7) return; lamp(p, c, i * (k === 0 ? 0.55 : 1), 14); });

  // ---- camera: sits low in the grass, a little left of the path
  const cam = new THREE.PerspectiveCamera(32, 1, 0.15, 120);
  const view = { yaw: 0, pitch: 0, zoom: 1, tyaw: 0, tpitch: 0, tzoom: 1 };
  const base = new THREE.Vector3(), target = new THREE.Vector3(), off = new THREE.Vector3(), sph = new THREE.Spherical();
  const frame = t => {
    const a = innerWidth / innerHeight, tall = clamp((1.5 - a) / 0.95);
    cam.aspect = a;
    // landscape keeps the reference framing; portrait opens up so the shop still fits
    const wide = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(lerp(59, 34, tall) / 2)) / a) * 180 / Math.PI;
    cam.fov = Math.min(66, wide);
    base.set(lerp(-3.4, -1.7, tall), lerp(1.7, 1.95, tall), lerp(13.9, 14.2, tall)); target.set(lerp(0.35, 0.25, tall), lerp(2.32, 2.2, tall), 0);
    view.yaw += (view.tyaw - view.yaw) * 0.06; view.pitch += (view.tpitch - view.pitch) * 0.06; view.zoom += (view.tzoom - view.zoom) * 0.06;
    const k = calm ? 0 : 1;
    off.subVectors(base, target); sph.setFromVector3(off); sph.theta += view.yaw + k * Math.sin(t * 0.09) * 0.045; sph.phi = clamp(sph.phi + view.pitch - k * Math.sin(t * 0.07) * 0.008, 1.12, 1.645); sph.radius *= view.zoom;
    cam.position.setFromSpherical(sph).add(target); cam.position.y = Math.max(0.55, cam.position.y); cam.lookAt(target); cam.updateProjectionMatrix();
    pipe.mFinal.uniforms.uFocus.value = sph.radius;
    weather.rain.material.uniforms.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, pipe.h);
  };

  // ---- drag to look, pinch or wheel to move closer
  const fingers = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); pinch = 0; });
  canvas.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY;
    if (fingers.size === 1) { view.tyaw = clamp(view.tyaw - dx * 0.0032, -0.55, 0.85); view.tpitch = clamp(view.tpitch - dy * 0.0022, -0.36, 0.09); }
    else { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view.tzoom = clamp(view.tzoom * pinch / d, 0.5, 1.12); pinch = d; }
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { fingers.delete(e.pointerId); pinch = 0; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); view.tzoom = clamp(view.tzoom * Math.exp(e.deltaY * 0.0009), 0.5, 1.12); }, { passive: false });
  addEventListener('keydown', e => { if (e.target.matches('input')) return; const s = { ArrowLeft: [-0.09, 0], ArrowRight: [0.09, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key]; if (s) { view.tyaw = clamp(view.tyaw + s[0], -0.55, 0.85); view.tpitch = clamp(view.tpitch + s[1], -0.36, 0.09); } });

  // ---- controls
  const sound = makeSound();
  const setRain = v => { weather.setRain(v); uni.uWind.value = 0.5 + v * 0.8; sound.level(v); };
  $('rain').addEventListener('input', e => setRain(+e.target.value / 100)); setRain(+$('rain').value / 100);
  $('sound').addEventListener('click', async () => { const on = await sound.toggle().catch(() => false); $('sound').setAttribute('aria-pressed', on); $('sound').textContent = on ? 'Sound on' : 'Sound off'; });
  let idle; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 4500); };
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'focusin']) addEventListener(ev, wake); wake();

  // ---- frame loop, with resolution that adapts to the device
  let scale = 1, drops = 0, acc = 0, n = 0, last = 0, clock = 12, frames = 0;
  const resize = () => { const dpr = Math.min(devicePixelRatio || 1, Q.dpr) * scale, w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr)); renderer.setPixelRatio(1); renderer.setSize(w, h, false); pipe.setSize(w, h); };
  const full = trees.mesh.userData.full, grassFull = garden.grass.geometry.instanceCount;
  const hooks = { beforeMirror() { garden.grass.visible = garden.pebbles.visible = false; trees.mesh.geometry.instanceCount = Math.round(full * 0.6); }, afterMirror() { garden.grass.visible = garden.pebbles.visible = true; trees.mesh.geometry.instanceCount = full; } };
  const draw = t => {
    uni.uTime.value = t; frame(t); shop.update(t); garden.koi(t);
    // paper lanterns waver very slightly, like a real flame behind paper
    inside.intensity = 3.3 * Math.PI * (1 + 0.03 * Math.sin(t * 7.1) * Math.sin(t * 3.3));
    if (frames < 2) renderer.shadowMap.needsUpdate = true;
    renderer.info.reset(); pipe.render(scene, soft, cam, moon, hooks); frames++;
  };
  const loop = now => {
    if (api.paused) return; requestAnimationFrame(loop);
    const raw = (now - last) / 1000 || 0.016, dt = Math.min(0.1, raw); last = now; clock += dt; draw(clock);
    // judge by elapsed time as well as frame count, so very slow devices are helped quickly too
    if (frames > 5 && raw < 2) { acc += raw; if (++n === 45 || (n > 3 && acc > 1.5)) { const ms = acc / n * 1000; acc = n = 0; if (ms > 25 && scale > 0.5) { scale = Math.max(0.5, scale * (ms > 42 ? 0.75 : 0.88)); drops++; resize(); } else if (ms < 14 && scale < 1 && drops < 3) { scale = Math.min(1, scale * 1.1); resize(); } } }
  };
  addEventListener('resize', resize); resize();
  const api = window.ramen = { paused: !!window.ramenPaused, draw, view, renderer, stats: { ...trees.stats, timber: shop.pieces, tiles: shop.tiles, stones: garden.stones.length, grass: grassFull } };
  await progress(0.95, 'Lighting the lanterns');
  draw(clock); await progress(1, 'Open');
  document.body.classList.add('ready'); if (!api.paused) requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); $('msg').textContent = 'The scene could not start: ' + e.message; });
