/* Flight model: a rigid body with aerodynamic, engine and landing-gear forces.
   Body axes: +x right wing, +y up, -z nose. World: -z north, +x east. SI units. */
const D2R = Math.PI / 180, KT = 1.94384, FT = 3.28084, G = 9.81;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const PLANES = [
  { id: 'trainer', name: 'Kestrel trainer', blurb: 'High-wing four-seater. Slow, stable and easy to land.',
    mass: 1050, S: 16.2, b: 11, c: 1.47, Ip: 1825, Iy: 2667, Ir: 1285,
    CL0: .30, CLa: 4.9, stall: 16 * D2R, CD0: .030, k: .054, flapCL: .75, flapCD: .055, gearCD: 0,
    Cma: .9, Cmq: 14, Cmde: 1.0, trimA: 2.2 * D2R, Clda: .11, Clp: .48, Clb: .06, Cnb: .075, Cnr: .13, Cndr: .07,
    power: 138000, thrust: 2900, maxP: 1.15, maxQ: .42, retract: false, jet: false,
    vr: 55, vApp: 65, vne: 163, eye: [-.28, .52, -.35],
    gear: [[0, -1.18, -1.75], [-1.25, -1.18, .45], [1.25, -1.18, .45]],
    hull: [[0, -.55, -2.7], [0, 0, 4.4], [0, .85, 0], [-5.4, .9, 0], [5.4, .9, 0], [0, 1.5, 4.7]] },
  { id: 'stunt', name: 'Firecrest aerobat', blurb: 'Light, over-powered stunt plane. Rolls in under a second.',
    mass: 760, S: 10.6, b: 7.9, c: 1.35, Ip: 1000, Iy: 1350, Ir: 520,
    CL0: .06, CLa: 5.0, stall: 18 * D2R, CD0: .032, k: .065, flapCL: .45, flapCD: .05, gearCD: 0,
    Cma: .55, Cmq: 11, Cmde: 1.25, trimA: 2.0 * D2R, Clda: .28, Clp: .42, Clb: .02, Cnb: .08, Cnr: .14, Cndr: .1,
    power: 250000, thrust: 6200, maxP: 4.4, maxQ: 1.25, retract: false, jet: false,
    vr: 65, vApp: 78, vne: 225, eye: [0, .72, .35],
    gear: [[0, -1.12, -1.7], [-1.0, -1.12, .5], [1.0, -1.12, .5]],
    hull: [[0, -.5, -2.6], [0, .1, 3.6], [0, 1, .5], [-3.9, -.15, 0], [3.9, -.15, 0], [0, 1.3, 3.9]] },
  { id: 'jet', name: 'Merlin jet', blurb: 'Fast jet with afterburner and retractable gear.',
    mass: 5600, S: 18.5, b: 9.4, c: 2.2, Ip: 26000, Iy: 31000, Ir: 6500,
    CL0: .12, CLa: 4.3, stall: 21 * D2R, CD0: .021, k: .095, flapCL: .6, flapCD: .06, gearCD: .025,
    Cma: .5, Cmq: 12, Cmde: 1.1, trimA: 2.4 * D2R, Clda: .13, Clp: .36, Clb: .05, Cnb: .12, Cnr: .22, Cndr: .09,
    power: 0, thrust: 30000, burner: 24000, maxP: 3.4, maxQ: .62, retract: true, jet: true,
    vr: 120, vApp: 135, vne: 640, eye: [0, .92, -2.5],
    gear: [[0, -1.6, -3.4], [-1.35, -1.6, 1.0], [1.35, -1.6, 1.0]],
    hull: [[0, -.6, -5.4], [0, -.1, 4.4], [0, 1.2, -2.4], [-4.6, .05, 1.6], [4.6, .05, 1.6], [0, 2.5, 5]] }
];

class Aircraft {
  constructor(spec, env) {
    this.s = spec; this.env = env;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.w = new THREE.Vector3();
    this.fwd = new THREE.Vector3(); this.up = new THREE.Vector3(); this.right = new THREE.Vector3();
    this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._F = new THREE.Vector3(); this._T = new THREE.Vector3(); this._qi = new THREE.Quaternion(); this._wv = new THREE.Vector3();
    this.reset(0, 100, 0, 0, 50);
  }
  reset(x, y, z, hdg, speed, gamma = 0) {
    this.pos.set(x, y, z);
    const pitch = gamma + (speed > 5 ? this.s.trimA : 0);
    this.q.setFromEuler(new THREE.Euler(pitch, -hdg, 0, 'YXZ'));
    this.vel.set(Math.sin(hdg) * Math.cos(gamma), Math.sin(gamma), -Math.cos(hdg) * Math.cos(gamma)).multiplyScalar(speed);
    this.w.set(0, 0, 0);
    this.thr = 0; this.eng = 0; this.flaps = 0; this.flapT = 0; this.gearT = 1; this.gearP = 1; this.trim = 0;
    this.de = this.da = this.dr = 0; this.crashed = null; this.ap = null;
    this.gammaHold = gamma; this.bankHold = 0; this.track = speed > 5 ? hdg : null; this.airT = speed > 5 ? 10 : 0; this.wheels = 0; this.touch = null;
    this.gust = new THREE.Vector3(); this.nz = 1; this.stalled = false; this.t = 0;
    this.derive();
  }
  derive() {
    this.fwd.set(0, 0, -1).applyQuaternion(this.q); this.up.set(0, 1, 0).applyQuaternion(this.q); this.right.set(1, 0, 0).applyQuaternion(this.q);
    this.pitch = Math.asin(clamp(this.fwd.y, -1, 1));
    this.bank = Math.atan2(-this.right.y, this.up.y);
    this.hdg = (Math.atan2(this.fwd.x, -this.fwd.z) + Math.PI * 2) % (Math.PI * 2);
    this.agl = this.pos.y - Math.max(0, this.env.height(this.pos.x, this.pos.z));
    this.gs = Math.hypot(this.vel.x, this.vel.z);
  }
  /* c: {pitch, roll, yaw} in -1..1, brake 0..1; throttle, flaps and gear live on the aircraft */
  update(dt, c, assisted) {
    if (this.crashed) return;
    const n = Math.max(1, Math.ceil(dt / (1 / 150))), h = dt / n;
    this.flaps += clamp(this.flapT - this.flaps, -dt * .4, dt * .4);
    this.gearP += clamp(this.gearT - this.gearP, -dt * .45, dt * .45);
    this.eng += (this.thr - this.eng) * Math.min(1, dt * (this.s.jet ? .9 : 3));
    const e = this.env; this.t += dt;
    if (e.turb > 0) {                          // smoothly wandering gusts
      const k = Math.exp(-dt / 1.6), a = e.turb * 3.2 * Math.sqrt(1 - k * k);
      for (const ax of ['x', 'y', 'z']) this.gust[ax] = this.gust[ax] * k + (Math.random() + Math.random() + Math.random() - 1.5) * 2 * a * (ax === 'y' ? .6 : 1);
    } else this.gust.multiplyScalar(.95);
    for (let i = 0; i < n && !this.crashed; i++) this.step(h, c, assisted);
    this.derive();
    this.airT = this.wheels ? 0 : this.airT + dt;
  }
  step(dt, c, assisted) {
    const s = this.s, F = this._F, T = this._T, a = this._a, b = this._b, w = this.w;
    this._qi.copy(this.q).invert();
    this.fwd.set(0, 0, -1).applyQuaternion(this.q); this.up.set(0, 1, 0).applyQuaternion(this.q); this.right.set(1, 0, 0).applyQuaternion(this.q);
    const bank = Math.atan2(-this.right.y, this.up.y), sinTh = this.fwd.y;
    const agl = this.pos.y - Math.max(0, this.env.height(this.pos.x, this.pos.z));
    // relative wind
    const wk = clamp(.45 + agl / 300, .45, 1);
    const wind = this._wv.copy(this.env.wind).multiplyScalar(wk).addScaledVector(this.gust, clamp(agl / 30, 0, 1));
    const vb = a.copy(this.vel).sub(wind).applyQuaternion(this._qi);
    const V = Math.max(vb.length(), .1), u = -vb.z;
    const alpha = Math.atan2(-vb.y, u), beta = Math.asin(clamp(vb.x / V, -1, 1));
    const rho = 1.225 * Math.exp(-this.pos.y / 9000), Q = .5 * rho * V * V, QS = Q * s.S;
    this.V = V; this.ias = V * Math.sqrt(rho / 1.225); this.alpha = alpha; this.beta = beta;
    // lift and drag, blending into a flat plate past the stall
    const stall = s.stall - this.flaps * 2 * D2R;
    const lin = s.CL0 + s.CLa * alpha + s.flapCL * this.flaps;
    const plate = 1.05 * Math.sin(2 * alpha), sig = sstep(stall, stall + 7 * D2R, Math.abs(alpha));
    const CL = lerp(lin, plate, sig);
    const ge = 1 - .35 * Math.exp(-agl / (s.b * .28));       // ground effect
    const mach = V / 340, wave = mach > .88 ? (mach - .88) * .35 : 0;
    const CD = s.CD0 + s.k * CL * CL * ge * (1 - sig) + sig * 1.6 * Math.sin(alpha) ** 2 + s.flapCD * this.flaps + s.gearCD * this.gearP + .35 * beta * beta + wave;
    this.stalled = Math.abs(alpha) > stall * .93 && V > 12 && this.wheels === 0;
    const vx = vb.x / V, vy = vb.y / V, vz = vb.z / V, yz = Math.hypot(vy, vz) || 1;
    const L = QS * CL, Dr = QS * CD;
    F.set(-vx * Dr - QS * .9 * beta, -vy * Dr + L * (-vz / yz), -vz * Dr + L * (vy / yz));
    // engine
    let th;
    if (s.jet) th = (this.eng * s.thrust + sstep(.93, 1, this.eng) * s.burner) * Math.pow(rho / 1.225, .75);
    else th = Math.min(s.thrust * (1 - V / 260), s.power * .8 / Math.max(V, 1)) * this.eng * (rho / 1.225);
    F.z -= Math.max(0, th);
    this.thrustN = th;
    // rates: p rolls right, q pitches up, r yaws right
    const q = w.x, r = -w.y, p = -w.z, hb = s.b / (2 * Math.max(V, 8)), hc = s.c / (2 * Math.max(V, 8));
    const eff = 1 - .55 * sig;
    const M0 = QS * s.c * (-s.Cma * (alpha - s.trimA + 1.3 * D2R * this.flaps) - s.Cmq * q * hc * 2);
    const L0 = QS * s.b * (-s.Clb * beta - s.Clp * p * hb + .08 * r * hb * eff + sig * .035 * Math.sin(this.t * 1.7));
    const N0 = QS * s.b * (s.Cnb * beta - s.Cnr * r * hb);
    const Me = QS * s.c * s.Cmde * eff + 1e-3, La = QS * s.b * s.Clda * eff + 1e-3, Nr = QS * s.b * s.Cndr + 1e-3;
    let de = clamp(c.pitch + this.trim, -1, 1), da = c.roll, dr = c.yaw;
    if ((assisted || this.ap) && !this.wheels) {
      const cosB = Math.cos(bank), upright = Math.abs(bank) < 72 * D2R && Math.abs(sinTh) < .8;
      const gamma = Math.asin(clamp(this.vel.y / Math.max(this.vel.length(), 1), -1, 1));
      if (this.ap) {
        this.gammaHold = clamp((this.ap.alt - this.pos.y) / 350, -.12, .14);
        let e = this.ap.hdg - Math.atan2(this.fwd.x, -this.fwd.z); e = Math.atan2(Math.sin(e), Math.cos(e));
        this.bankHold = clamp(e * 1.3, -25 * D2R, 25 * D2R);
      }
      else if (agl < 14 && this.thr < .65) this.gammaHold = Math.min(this.gammaHold, -.012);   // settle onto the runway instead of ballooning
      if (this.ias * KT < s.vr * 1.25 && this.gammaHold > .04) this.gammaHold -= dt * .06;       // ease the nose down before it gets slow
      const held = !this.ap;
      // pitch: the stick asks for a rate; let go and the flight path is held
      const base = upright ? G / Math.max(V, 15) * Math.sin(bank) * Math.tan(clamp(bank, -1.25, 1.25)) : 0;
      const qMax = Math.min(s.maxQ, (s.jet ? 7.5 : 5) * G / Math.max(V, 15));
      let qt;
      if (held && Math.abs(c.pitch) > .02) { qt = c.pitch * qMax + base; this.gammaHold = gamma; }
      else qt = upright ? base + clamp((this.gammaHold - gamma) * 1.6, -.25, .25) / Math.max(cosB, .3) : 0;
      const lim = stall * .84;                                  // stall protection
      if (alpha > lim - .07) qt = Math.min(qt, (lim - alpha) * 3);
      if (alpha < -lim + .07) qt = Math.max(qt, (-lim - alpha) * 3);
      de = clamp((s.Ip * 6 * (qt - q) - M0) / Me, -1, 1);
      // roll
      let pt;
      if (held && Math.abs(c.roll) > .02) { pt = c.roll * s.maxP; this.bankHold = Math.abs(bank) < 4 * D2R ? 0 : bank; this.track = null; }
      else if (upright && held && this.bankHold === 0) {          // wings level: hold the track over the ground, crosswind or not
        const tr = Math.atan2(this.vel.x, -this.vel.z); if (this.track === null && Math.abs(bank) < 2 * D2R) this.track = tr;
        const e = this.track === null ? 0 : Math.atan2(Math.sin(this.track - tr), Math.cos(this.track - tr));
        pt = clamp((clamp(e * 1.6, -.16, .16) - bank) * 2.2, -.6, .6);
      } else pt = upright ? clamp((this.bankHold - bank) * 2.2, -.6, .6) : 0;
      da = clamp((s.Ir * 7 * (pt - p) - L0) / La, -1, 1);
      // yaw: coordinate turns by itself, rudder input asks for sideslip
      const rt = (upright ? G / Math.max(V, 15) * Math.sin(bank) : 0) + 1.8 * (beta + c.yaw * .2);
      dr = clamp((s.Iy * 4 * (rt - r) - N0) / Nr, -1, 1);
    } else if (assisted && this.wheels) {
      const qt = Math.min(c.pitch * s.maxQ * .5, (9.5 * D2R - Math.asin(clamp(sinTh, -1, 1))) * 1.5);   // no tail strikes
      de = c.pitch > .04 ? clamp((s.Ip * 5 * (qt - q) - M0) / Me + c.pitch * .55 * sstep(10 * D2R, 6 * D2R, sinTh), -1, 1) : c.pitch * .3;
      da = clamp(c.roll * .5 - (s.Ir * 4 * p + L0) / La, -1, 1);
      this.gammaHold = Math.max(0, Math.asin(clamp(this.vel.y / Math.max(this.vel.length(), 1), -1, 1))); this.bankHold = 0; this.track = null;
    }
    this.de = de; this.da = da; this.dr = dr;
    const Mm = M0 + Me * de, Lm = L0 + La * da, Nm = N0 + Nr * dr - La * da * .06;
    T.set(Mm, -Nm, -Lm);
    this.nz = F.y / (s.mass * G);
    F.applyQuaternion(this.q);
    F.y -= s.mass * G;
    this.contacts(c, F, T, dt);
    // integrate
    this.vel.addScaledVector(F, dt / s.mass);
    this.pos.addScaledVector(this.vel, dt);
    const Ix = s.Ip, Iy = s.Iy, Iz = s.Ir, wx = w.x, wy = w.y, wz = w.z;
    w.x += (T.x - (Iz - Iy) * wy * wz) / Ix * dt;
    w.y += (T.y - (Ix - Iz) * wz * wx) / Iy * dt;
    w.z += (T.z - (Iy - Ix) * wx * wy) / Iz * dt;
    w.clampLength(0, 8);
    const W = w.length();
    if (W > 1e-6) { this._qi.setFromAxisAngle(b.copy(w).divideScalar(W), W * dt); this.q.multiply(this._qi).normalize(); }
  }
  contacts(c, F, T, dt) {
    const s = this.s, a = this._a, b = this._b, was = this.wheels; let count = 0, hard = 0;
    const pt = this._p || (this._p = new THREE.Vector3()), f = this._f || (this._f = new THREE.Vector3()), qi = this._q2 || (this._q2 = new THREE.Quaternion());
    qi.copy(this.q).invert();
    if (this.pos.y - Math.max(0, this.env.height(this.pos.x, this.pos.z)) > 12) { this.wheels = 0; return; }
    const kS = s.mass * G / (3 * .09), kD = 2 * .55 * Math.sqrt(kS * s.mass / 3);
    const fl = Math.hypot(this.fwd.x, this.fwd.z) || 1, fx = this.fwd.x / fl, fz = this.fwd.z / fl;
    if (this.gearP > .9) for (let i = 0; i < 3; i++) {
      pt.fromArray(s.gear[i]);
      a.copy(pt).applyQuaternion(this.q).add(this.pos);
      const g = this.env.height(a.x, a.z);
      if (g < -.4 && a.y < 0) { this.crash('water'); return; }
      const pen = g - a.y; if (pen <= 0) continue;
      count++;
      b.crossVectors(this.w, pt).applyQuaternion(this.q).add(this.vel);
      hard = Math.min(hard, b.y);
      if (pen > .75) { this.crash('ground'); return; }
      const N = clamp(kS * pen - kD * b.y, 0, s.mass * G * 6);
      const paved = this.env.paved(a.x, a.z);
      let dx = fx, dz = fz;
      if (i === 0) { const st = -c.yaw * lerp(.55, .05, clamp(this.gs / 35, 0, 1)), cs = Math.cos(st), sn = Math.sin(st); dx = fx * cs + fz * sn; dz = fz * cs - fx * sn; }
      const vl = b.x * dx + b.z * dz, vs = -b.x * dz + b.z * dx;
      const mu = (paved ? .018 : .07) + (i ? c.brake * (paved ? .5 : .35) : 0);
      const C = s.mass * 6, Fl = clamp(-vl * C, -mu * N, mu * N), Fs = clamp(-vs * C, -.8 * N, .8 * N);
      f.set(dx * Fl - dz * Fs, N, dz * Fl + dx * Fs);
      F.add(f); T.add(b.crossVectors(pt, f.applyQuaternion(qi)));
    }
    const V = this.vel.length();
    for (const h of s.hull) {
      a.fromArray(h).applyQuaternion(this.q).add(this.pos);
      const g = this.env.height(a.x, a.z);
      if (a.y < Math.max(g, 0)) {
        if (g < 0) { this.crash('water'); return; }
        if (V > 9 || g - a.y > .6) { this.crash('ground'); return; }
        pt.fromArray(h); const N = clamp((g - a.y) * kS * 2 - this.vel.y * kD, 0, s.mass * G * 4);
        f.set(-this.vel.x * s.mass * .5, N, -this.vel.z * s.mass * .5); F.add(f); T.add(b.crossVectors(pt, f.applyQuaternion(qi)));
      }
    }
    if (this.env.obstacle && this.env.obstacle(this.pos)) { this.crash('building'); return; }
    if (count && !was && this.airT > 1.5) {
      this.touch = { vs: hard, bank: Math.atan2(-this.right.y, this.up.y), pitch: this.pitch, speed: this.ias, x: this.pos.x, z: this.pos.z };
      if (hard < -6.2) { this.crash('hard'); return; }
    }
    this.wheels = count;
  }
  crash(why) { this.crashed = why; this.crashVel = this.vel.length(); this.vel.set(0, 0, 0); this.w.set(0, 0, 0); this.wheels = 0; }
}
