// Small vector, quaternion and polygon helpers. 3D points are [x, y, z] in CSS
// pixels: origin at the middle of the screen, y up, z toward the viewer.
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => mul(a, 1 / (len(a) || 1));
export const mix = (a, b, t) => add(a, mul(sub(b, a), t));
export const mid = (a, b) => mul(add(a, b), 0.5);

// Quaternions are [x, y, z, w].
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const qrot = (q, v) => {
  const t = mul(cross(q, v), 2);
  return add(add(v, mul(t, q[3])), cross(q, t));
};
export const qnorm = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
export const qmix = (a, b, t) => {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  return qnorm(a.map((v, i) => lerp(v, b[i] * s, t)));
};
// Rotation vector (axis times angle) that takes a to b.
export const qdelta = (a, b) => {
  let d = qmul(b, qinv(a));
  if (d[3] < 0) d = d.map((v) => -v);
  const s = Math.hypot(d[0], d[1], d[2]);
  return s < 1e-6 ? [0, 0, 0] : mul(d, 2 * Math.atan2(s, d[3]) / s);
};
// Rotation whose axes are the three given orthonormal vectors.
export const qaxes = (x, y, z) => {
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
};
// Frame facing along n, with "up" as close to the given direction as possible.
export const facing = (n, up = [0, 1, 0]) => {
  const z = unit(n);
  let x = cross(up, z);
  x = len(x) < 1e-3 ? [1, 0, 0] : unit(x);
  return qaxes(x, cross(z, x), z);
};

// The screen: a perspective camera placed so that z = 0 lands exactly on CSS pixels.
export const view = { W: 1, H: 1, D: 1 };
export const lift = (x, y, z) => { const k = (view.D - z) / view.D; return [(x - view.W / 2) * k, (view.H / 2 - y) * k, z]; };
export const project = (p) => { const k = view.D / Math.max(view.D - p[2], 1); return { x: view.W / 2 + p[0] * k, y: view.H / 2 - p[1] * k }; };

// Convex hull of {x, y} points, counter-clockwise when y points up.
export function hull(points) {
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
export function area(p) {
  let s = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; });
  return Math.abs(s) / 2;
}
// Distance from q to a convex polygon; 0 when inside.
export function gapTo(poly, q) {
  let best = Infinity, sides = 0;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], ex = b.x - a.x, ey = b.y - a.y, wx = q.x - a.x, wy = q.y - a.y;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1);
    best = Math.min(best, Math.hypot(wx - ex * t, wy - ey * t));
    sides += Math.sign(ex * wy - ey * wx);
  });
  return poly.length > 2 && Math.abs(sides) === poly.length ? 0 : best;
}
