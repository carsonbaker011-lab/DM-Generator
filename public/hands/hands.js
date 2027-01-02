// Turns raw MediaPipe landmarks into steady 3D hands: fingertip positions, which
// fingers are out, which way the palm faces, and a dependable pinch.
import { add, clamp, cross, dot, lerp, lift, mid, mix, qaxes, qmix, sub, unit, view } from './math.js';

const TIPS = [4, 8, 12, 16, 20];
const PALM = [0, 5, 9, 13, 17];
const gap3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Pinch tuning. The gap is thumb tip to index tip, in palm lengths.
const CLOSE = 0.27, CLOSE_SURE = 0.17, OPEN = 0.5, OPEN_SURE = 0.75;
const CLOSE_MS = 45, OPEN_MS = 90;

// One Euro filter: heavy smoothing at rest, little lag when moving fast.
class Smooth {
  constructor(base = 1.8, react = 0.018) { this.base = base; this.react = react; this.v = null; this.speed = 0; }
  to(x, dt) {
    if (this.v === null) return (this.v = x);
    const k = (hz) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
    this.speed += k(1.5) * ((x - this.v) / dt - this.speed);
    return (this.v += k(this.base + this.react * Math.abs(this.speed)) * (x - this.v));
  }
}

function fingerOut(w, i, was) {
  if (i === 0) return gap3(w[4], w[5]) / (gap3(w[0], w[9]) || 1) > (was ? 0.42 : 0.55);
  const m = w[1 + i * 4], p = w[2 + i * 4], t = w[4 + i * 4];
  const a = [p.x - m.x, p.y - m.y, p.z - m.z], b = [t.x - p.x, t.y - p.y, t.z - p.z];
  return dot(unit(a), unit(b)) > (was ? 0.25 : 0.55);
}

// How far apart the thumb and index tips are, 0 = touching. What the camera sees is
// reliable; depth is noisy, so it can only veto tips that are clearly apart in depth.
export function pinchGap(pts, world, scale) {
  const palm = gap3(world[0], world[9]) || 0.09;
  const seen = Math.hypot(pts[4].x - pts[8].x, pts[4].y - pts[8].y) / (palm * scale);
  return Math.max(seen, 0.62 * gap3(world[4], world[8]) / palm);
}
// In a fist the thumb also touches the index finger, but the index tip is tucked in.
export const isTucked = (w) => gap3(w[8], w[0]) < 0.98 * gap3(w[9], w[0]);

export class HandTracker {
  constructor() { this.slots = [null, null]; this.reference = 0; }

  // place maps a normalised landmark to screen pixels.
  update(result, place, now) {
    const seen = (result.landmarks || []).slice(0, 2).map((lm, i) => ({ pts: lm.map(place), world: result.worldLandmarks[i] }));
    // Match by position, since left/right labels can swap between frames.
    const pairs = [];
    seen.forEach((s, i) => this.slots.forEach((h, j) => {
      if (h) pairs.push([Math.hypot(s.pts[9].x - h.pts[9].x, s.pts[9].y - h.pts[9].y), i, j]);
    }));
    pairs.sort((a, b) => a[0] - b[0]);
    const slotOf = {}, used = new Set();
    for (const [d, i, j] of pairs)
      if (!(i in slotOf) && !used.has(j) && d < Math.max(160, this.slots[j].size * 2.5)) { slotOf[i] = j; used.add(j); }
    // A hand that is carrying something is given longer to reappear.
    this.slots.forEach((h, j) => { if (h && !used.has(j) && now - h.seenAt > (h.held ? 450 : 180)) this.slots[j] = null; });

    seen.forEach((s, i) => {
      let j = slotOf[i];
      if (j === undefined) {
        j = this.slots.findIndex((h) => !h);
        if (j < 0) return;
        this.slots[j] = {
          id: j, pts: s.pts, seenAt: now - 33, out: [false, false, false, false, false],
          fxy: s.pts.map(() => [new Smooth(), new Smooth()]), fz: TIPS.map(() => new Smooth(1, 0.004)),
          fScale: new Smooth(1, 0.0004), fHand: new Smooth(1, 0.004), fGap: new Smooth(5, 1.5), near: 0, solid: false,
          pinch: false, pinchStart: false, openAt: -1e9, closing: 0, opening: 0,
        };
      }
      this.read(this.slots[j], s, now);
    });
    return this.hands;
  }

  read(h, { pts, world: w }, now) {
    const dt = clamp((now - h.seenAt) / 1000, 0.008, 0.1);
    h.seenAt = now;
    h.pts = pts.map((p, k) => ({ x: h.fxy[k][0].to(p.x, dt), y: h.fxy[k][1].to(p.y, dt) }));
    const P = h.pts;

    // Pixels per metre, from every palm bone, so turning the hand does not change it.
    let px = 0, m = 0;
    for (const a of PALM) for (const b of PALM) if (a < b) {
      px += Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
      m += Math.hypot(w[a].x - w[b].x, w[a].y - w[b].y);
    }
    h.scale = h.fScale.to(px / (m || 1), dt);
    h.size = Math.max(h.scale * gap3(w[0], w[9]), 20); // palm length on screen
    // Bigger than usual means closer to the camera.
    this.reference = this.reference ? lerp(this.reference, h.scale, 1 - Math.exp(-dt / 4)) : h.scale;
    const room = Math.min(view.W, view.H) * 0.4;
    const handZ = h.fHand.to(clamp(view.D * (1 - this.reference / h.scale), -room, room), dt);

    const centre = PALM.reduce((s, k) => s + w[k].z, 0) / PALM.length;
    h.tips = TIPS.map((k, f) => {
      const z = h.fz[f].to(handZ - clamp((w[k].z - centre) * h.scale, -room, room) * 0.9, dt);
      return { x: P[k].x, y: P[k].y, z, at: lift(P[k].x, P[k].y, z) };
    });
    h.out = h.out.map((was, f) => fingerOut(w, f, was));

    // Palm orientation, mirrored like the picture.
    const v = (a, b) => [-(w[b].x - w[a].x), -(w[b].y - w[a].y), -(w[b].z - w[a].z)];
    const up = unit(v(0, 9)), out = unit(cross(v(5, 17), up)), turn = qaxes(cross(up, out), up, out);
    h.turn = h.turn ? qmix(h.turn, turn, 1 - Math.exp(-dt * 13)) : turn;

    // Pinch: must come from an open hand, must last a moment, and is not a fist.
    const gap = h.gap = h.fGap.to(pinchGap(pts, w, h.scale), dt), ms = dt * 1000;
    if (gap > OPEN) h.openAt = now;
    if (!h.pinch) {
      const near = gap < CLOSE && !isTucked(w) && now - h.openAt < 1200;
      h.closing = near ? h.closing + ms : 0;
      if (near && (gap < CLOSE_SURE || h.closing > CLOSE_MS)) { h.pinch = h.pinchStart = true; h.opening = 0; }
    } else {
      h.opening = gap > OPEN ? h.opening + ms : 0;
      if (gap > OPEN_SURE || h.opening > OPEN_MS) { h.pinch = false; h.closing = 0; }
    }
    // Where the grip is. Once the fingers start to open it rides on the knuckle
    // instead, so letting go does not tug or fling what was held.
    const knuckle = lift(P[5].x, P[5].y, handZ), between = mid(h.tips[0].at, h.tips[1].at);
    if (!h.pinch || gap < 0.2 || !h.grip || h.pinchStart) h.grip = sub(between, knuckle);
    else if (gap < CLOSE) h.grip = mix(h.grip, sub(between, knuckle), 0.2);
    h.pinchAt = h.pinch ? add(knuckle, h.grip) : between;

    // Fists and quick swipes hit the glass. A slow open hand passes through, so that
    // it can reach in and pinch. Speed is in palm lengths per second.
    const speed = Math.hypot(h.fxy[9][0].speed, h.fxy[9][1].speed) / h.size;
    h.solid = !h.pinch && h.near < 0.5 && (!h.out.some(Boolean) || speed > (h.solid ? 3 : 5.5));

    // 0..1 progress toward a pinch, shown as light on the two fingertips.
    h.near = h.pinch ? 1 : now - h.openAt < 1200 && !isTucked(w) ? clamp((0.62 - gap) / (0.62 - CLOSE), 0, 0.9) : 0;
  }
  get hands() { return this.slots.filter(Boolean); }
}
