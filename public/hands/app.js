import { createRenderer } from './glass.js';
import { HandTracker } from './hands.js';
import { World } from './world.js';
import { area, clamp, dot, facing, hull, lerp, lift, project, qinv, qmul, qrot, sub, view } from './math.js';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const RAPIER = 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.14.0/rapier.es.js';
const $ = (id) => document.getElementById(id);
const canvas = $('view'), video = $('cam');
const FADE = 350;

let renderer, world = null, live = false, landmarker = null;
let quality = 2; // 2 full, 1 softer, 0 softest and no glass-behind-glass
const tracker = new HandTracker();

// ---------- the live pane between the fingertips ----------
const reach = [0, 1].map(() => [0, 0, 0, 0, 0]); // 0..1, how far each corner has grown out
let stretch = null, history = [];
const learned = { set: false, drop: false };

// A flat pane whose corners line up with the fingertips on screen, tilted to match
// how near or far each fingertip is.
function paneThrough(tips, r, thick) {
  const n = tips.length;
  const m = tips.reduce((s, t) => [s[0] + t.x / n, s[1] + t.y / n, s[2] + t.z / n], [0, 0, 0]);
  // Least-squares slope, pulled toward flat when the points say little about it.
  let xx = 0, yy = 0, xy = 0, xz = 0, yz = 0;
  for (const t of tips) { const x = t.x - m[0], y = t.y - m[1], z = t.z - m[2]; xx += x * x; yy += y * y; xy += x * y; xz += x * z; yz += y * z; }
  const soft = (xx + yy) * 0.12 + 200;
  xx += soft; yy += soft;
  const det = xx * yy - xy * xy;
  const gx = clamp((xz * yy - yz * xy) / det, -1.3, 1.3), gy = clamp((yz * xx - xz * xy) / det, -1.3, 1.3);
  const o = lift(m[0], m[1], m[2]), rot = facing([-gx, gy, 1]), nrm = qrot(rot, [0, 0, 1]), eye = [0, 0, view.D];
  const local = hull(tips.map((t) => {
    const d = sub(lift(t.x, t.y, 0), eye), k = dot(sub(o, eye), nrm) / dot(d, nrm);
    const p = qrot(qinv(rot), sub([d[0] * k, d[1] * k, eye[2] + d[2] * k], o));
    return { x: p[0], y: p[1] };
  }));
  // Centre the pane on its own middle, so that it spins about it.
  const c = local.reduce((s, p) => [s[0] + p.x / local.length, s[1] + p.y / local.length, 0], [0, 0, 0]);
  return { local: local.map((p) => ({ x: p.x - c[0], y: p.y - c[1] })), pos: qrot(rot, c).map((v, i) => v + o[i]), rot, r, thick };
}

function updateStretch(hands, dt, now) {
  const k = 1 - Math.exp(-dt * 16), tips = [];
  for (const id of [0, 1]) {
    const h = hands.find((q) => q.id === id);
    for (let f = 0; f < 5; f++) {
      const want = h && !h.held && !h.pinch && !h.spent && h.out[f] ? 1 : 0;
      reach[id][f] = h ? lerp(reach[id][f], want, k) : 0;
      if (h && reach[id][f] > 0.03) tips.push({ ...h.tips[f], w: reach[id][f], h });
    }
  }
  const total = tips.reduce((s, t) => s + t.w, 0);
  if (total < 1.2) { stretch = null; return; }
  const mean = (key) => tips.reduce((s, t) => s + t[key] * t.w, 0) / total;
  const c = { x: mean('x'), y: mean('y'), z: mean('z') }, users = [...new Set(tips.map((t) => t.h))];
  const palm = users.reduce((s, h) => s + h.size, 0) / users.length;
  // A corner that is folding away slides into the middle, so the pane never pops.
  const geo = paneThrough(tips.map((t) => ({ x: lerp(c.x, t.x, t.w), y: lerp(c.y, t.y, t.w), z: lerp(c.z, t.z, t.w) })),
    clamp(palm * 0.11, 9, 16), clamp(palm * 0.05, 5, 8));
  stretch = { ...geo, key: 'live', alpha: Math.min(1, (total - 1.2) / 0.6) };
  history.push({ t: now, geo, palm, open: Object.fromEntries(users.map((h) => [h.id, h.gap])) });
  while (history.length && now - history[0].t > 1000) history.shift();
}

function onPinch(hand, now) {
  const p = project(hand.pinchAt);
  const hit = world.find(p.x, p.y, 34);
  if (hit) return world.take(hit, hand);
  // Closing the fingers squashes the pane. Go back to the last moment they were
  // still as open as they had been.
  const mine = history.filter((e) => hand.id in e.open);
  if (mine.length < 4) return;
  const widest = Math.max(...mine.map((e) => e.open[hand.id]));
  const best = mine.filter((e) => e.open[hand.id] > widest * 0.85).pop();
  const size = Math.max(Math.sqrt(area(best.geo.local)), ...best.geo.local.map((q) => Math.hypot(q.x, q.y)));
  if (size < best.palm * 0.3) return;
  world.take(world.add(best.geo), hand);
  learned.set = true;
  history = [];
  // The other hand was part of this pane, so give it a moment before it starts another.
  for (const h of tracker.hands) if (h !== hand && h.id in best.open) h.spent = now;
  navigator.vibrate?.(15);
}

function updateHands(hands, now) {
  for (const id of [0, 1]) world.setHand(id, hands.find((q) => q.id === id));
  // A hand that vanished lets go of what it held.
  for (const p of world.panes) for (const h of [...p.holds]) if (!hands.includes(h)) world.release(h);
  for (const h of hands) {
    if (h.spent && now - h.spent > 700) h.spent = 0;
    if (h.pinchStart) { h.pinchStart = false; if (h.pinch && !h.held) onPinch(h, now); }
    if (!h.pinch && h.held) world.release(h);
  }
}

// ---------- start screen: the same glass over a poster ----------
const poster = document.createElement('canvas');
function drawPoster() {
  const { W, H } = view, c = poster.getContext('2d'), q = Math.min(devicePixelRatio || 1, 2);
  poster.width = W * q; poster.height = H * q;
  c.scale(q, q);
  c.fillStyle = '#ff5630'; c.fillRect(0, 0, W, H);
  const u = Math.min(W, H * 0.62);
  c.fillStyle = '#1c1c50'; c.beginPath(); c.arc(W * 0.5 + u * 0.3, H * 0.15, u * 0.42, 0, 7); c.fill();
  c.fillStyle = '#ffc2d9'; c.beginPath(); c.arc(W * 0.5 - u * 0.34, H * 0.6, u * 0.24, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.font = `700 ${u * 0.34}px "Familjen Grotesk", system-ui, sans-serif`;
  c.fillText('Glass', W / 2, H * 0.36); c.fillText('hands', W / 2, H * 0.36 + u * 0.29);
  renderer.upload(poster, { w: poster.width, h: poster.height, s: 1 / q, ox: 0, oy: 0 });
}
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let demo = null;
function posterPane(t) {
  if (still) t = 1;
  const u = Math.min(view.W, view.H * 0.62);
  if (demo?.u !== u) demo = { u, local: hull([[-.34, -.3], [.3, -.36], [.4, .12], [.02, .42], [-.38, .2]].map(([x, y]) => ({ x: x * u, y: y * u }))) };
  const a = Math.sin(t * 0.6) * 0.95, b = Math.sin(t * 0.83 + 1) * 0.5;
  const turn = qmul([0, Math.sin(a / 2), 0, Math.cos(a / 2)], qmul([Math.sin(b / 2), 0, 0, Math.cos(b / 2)], [0, 0, Math.sin(t * 0.1), Math.cos(t * 0.1)]));
  return { key: 'demo', local: demo.local, r: 14, thick: 7, pos: [0, view.H * 0.12, 0], rot: turn };
}

// ---------- hints ----------
let hintText = '';
function hint(text) {
  if (text === hintText) return;
  hintText = text;
  if (text) $('hint').textContent = text;
  $('hint').classList.toggle('off', !text);
}
let noHandSince = 0;
function coach(hands, now) {
  if (hands.length) noHandSince = now;
  if (!hands.length) return hint(now - noHandSince > 900 ? 'Hold up one or two hands' : hintText);
  if (!learned.set) return hint(stretch ? 'Touch thumb to index finger to set it' : 'Spread your fingers');
  if (!learned.drop) return hint(world.panes.some((p) => p.holds.length) ? 'Open your fingers to let go' : '');
  hint('');
}

// ---------- main loop ----------
let fit = null, lastFrame = -1, last = performance.now(), slow = 0;
const place = (p) => ({ x: fit.ox + (1 - p.x) * fit.w * fit.s, y: fit.oy + p.y * fit.h * fit.s });
function readCamera(now) {
  if (video.readyState < 2 || video.currentTime === lastFrame || !video.videoWidth) return;
  lastFrame = video.currentTime;
  const w = video.videoWidth, h = video.videoHeight, s = Math.max(view.W / w, view.H / h);
  fit = { w, h, s, ox: (view.W - w * s) / 2, oy: (view.H - h * s) / 2, mirror: true };
  const result = landmarker.detectForVideo(video, now);
  renderer.upload(video, fit); // same frame as the landmarks, so the glass stays on the fingers
  tracker.update(result, place, now);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!live) return renderer.draw([posterPane(now / 1000)], []);

  readCamera(now);
  const hands = tracker.hands;
  updateHands(hands, now);
  updateStretch(hands, dt, now);
  world.step(dt);
  coach(hands, now);

  const panes = [];
  world.panes = world.panes.filter((p) => !p.dying || now - p.dying < FADE);
  for (const p of world.panes) {
    const k = p.dying ? clamp(1 - (now - p.dying) / FADE, 0, 1) : 1;
    panes.push({ key: p, local: p.local, r: p.r, thick: p.thick, pos: p.pos, rot: p.rot, flash: p.flash, alpha: k, scale: 0.6 + 0.4 * k });
  }
  panes.sort((a, b) => a.pos[2] - b.pos[2]);
  if (stretch) panes.push(stretch);
  const beads = [];
  for (const h of hands) h.tips.forEach((t, f) => {
    const glow = f < 2 ? h.near : 0; // thumb and index light up as they close
    beads.push({ pos: t.at, r: Math.max(4, h.size * (h.out[f] || glow ? 0.07 : 0.04)) * (1 + 0.35 * glow), alpha: h.out[f] || glow ? 1 : 0.6, glow });
  });
  renderer.draw(panes, beads, quality > 0);

  // Ease off if the phone cannot keep up.
  slow = lerp(slow, dt > 0.03 ? 1 : 0, 0.02);
  if (slow > 0.6 && quality > 0) { quality--; slow = 0; resize(); }
}

function resize() {
  const moved = view.W !== innerWidth || view.H !== innerHeight;
  Object.assign(view, { W: innerWidth, H: innerHeight, D: Math.max(innerWidth, innerHeight) * 1.5 });
  renderer.resize(Math.min(devicePixelRatio || 1, [1, 1.5, 2][quality]));
  lastFrame = -1;
  if (moved) world?.resize();
  if (!live) drawPoster();
}

// ---------- loading and camera ----------
async function loadTracker() {
  const { FilesetResolver, HandLandmarker } = await import(`${MP}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${MP}/wasm`);
  const make = (delegate) => HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 2,
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  return make('GPU').catch(() => make('CPU'));
}
async function loadWorld() {
  const R = (await import(RAPIER)).default;
  await R.init();
  const w = new World(R);
  w.resize();
  w.onDrop = () => { learned.drop = true; };
  return w;
}
const loadAll = () => Promise.all([loadTracker(), loadWorld()]);
let loading = loadAll();
loading.catch(() => {}); // reported when the button is pressed

const problem = (e) => ({
  NotAllowedError: 'Camera access is blocked. Allow the camera for this site in your browser settings, then try again.',
  NotFoundError: 'No camera was found on this device.',
  NotReadableError: 'Another app is using the camera. Close it and try again.',
  insecure: 'The camera only works on an https:// address. Open this page in Safari or Chrome.',
}[e.name] || 'Hand tracking did not load. Check your connection and try again.');

async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'insecure' });
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
  });
  video.srcObject = stream;
  await video.play();
}
const keepAwake = () => navigator.wakeLock?.request('screen').catch(() => {});

$('go').onclick = async () => {
  const go = $('go');
  go.disabled = true; $('err').hidden = true;
  try {
    go.textContent = 'Waiting for camera…';
    await openCamera();
    go.textContent = 'Loading hand tracking…';
    [landmarker, world] = await loading;
    $('start').hidden = true; $('bar').hidden = false;
    live = true;
    noHandSince = performance.now() - 900;
    world.resize();
    keepAwake();
  } catch (e) {
    console.error(e);
    video.srcObject?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    loading = landmarker ? loading : loading.catch(loadAll);
    loading.catch(() => {});
    $('err').textContent = problem(e); $('err').hidden = false;
    go.textContent = 'Try again'; go.disabled = false;
  }
};
$('grav').onclick = () => {
  world.gravity = !world.gravity;
  $('grav').textContent = world.gravity ? 'Gravity on' : 'Gravity off';
};
$('clear').onclick = () => world.clear();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !live) return;
  last = performance.now();
  keepAwake();
  // iOS can end the camera while the page is in the background.
  if (video.srcObject?.getTracks().some((t) => t.readyState === 'ended')) await openCamera().catch(() => location.reload());
  else video.play().catch(() => {});
});

try {
  renderer = createRenderer(canvas);
  resize();
  addEventListener('resize', resize);
  document.fonts?.load('700 100px "Familjen Grotesk"').then(() => live || drawPoster(), () => {});
  requestAnimationFrame(frame);
} catch (e) {
  console.error(e);
  $('err').textContent = 'This browser cannot draw the glass effect (WebGL 2 is missing). Try an up-to-date Safari or Chrome.';
  $('err').hidden = false; $('go').hidden = true;
}
