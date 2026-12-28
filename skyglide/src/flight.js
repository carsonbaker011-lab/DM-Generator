import * as THREE from 'three';
const cl = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, ss = THREE.MathUtils.smoothstep;
export const LIMIT = 3150, CEIL = 950;
const shape = v => { const a = Math.abs(v), d = .05; return a < d ? 0 : Math.sign(v) * Math.pow((a - d) / (1 - d), 1.35); };
// Relaxed handling: tilt sets a bank and climb angle, letting go levels the wings.
export class Flight {
  constructor(world) { this.w = world; const s = world.J.start; this.pos = new THREE.Vector3(s.x, s.y, s.z); this.yaw = s.h; this.pitch = 0; this.bank = 0; this.speed = 40; this.ir = this.ip = 0; this.q = new THREE.Quaternion(); this.state = 'fly'; this.t = 0; this.safe = []; this.ghost = 3; this.turned = false; this.orient(); }
  orient() { this.q.setFromEuler(new THREE.Euler(this.pitch, this.yaw, -this.bank, 'YXZ')); }
  step(dt, input) {
    this.t += dt; this.ghost = Math.max(0, this.ghost - dt); if (this.state !== 'fly') return null;
    let r = shape(cl(input.r, -1, 1)), p = shape(cl(input.p, -1, 1)); const P = this.pos, R = Math.hypot(P.x, P.z);
    // edge of the world: ease the plane back toward the middle
    this.turned = false; if (R > LIMIT) { const want = Math.atan2(P.x, P.z), d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)), k = ss(R, LIMIT, LIMIT + 350); if (Math.abs(d) > .35) { r = THREE.MathUtils.lerp(r, -Math.sign(d) * .95, k); this.turned = true; } }
    if (P.y > CEIL - 120) p = Math.min(p, (CEIL - P.y) / 120);
    this.ir = damp(this.ir, r, 5, dt); this.ip = damp(this.ip, p, 5, dt);
    this.bank = damp(this.bank, this.ir * 1.02, 2.6, dt); this.pitch = damp(this.pitch, this.ip * .56 + .012, 2.1, dt);
    this.speed = damp(this.speed, cl(40 - Math.sin(this.pitch) * 26, 30, 60), .8, dt); this.yaw -= Math.tan(this.bank) * 9.81 * 1.5 / this.speed * dt; this.orient();
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.q); P.addScaledVector(f, this.speed * dt); P.y += Math.sin(this.t * .9) * .10 * dt;
    const gy = Math.max(this.w.height(P.x, P.z), 0); this.agl = P.y - gy;
    if (this.ghost <= 0 && this.hit()) { this.state = 'crash'; return 'crash'; }
    if (this.ghost > 0 && this.agl < 14) P.y = gy + 14;
    if (this.agl > 25 && (!this.safe.length || this.t - this.safe[this.safe.length - 1].t > .5)) { this.safe.push({ t: this.t, p: P.clone(), y: this.yaw }); if (this.safe.length > 16) this.safe.shift(); }
    return null;
  }
  hit() {
    const W = this.w, P = this.pos, v = new THREE.Vector3(); if (this.agl < 1.5) return true;
    for (const [x, y, z] of [[0, 0, -2.9], [0, 0, 3], [-4.2, 1.2, -.8], [4.2, 1.2, -.8]]) { v.set(x, y, z).applyQuaternion(this.q).add(P); if (v.y < Math.max(W.height(v.x, v.z), 0) + .25) return true; if (W.hitProp && W.hitProp(v.x, v.y, v.z)) return true; if (W.hitTree && this.agl < 32 && W.hitTree(v.x, v.y, v.z)) return true; if (W.hitBox && W.hitBox(v.x, v.y, v.z, .4)) return true; } return false;
  }
  respawn() { const s = this.safe[Math.max(0, this.safe.length - 9)] || { p: new THREE.Vector3(this.w.J.start.x, this.w.J.start.y, this.w.J.start.z), y: this.w.J.start.h }; this.pos.copy(s.p); this.yaw = s.y; this.pos.y = this.clear(this.pos, this.yaw); this.pitch = this.bank = this.ir = this.ip = 0; this.speed = 40; this.state = 'fly'; this.ghost = 3; this.safe = []; this.orient(); }
  // lowest height that clears everything for the next 500 m
  clear(p, yaw) { let y = p.y; const W = this.w; for (let d = 0; d < 520; d += 12) { const x = p.x - Math.sin(yaw) * d, z = p.z - Math.cos(yaw) * d; y = Math.max(y, W.height(x, z) + 45); if (W.hitBox) while (y < 420 && W.hitBox(x, y - 12, z, 10)) y += 15; if (W.blockers) for (const b of W.blockers) if ((x - b[0]) ** 2 + (z - b[1]) ** 2 < (b[2] + 14) ** 2) y = Math.max(y, b[3] + 16); } return Math.min(y, CEIL - 150); }
}
export class ChaseCam {
  constructor(cam) { this.cam = cam; this.p = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0); this.look = new THREE.Vector3(); this.intro = 0; this.init = false; }
  start(f) { this.intro = 5.5; this.init = false; }
  update(dt, f, t, world) {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(f.q), flat = new THREE.Vector3(-Math.sin(f.yaw), 0, -Math.cos(f.yaw)), dir = fwd.clone().lerp(flat, .45).normalize(), side = new THREE.Vector3(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    const want = f.pos.clone().addScaledVector(dir, -13.2).add(new THREE.Vector3(0, 3.5, 0)).addScaledVector(side, -f.bank * 1.7), aim = f.pos.clone().addScaledVector(fwd, 16).add(new THREE.Vector3(0, 1.3, 0));
    if (this.intro > 0) { this.intro -= dt; const k = ss(1 - this.intro / 5.5, .12, 1), a = (1 - k) * 2.55, R = 13.2 + (1 - k) * 5; const o = f.pos.clone().addScaledVector(dir, -Math.cos(a) * R).addScaledVector(side, Math.sin(a) * R).add(new THREE.Vector3(0, 3.5 - (1 - k) * 2.2, 0)); this.p.copy(o); this.look.lerpVectors(f.pos, aim, k); this.init = true; }
    else if (!this.init) { this.p.copy(want); this.look.copy(aim); this.init = true; }
    else if (f.state === 'fly') { const v = f.speed * dt; this.p.addScaledVector(fwd, v); const e = 1 - Math.exp(-dt * 4.2), e2 = 1 - Math.exp(-dt * 7); this.look.addScaledVector(fwd, v); this.p.lerp(want, e); this.look.lerp(aim, e2); }
    else { this.look.lerp(f.pos, 1 - Math.exp(-dt * 5)); this.p.y += dt * 2.5; }
    const c = this.cam; if (world) { const g = Math.max(world.height(this.p.x, this.p.z), 0) + 1.4; if (this.p.y < g) this.p.y = g; } c.position.copy(this.p);
    this.up.set(0, 1, 0).applyAxisAngle(flat, f.bank * .34 * (this.intro > 0 ? 0 : 1)); c.up.copy(this.up); c.lookAt(this.look); const fov = 60 + (f.speed - 40) * .28; if (Math.abs(fov - c.fov) > .02) { c.fov = damp(c.fov, fov, 2, dt); c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
}
