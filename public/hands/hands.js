// Turns raw MediaPipe landmarks into steady hands: smoothed points in screen
// pixels, which fingers are out, and a clean pinch on/off.

const TIPS = [4, 8, 12, 16, 20];
const GRACE = 180; // ms a hand survives without being seen
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

// One Euro filter: heavy smoothing at rest, little lag when moving fast.
class Smooth {
  constructor() { this.v = null; this.speed = 0; }
  to(x, dt) {
    if (this.v === null) return (this.v = x);
    const k = (hz) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
    this.speed += k(1.5) * ((x - this.v) / dt - this.speed);
    return (this.v += k(1.8 + 0.018 * Math.abs(this.speed)) * (x - this.v));
  }
}

function fingerOut(w, i, was) {
  if (i === 0) { // thumb: how far the tip stands off the index knuckle
    const palm = dist(w[0], w[9]) || 1;
    return dist(w[4], w[5]) / palm > (was ? 0.42 : 0.55);
  }
  const m = w[1 + i * 4], p = w[2 + i * 4], t = w[4 + i * 4];
  const a = [p.x - m.x, p.y - m.y, p.z - m.z], b = [t.x - p.x, t.y - p.y, t.z - p.z];
  const c = (a[0]*b[0] + a[1]*b[1] + a[2]*b[2]) / ((Math.hypot(...a) * Math.hypot(...b)) || 1);
  return c > (was ? 0.25 : 0.55);
}

export class HandTracker {
  constructor() { this.slots = [null, null]; }

  // project maps a normalised landmark to screen pixels.
  update(result, project, now) {
    const seen = (result.landmarks || []).slice(0, 2).map((lm, i) => ({
      pts: lm.map(project), world: result.worldLandmarks[i],
    }));
    // Match by position, since left/right labels can swap between frames.
    const pairs = [];
    seen.forEach((s, i) => this.slots.forEach((h, j) => {
      if (h) pairs.push([Math.hypot(s.pts[9].x - h.pts[9].x, s.pts[9].y - h.pts[9].y), i, j]);
    }));
    pairs.sort((a, b) => a[0] - b[0]);
    const slotOf = {}, used = new Set();
    for (const [d, i, j] of pairs)
      if (!(i in slotOf) && !used.has(j) && d < Math.max(160, this.slots[j].size * 2.5)) { slotOf[i] = j; used.add(j); }

    this.slots.forEach((h, j) => { if (h && !used.has(j) && now - h.seenAt > GRACE) this.slots[j] = null; });

    seen.forEach((s, i) => {
      let j = slotOf[i];
      if (j === undefined) {
        j = this.slots.findIndex((h) => !h);
        if (j < 0) return;
        this.slots[j] = { id: j, pts: s.pts, filters: s.pts.map(() => [new Smooth(), new Smooth()]),
          out: [0,0,0,0,0].map(() => false), pinch: false, pinchStart: false, seenAt: now - 33, born: now };
      }
      const h = this.slots[j], dt = Math.min(Math.max((now - h.seenAt) / 1000, 0.008), 0.1);
      h.seenAt = now;
      h.pts = s.pts.map((p, k) => ({ x: h.filters[k][0].to(p.x, dt), y: h.filters[k][1].to(p.y, dt) }));
      const P = h.pts, w = s.world;
      h.size = Math.max(dist(P[0], P[9]), dist(P[5], P[17]) * 1.25, 20);
      h.angle = Math.atan2(P[9].y - P[0].y, P[9].x - P[0].x);
      h.tips = TIPS.map((k) => P[k]);
      h.out = h.out.map((was, k) => fingerOut(w, k, was));
      h.pinchAt = { x: (P[4].x + P[8].x) / 2, y: (P[4].y + P[8].y) / 2 };
      const gap = dist(w[4], w[8]) / (dist(w[0], w[9]) || 1);
      // A pinch is a hand seen open that then closes. A relaxed hand that merely
      // has its thumb near the index finger does not count.
      if (gap > 0.38) h.armed = true;
      const on = !!h.armed && gap < (h.pinch ? 0.38 : 0.24);
      if (on && !h.pinch) h.pinchStart = true; // cleared by whoever handles it
      h.pinch = on;
    });
    return this.hands;
  }
  get hands() { return this.slots.filter(Boolean); }
}
