// Physics: panes of glass as rigid bodies in a shallow 3D room behind the screen.
import { add, clamp, cross, dot, gapTo, hull, lift, mul, project, qdelta, qinv, qmul, qrot, sub, unit, facing, view, len, lerp, mid } from './math.js';
import { outline } from './glass.js';

const U = 100;              // pixels per physics unit
const DT = 1 / 60, MAX = 14;
const SHAPE = 1, WALL = 2, hand = (id) => 4 << id;
const group = (is, hits) => (is << 16) | hits;
const vec = (a, k = 1 / U) => ({ x: a[0] * k, y: a[1] * k, z: a[2] * k });
const quat = (q) => ({ x: q[0], y: q[1], z: q[2], w: q[3] });
const arr = (v, k = U) => [v.x * k, v.y * k, v.z * k];

export class World {
  constructor(R) {
    this.R = R;
    this.w = new R.World({ x: 0, y: -19, z: 0 });
    this.w.timestep = DT;
    this.panes = []; this.walls = []; this.lag = 0; this.gravity = true; this.onDrop = () => {};
    // Each hand pushes with rods that run straight back from the screen, so a hit
    // lands wherever it looks like it should.
    this.rods = [0, 1].map((id) => ({ on: false, list: [0, 1, 2, 3, 4, 5].map(() => {
      const body = this.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0));
      const col = this.w.createCollider(R.ColliderDesc.capsule(4, 0.1).setRestitution(0.3).setFriction(0.2)
        .setCollisionGroups(group(hand(id), SHAPE)), body);
      body.setEnabled(false);
      return { body, col, at: null, goal: null, r: 10 };
    }) }));
  }

  resize() {
    for (const c of this.walls) this.w.removeCollider(c, false);
    const { W, H } = view, t = 3, box = (x, y, hx, hy) => this.w.createCollider(
      this.R.ColliderDesc.cuboid(hx, hy, 30).setTranslation(x, y, 0).setRestitution(0.35).setFriction(0.5)
        .setCollisionGroups(group(WALL, SHAPE)));
    const w = W / U, h = H / U; // the floor sits just above the buttons
    this.walls = [box(0, -h / 2 - t + 0.92, w * 3, t), box(0, h + t, w * 3, t), box(-w / 2 - t, 0, t, h * 3), box(w / 2 + t, 0, t, h * 3)];
  }

  shell(p) {
    const pts = [];
    for (const q of outline(p.local, p.r, 2)) pts.push(q.x / U, q.y / U, p.thick / 2 / U, q.x / U, q.y / U, -p.thick / 2 / U);
    if (p.col) this.w.removeCollider(p.col, true);
    p.col = this.w.createCollider(this.R.ColliderDesc.convexHull(new Float32Array(pts))
      .setRestitution(0.35).setFriction(0.35).setDensity(1), p.body);
    p.mask = -1;
  }

  // geo: {local: [{x,y}], r, thick, pos, rot}
  add(geo) {
    const body = this.w.createRigidBody(this.R.RigidBodyDesc.dynamic().setTranslation(...geo.pos.map((v) => v / U))
      .setRotation(quat(geo.rot)).setCcdEnabled(true).setCanSleep(false));
    const p = { ...geo, body, holds: [], ignore: new Set(), flash: 1, dying: 0, trail: [] };
    this.shell(p);
    this.panes.push(p);
    const alive = this.panes.filter((q) => !q.dying);
    alive.filter((q) => !q.holds.length && q !== p).slice(0, Math.max(0, alive.length - MAX)).forEach((q) => this.kill(q));
    return p;
  }
  kill(p) {
    if (p.dying) return;
    p.dying = performance.now();
    for (const h of p.holds) h.held = null;
    p.holds = [];
    this.w.removeRigidBody(p.body);
    p.body = null;
  }
  clear() { this.panes.forEach((p) => this.kill(p)); }

  silhouette(p) { return hull(p.local.map((q) => project(add(p.pos, qrot(p.rot, [q.x, q.y, 0]))))); }
  // Closest pane to a screen point, preferring ones in front.
  find(x, y, reach) {
    let best = null, score = reach;
    for (const p of this.panes) {
      if (p.dying || p.holds.length > 1) continue;
      const d = Math.max(0, gapTo(this.silhouette(p), { x, y }) - p.r);
      const s = d - p.pos[2] * 0.001;
      if (d < reach && s < score) { score = s; best = p; }
    }
    return best;
  }

  // ----- holding: one pinch carries and turns, two also resize -----
  grip(p) {
    if (p.holds.length < 2) return { at: p.holds[0].pinchAt, turn: p.holds[0].turn, span: 0 };
    const [a, b] = p.holds, d = sub(b.pinchAt, a.pinchAt), x = unit(d);
    // Steering-wheel frame: the line between the hands, tilted by how the palms lean.
    const lean = add(qrot(a.turn, qrot(p.grab?.lean0 || qinv(a.turn), [0, 0, 1])), qrot(b.turn, qrot(p.grab?.lean1 || qinv(b.turn), [0, 0, 1])));
    return { at: mid(a.pinchAt, b.pinchAt), turn: facing(cross(x, unit(cross(unit(lean), x))), cross(unit(lean), x)), span: Math.max(len(d), 30) };
  }
  regrip(p) {
    p.grab = null;
    if (!p.holds.length) return;
    const two = p.holds.length > 1, lean = two && { lean0: qinv(p.holds[0].turn), lean1: qinv(p.holds[1].turn) };
    p.grab = lean || null;
    const g = this.grip(p), inv = qinv(g.turn);
    p.grab = { ...lean, span: g.span, off: qrot(inv, sub(p.pos, g.at)), rot: qmul(inv, p.rot) };
  }
  take(p, h) { p.holds.push(h); h.held = p; p.ignore.add(h.id); p.flash = Math.max(p.flash, 0.6); this.regrip(p); }
  release(h) {
    const p = h.held;
    h.held = null;
    if (!p || p.dying) return;
    p.holds = p.holds.filter((q) => q !== h);
    this.regrip(p);
    if (p.holds.length) return;
    // Throw with the average motion of the last few steps.
    const n = p.trail.length || 1, sum = (k) => p.trail.reduce((s, t) => add(s, t[k]), [0, 0, 0]);
    let v = mul(sum(0), 1 / n), w = mul(sum(1), 1 / n);
    v[2] *= 0.3;
    if (len(v) < 1.5) { v = [0, 0, 0]; w = mul(w, 0.2); } // set down, not thrown
    v = mul(v, Math.min(1, 26 / (len(v) || 1))); w = mul(w, Math.min(1, 9 / (len(w) || 1)));
    p.body.setLinvel(vec(v, 1), true); p.body.setAngvel(vec(w, 1), true);
    p.trail = []; p.free = 0;
    this.onDrop();
  }
  follow(p) {
    const g = this.grip(p);
    if (g.span && p.grab.span) {
      // Small enough to still turn freely on screen, big enough to grab again.
      const size = Math.max(...p.local.map((q) => Math.hypot(q.x, q.y))) + p.r;
      const k = clamp(g.span / p.grab.span, Math.min(1, 32 / size), Math.max(1, view.W * 0.58 / size));
      if (Math.abs(k - 1) > 0.01) {
        p.local = p.local.map((q) => ({ x: q.x * k, y: q.y * k }));
        p.grab.off = mul(p.grab.off, k); p.grab.span *= k;
        this.shell(p);
      }
    }
    // Ease the pane to the depth of the hands, so it turns about the grip.
    const arm = qrot(g.turn, p.grab.off), room = Math.min(view.W, view.H) * 0.4;
    arm[2] *= 0.95;
    p.grab.off = qrot(qinv(g.turn), arm);
    const goal = add(g.at, arm), spin = qdelta(p.rot, qmul(g.turn, p.grab.rot));
    goal[2] = clamp(goal[2], -room, room);
    let v = mul(sub(goal, p.pos), 1 / U / DT * 0.7), w = mul(spin, 0.45 / DT);
    v = mul(v, Math.min(1, 90 / (len(v) || 1))); w = mul(w, Math.min(1, 22 / (len(w) || 1)));
    p.body.setLinvel(vec(v, 1), true); p.body.setAngvel(vec(w, 1), true);
    p.trail.push([v, w]);
    if (p.trail.length > 6) p.trail.shift();
  }

  // ----- hands as obstacles -----
  setHand(id, h) {
    const rod = this.rods[id];
    if (!h?.solid) { if (rod.on) rod.list.forEach((c) => c.body.setEnabled(false)); rod.on = false; return; }
    const P = h.pts, palm = { x: (P[0].x + P[5].x + P[17].x) / 3, y: (P[0].y + P[5].y + P[17].y) / 3 };
    [...h.tips, palm].forEach((t, k) => {
      const c = rod.list[k], r = k === 5 ? h.size * 0.42 : Math.max(h.size * 0.1, 7);
      if (Math.abs(r / c.r - 1) > 0.1) { c.col.setRadius(r / U); c.r = r; }
      c.goal = { x: t.x, y: t.y };
      if (!rod.on) { c.at = { ...c.goal }; this.moveRod(c, true); c.body.setEnabled(true); }
    });
    if (!rod.on) for (const p of this.panes) if (!p.dying && this.touches(p, rod)) p.ignore.add(id); // already inside
    rod.on = true;
  }
  touches(p, rod) { const s = this.silhouette(p); return rod.list.some((c) => gapTo(s, c.at) < p.r + c.r + 4); }
  moveRod(c, jump) {
    const at = lift(c.at.x, c.at.y, 0), d = unit(sub([0, 0, view.D], at)); // along the line of sight
    const q = [d[2], 0, -d[0], 1 + d[1]], l = Math.hypot(...q), r = quat(q.map((v) => v / l));
    if (jump) { c.body.setTranslation(vec(at), true); c.body.setRotation(r, true); }
    else { c.body.setNextKinematicTranslation(vec(at)); c.body.setNextKinematicRotation(r); }
  }

  step(dt) {
    this.lag = Math.min(this.lag + dt, DT * 4);
    while (this.lag >= DT) {
      this.lag -= DT;
      for (const rod of this.rods) if (rod.on) for (const c of rod.list) {
        c.at.x = lerp(c.at.x, c.goal.x, 0.6); c.at.y = lerp(c.at.y, c.goal.y, 0.6);
        this.moveRod(c);
      }
      for (const p of this.panes) if (!p.dying) this.guide(p);
      this.w.step();
      for (const p of this.panes) if (!p.dying) {
        const t = p.body.translation(), r = p.body.rotation();
        p.pos = arr(t); p.rot = [r.x, r.y, r.z, r.w];
      }
    }
    for (const p of this.panes) p.flash = Math.max(0, p.flash - dt * 1.5);
  }
  guide(p) {
    const held = p.holds.length > 0;
    // A pane just let go of passes through that hand until it is clear of it.
    let hits = held ? SHAPE : SHAPE | WALL;
    if (!held) for (const id of [0, 1]) {
      if (p.ignore.has(id)) {
        if (!this.rods[id].on || !this.touches(p, this.rods[id])) p.ignore.delete(id);
      }
      if (!p.ignore.has(id)) hits |= hand(id);
    }
    if (hits !== p.mask) { p.col.setCollisionGroups(group(SHAPE, hits)); p.mask = hits; }
    p.body.setGravityScale(held || !this.gravity ? 0 : 1, true);
    if (held) return this.follow(p);
    p.body.setLinearDamping(this.gravity ? 0.15 : 1.1);
    // Free to tumble when thrown, then it rights itself so that it lands standing up.
    p.free = (p.free || 0) + DT;
    const upright = this.gravity ? clamp((p.free - 0.25) / 0.5, 0, 1) : 0;
    p.body.setAngularDamping(1 + 5 * upright);
    // Keep panes near the screen, and ease them toward facing it: a sheet lying
    // flat or edge-on would be next to invisible.
    const v = p.body.linvel(), w = arr(p.body.angvel(), 1), n = qrot(p.rot, [0, 0, 1]);
    // With gravity off nothing would bring back a pane that left over the top.
    const over = this.gravity ? 0 : Math.max(0, p.pos[1] - view.H / 2 + 90) / U;
    // Lying flat on the floor it has no room to turn, so float it up while it does.
    const rise = upright * Math.max(0, 1 - Math.abs(n[2]) / 0.5) * 34 * DT;
    p.body.setLinvel({ x: v.x, y: (v.y + rise - over * 25 * DT) * (1 - (over ? 3 : 0) * DT), z: (v.z - p.pos[2] / U * 14 * DT) * (1 - 2.5 * DT) }, true);
    p.body.setAngvel(vec(add(w, mul(cross(n, [0, 0, n[2] < 0 ? -1 : 1]), (6 + 110 * upright) * DT)), 1), true);
  }
}
