import { createRenderer, MAX_V } from './glass.js';
import { HandTracker } from './hands.js';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const { Engine, Bodies, Body, Composite, Query, Vertices, Events } = window.Matter;
const $ = (id) => document.getElementById(id);
const canvas = $('view'), video = $('cam');
const STEP = 1000 / 60, MAX_SHAPES = 14, FADE = 350;
const SHAPE = 1, WALL = 8, handBit = (id) => 2 << id; // collision categories

let renderer, W = 0, H = 0, dpr = 1, maxDpr = 2;
let live = false, landmarker = null, gravity = true;
const tracker = new HandTracker();

// ---------- geometry ----------
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function hull(points) {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const half = (list) => {
    const o = [];
    for (const q of list) {
      while (o.length > 1) {
        const a = o[o.length - 2], b = o[o.length - 1];
        if ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) > 0.01) break;
        o.pop();
      }
      o.push(q);
    }
    o.pop();
    return o;
  };
  return [...half(p), ...half(p.reverse())];
}
// Outline of the polygon grown by r, for the physics engine.
const grow = (pts, r) => hull(pts.flatMap((p) =>
  Array.from({ length: 10 }, (_, k) => ({ x: p.x + r * Math.cos(k * Math.PI / 5), y: p.y + r * Math.sin(k * Math.PI / 5) }))));
const sizeOf = (pts, r) => Math.sqrt(Math.abs(Vertices.area(grow(pts, r), true)));

// ---------- physics ----------
const engine = Engine.create({ positionIterations: 8, velocityIterations: 6 });
engine.gravity.scale = 0; // applied by hand, so that held shapes can be exempt
let walls = [];
const shapes = [];   // { body, local, r, holds:[{hand,...}], ... }
const colliders = [0, 1].map((id) => {
  const c = [0, 1, 2, 3, 4, 5].map((k) => Bodies.circle(-5000 - id * 900 - k * 120, -5000, 10, {
    isStatic: true, restitution: 0.4, friction: 0.2,
    collisionFilter: { category: handBit(id), mask: SHAPE },
  }));
  Composite.add(engine.world, c);
  return Object.assign(c, { on: false });
});

function buildWalls() {
  Composite.remove(engine.world, walls);
  const T = 400, o = { isStatic: true, restitution: 0.5, friction: 0.3, collisionFilter: { category: WALL, mask: SHAPE } };
  const floor = live ? H - 8 : H;
  walls = [
    Bodies.rectangle(W / 2, floor + T / 2, W * 4, T, o), Bodies.rectangle(W / 2, -T / 2 - H * .5, W * 4, T, o),
    Bodies.rectangle(-T / 2, H / 2, T, H * 5, o), Bodies.rectangle(W + T / 2, H / 2, T, H * 5, o),
  ];
  Composite.add(engine.world, walls);
}

function addShape(pts, r) {
  const outline = grow(pts, r), c = Vertices.centre(outline);
  const body = Body.create({
    position: { x: c.x, y: c.y }, vertices: outline, restitution: 0.55, friction: 0.25, frictionAir: 0.008, density: 0.001,
    collisionFilter: { category: SHAPE, mask: SHAPE | WALL | handBit(0) | handBit(1) },
  });
  const s = { body, r, local: pts.map((p) => ({ x: p.x - c.x, y: p.y - c.y })), holds: [], ignore: new Set(), flash: 1, wob: 0, dying: 0 };
  body.shape = s;
  Composite.add(engine.world, body);
  shapes.push(s);
  shapes.filter((q) => !q.dying && !q.holds.length).slice(0, Math.max(0, shapes.filter((q) => !q.dying).length - MAX_SHAPES)).forEach(kill);
  return s;
}
function kill(s) {
  if (s.dying) return;
  s.dying = performance.now();
  s.holds = [];
  Composite.remove(engine.world, s.body);
}
const screenPts = (s, k = 1) => {
  const { x, y } = s.body.position, c = Math.cos(s.body.angle) * k, n = Math.sin(s.body.angle) * k;
  return s.local.map((p) => ({ x: x + p.x * c - p.y * n, y: y + p.x * n + p.y * c }));
};
Events.on(engine, 'collisionStart', ({ pairs }) => {
  for (const { bodyA, bodyB } of pairs) {
    const hit = Math.hypot(bodyA.velocity.x - bodyB.velocity.x, bodyA.velocity.y - bodyB.velocity.y);
    for (const b of [bodyA, bodyB]) if (b.shape && hit > 3) b.shape.wob = Math.max(b.shape.wob, Math.min(hit * 0.28, 5));
  }
});

// ---------- holding shapes ----------
// One pinch carries and turns a shape. Two pinches also resize it.
function rebase(s) {
  const b = s.body;
  s.grab = s.holds.length === 2 ? twoHand(s) : s.holds.length ? { ...s.holds[0].pinchAt, a: s.holds[0].angle, d: 0 } : null;
  if (s.grab) Object.assign(s.grab, { bx: b.position.x - s.grab.x, by: b.position.y - s.grab.y, ba: b.angle });
}
function twoHand(s) {
  const [p, q] = s.holds.map((h) => h.pinchAt);
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, a: Math.atan2(q.y - p.y, q.x - p.x), d: Math.max(Math.hypot(q.x - p.x, q.y - p.y), 30) };
}
function take(s, hand) {
  s.holds.push(hand); hand.held = s; s.ignore.add(hand.id);
  rebase(s);
}
function release(hand) {
  const s = hand.held;
  hand.held = null;
  if (!s) return;
  s.holds = s.holds.filter((h) => h !== hand);
  rebase(s);
  if (!s.holds.length && s.trail?.length) {
    // Throw with the average speed of the last few steps.
    const n = s.trail.length;
    let x = 0, y = 0, a = 0;
    for (const v of s.trail) { x += v.x / n; y += v.y / n; a += v.a / n; }
    const k = Math.min(1, 42 / (Math.hypot(x, y) || 1));
    Body.setVelocity(s.body, { x: x * k, y: y * k });
    Body.setAngularVelocity(s.body, Math.max(-0.25, Math.min(0.25, a)));
    s.trail = [];
    learned.drop = true;
  }
}
function follow(s) {
  const g = s.grab, b = s.body;
  const now = s.holds.length === 2 ? twoHand(s) : { ...s.holds[0].pinchAt, a: s.holds[0].angle, d: 0 };
  const turn = wrap(now.a - g.a);
  if (g.d) {
    const size = Math.sqrt(b.area);
    const k = Math.min(Math.max(now.d / g.d, 50 / size), Math.min(W, H) * 1.1 / size);
    if (Math.abs(k - 1) > 0.002) {
      Body.scale(b, k, k);
      s.local.forEach((p) => { p.x *= k; p.y *= k; });
      s.r *= k; g.bx *= k; g.by *= k; g.d = now.d;
    }
  }
  const c = Math.cos(turn), n = Math.sin(turn);
  const v = { x: now.x + g.bx * c - g.by * n - b.position.x, y: now.y + g.bx * n + g.by * c - b.position.y };
  const k = Math.min(1, 140 / (Math.hypot(v.x, v.y) || 1)), a = Math.max(-0.4, Math.min(0.4, wrap(g.ba + turn - b.angle)));
  v.x *= k; v.y *= k;
  b.frictionAir = 0;
  Body.setVelocity(b, v);
  Body.setAngularVelocity(b, a);
  (s.trail ||= []).push({ ...v, a });
  if (s.trail.length > 6) s.trail.shift();
}

// ---------- the live shape between the fingertips ----------
const reach = [0, 1].map(() => [0, 0, 0, 0, 0]); // 0..1, how far each corner has grown out
let stretch = null, history = [];
const learned = { set: false, drop: false };

function updateStretch(hands, dt, now) {
  const k = 1 - Math.exp(-dt * 16), tips = [], users = [];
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
  const cx = tips.reduce((s, t) => s + t.x * t.w, 0) / total, cy = tips.reduce((s, t) => s + t.y * t.w, 0) / total;
  for (const t of tips) if (!users.includes(t.h)) users.push(t.h);
  // A corner that is folding away slides into the middle, so the shape never pops.
  const pts = hull(tips.map((t) => ({ x: lerp(cx, t.x, t.w), y: lerp(cy, t.y, t.w) }))).slice(0, MAX_V);
  const palm = users.reduce((s, h) => s + h.size, 0) / users.length;
  const r = Math.min(Math.max(palm * 0.2, 12), 30);
  stretch = { pts, r, alpha: Math.min(1, (total - 1.2) / 0.6) };
  history.push({ t: now, pts, r, size: sizeOf(pts, r), users: users.map((h) => h.id), palm });
  while (history.length && now - history[0].t > 480) history.shift();
}

function onPinch(hand, now) {
  const p = hand.pinchAt;
  const hit = [...shapes].reverse().find((s) => !s.dying && s.holds.length < 2 &&
    (Vertices.contains(s.body.vertices, p) || Query.region([s.body], { min: { x: p.x - 14, y: p.y - 14 }, max: { x: p.x + 14, y: p.y + 14 } }).length &&
      s.body.vertices.some((v) => Math.hypot(v.x - p.x, v.y - p.y) < 30)));
  if (hit) return take(hit, hand);
  // Closing the pinch squashes the shape, so use its fullest moment just before.
  const mine = history.filter((e) => now - e.t < 480 && e.users.includes(hand.id));
  if (mine.length < 4) return;
  const best = mine.reduce((a, b) => (b.size > a.size ? b : a));
  if (best.size < best.palm * 0.55) return;
  take(addShape(best.pts, best.r), hand);
  learned.set = true;
  history = [];
  // The other hand was part of this shape: it must close or leave before starting another.
  for (const h of tracker.hands) if (h !== hand && best.users.includes(h.id)) h.spent = now;
  navigator.vibrate?.(15);
}

function updateHands(hands, now) {
  for (const id of [0, 1]) {
    const h = hands.find((q) => q.id === id), c = colliders[id];
    if (!h) {
      if (c.on) c.forEach((b, k) => Body.setPosition(b, { x: -5000 - id * 900 - k * 120, y: -5000 }));
      c.on = false;
      continue;
    }
    if (h.spent && now - h.spent > 700) h.spent = 0;
    const P = h.pts, palm = { x: (P[0].x + P[5].x + P[17].x) / 3, y: (P[0].y + P[5].y + P[17].y) / 3 };
    [...h.tips, palm].forEach((p, k) => {
      const want = k === 5 ? h.size * 0.45 : Math.max(h.size * 0.12, 8), b = c[k];
      const f = want / b.circleRadius;
      if (Math.abs(f - 1) > 0.08) Body.scale(b, f, f);
      c.next ||= []; c.next[k] = p;
      if (!c.on) Body.setPosition(b, p);
    });
    c.on = true;
  }
  // A hand that vanished lets go of what it held.
  for (const s of shapes) for (const h of [...s.holds]) if (!hands.includes(h)) release(h);
  for (const h of hands) {
    if (h.pinchStart) { h.pinchStart = false; if (h.pinch && !h.held) onPinch(h, now); }
    if (!h.pinch && h.held) release(h);
  }
}

let lag = 0;
function simulate(dt) {
  lag = Math.min(lag + dt * 1000, STEP * 4);
  while (lag >= STEP) {
    lag -= STEP;
    for (const c of colliders) if (c.on) c.forEach((b, k) => {
      const p = c.next[k];
      Body.setPosition(b, { x: lerp(b.position.x, p.x, 0.6), y: lerp(b.position.y, p.y, 0.6) }, true);
    });
    for (const s of shapes) {
      if (s.dying) continue;
      // Just-released shapes pass through the hand until they are clear of it.
      let mask = SHAPE | WALL;
      for (const id of [0, 1]) {
        if (s.ignore.has(id) && !s.holds.some((h) => h.id === id) && !(colliders[id].on && Query.collides(s.body, colliders[id]).length)) s.ignore.delete(id);
        if (!s.ignore.has(id)) mask |= handBit(id);
      }
      s.body.collisionFilter.mask = s.holds.length ? SHAPE : mask;
      if (s.holds.length) follow(s);
      else {
        s.body.frictionAir = gravity ? 0.008 : 0.035;
        if (gravity) s.body.force.y += s.body.mass * 0.0013;
      }
    }
    Engine.update(engine, STEP);
  }
  for (const s of shapes) { s.flash = Math.max(0, s.flash - dt * 1.6); s.wob *= Math.exp(-dt * 5); }
}

// ---------- start screen: the same glass over a poster ----------
const poster = document.createElement('canvas');
function drawPoster() {
  const c = poster.getContext('2d'), q = Math.min(devicePixelRatio || 1, 2);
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
function posterShape(t) {
  if (still) t = 2;
  const u = Math.min(W, H * 0.62), pts = [0, 1, 2, 3, 4].map((i) => {
    const a = i * 1.2566 + t * 0.22, d = u * (0.27 + 0.09 * Math.sin(t * 0.9 + i * 2.1));
    return { x: W / 2 + Math.cos(a) * d, y: H * 0.37 + Math.sin(a) * d * 1.1 };
  });
  const beads = pts.map((p) => ({ pts: [p], r: 9 }));
  return [{ pts: hull(pts), r: 24 }, ...beads];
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
  if (!learned.set) return hint(stretch ? 'Pinch thumb and finger to set it' : 'Spread your fingers');
  if (!learned.drop) return hint(shapes.some((s) => s.holds.length) ? 'Open your fingers to let go' : '');
  hint('');
}

// ---------- main loop ----------
let fit = null, lastFrame = -1, last = performance.now(), slow = 0;
function readCamera(now) {
  if (video.readyState < 2 || video.currentTime === lastFrame || !video.videoWidth) return;
  lastFrame = video.currentTime;
  const w = video.videoWidth, h = video.videoHeight, s = Math.max(W / w, H / h);
  fit = { w, h, s, ox: (W - w * s) / 2, oy: (H - h * s) / 2, mirror: true };
  const result = landmarker.detectForVideo(video, now);
  renderer.upload(video, fit); // same frame as the landmarks, so the glass stays on the fingers
  tracker.update(result, project, now);
}
const project = (p) => ({ x: fit.ox + (1 - p.x) * fit.w * fit.s, y: fit.oy + p.y * fit.h * fit.s });

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!live) return renderer.draw([], posterShape(now / 1000), now / 1000);

  readCamera(now);
  const hands = tracker.hands;
  updateHands(hands, now);
  updateStretch(hands, dt, now);
  simulate(dt);
  coach(hands, now);

  const solid = [];
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i], k = s.dying ? 1 - (now - s.dying) / FADE : 1;
    if (k <= 0) { shapes.splice(i, 1); continue; }
    solid.unshift({ pts: screenPts(s, 0.6 + 0.4 * k), r: s.r * (0.6 + 0.4 * k), alpha: k, wob: s.wob, flash: s.flash });
  }
  const top = stretch ? [stretch] : [];
  for (const h of hands) h.tips.forEach((p, f) => top.push({ pts: [p], r: Math.max(5, h.size * (h.out[f] ? 0.085 : 0.05)), alpha: h.out[f] ? 1 : 0.6 }));
  renderer.draw(solid, top, now / 1000);

  // Drop resolution if the phone cannot keep up.
  slow = lerp(slow, dt > 0.03 ? 1 : 0, 0.02);
  if (slow > 0.6 && maxDpr > 1) { maxDpr = Math.max(1, maxDpr - 0.5); slow = 0; resize(); }
}

function resize() {
  const ow = W, oh = H;
  W = innerWidth; H = innerHeight;
  dpr = Math.min(devicePixelRatio || 1, maxDpr);
  renderer.resize(W, H, dpr);
  lastFrame = -1;
  if (ow !== W || oh !== H) buildWalls();
  for (const s of shapes) if (!s.dying) Body.setPosition(s.body, { x: Math.min(s.body.position.x, W - 20), y: Math.min(s.body.position.y, H - 20) });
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
let loading = loadTracker();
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
    landmarker = await loading;
    $('start').hidden = true; $('bar').hidden = false;
    live = true;
    noHandSince = performance.now() - 900;
    buildWalls();
    keepAwake();
  } catch (e) {
    console.error(e);
    video.srcObject?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    loading = landmarker ? loading : loading.catch(loadTracker);
    loading.catch(() => {});
    $('err').textContent = problem(e); $('err').hidden = false;
    go.textContent = 'Try again'; go.disabled = false;
  }
};
$('grav').onclick = () => {
  gravity = !gravity;
  $('grav').textContent = gravity ? 'Gravity on' : 'Gravity off';
};
$('clear').onclick = () => {
  for (const h of tracker.hands) h.held = null;
  shapes.forEach(kill);
};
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
