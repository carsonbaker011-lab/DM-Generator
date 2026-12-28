// Checks the tilt maths against real 3D phone poses, using the rotation defined in the W3C DeviceOrientation spec: R = Rz(alpha) Rx(beta) Ry(gamma).
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import * as THREE from 'three';
const src = readFileSync(new URL('../src/pad.js', import.meta.url), 'utf8'), body = src.match(/const b = e\.beta[\s\S]*?g = \{[^}]*\};/)[0], rd = src.match(/const read = \(\) => (\(\{.*?\}\));/)[1];
const steer = (e, deg) => new Function('e', 'angle', 'D', `let g; ${body} return ${rd};`)(e, () => deg, Math.PI / 180), V = (x, y, z) => new THREE.Vector3(x, y, z);
// world: x = player's right, y = away from the player, z = up. Build the pose from where the *screen's* right and up edges point.
function pose(turn, lean, deg) {
  const right = V(1, 0, 0), up = V(0, Math.cos(lean), Math.sin(lean)), out = V().crossVectors(right, up); right.applyAxisAngle(out, -turn); up.applyAxisAngle(out, -turn);
  // angle 90: phone turned anticlockwise, its own top edge points to screen-left; 270: the other way round
  const [X, Y] = { 0: [right, up], 90: [up, right.clone().negate()], 270: [up.clone().negate(), right], 180: [right.clone().negate(), up.clone().negate()] }[deg];
  const r = [X.x, Y.x, out.x, X.y, Y.y, out.y, X.z, Y.z, out.z], beta = Math.asin(r[7]), gamma = Math.atan2(-r[6], r[8]); return { beta: beta * 180 / Math.PI, gamma: gamma * 180 / Math.PI };
}
for (const deg of [0, 90, 270, 180]) for (const lean of [.3, .8, 1.3]) {
  const n = steer(pose(0, lean, deg), deg), R = steer(pose(.35, lean, deg), deg), L = steer(pose(-.35, lean, deg), deg), up = steer(pose(0, lean + .2, deg), deg);
  assert(Math.abs(n.r) < 1e-6 && Math.abs(n.p - lean) < 1e-6, 'neutral'); assert(R.r > .05, `turning the phone clockwise steers right (${deg}, ${lean}): ${R.r}`); assert(L.r < -.05, 'anticlockwise steers left'); assert(up.p > n.p + .1, 'top edge toward the player climbs');
}
console.log('tilt maths ok');
