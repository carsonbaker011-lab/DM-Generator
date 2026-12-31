/* Controller, keyboard and touch input, merged into one set of flight controls. */
const BTN = ['cross', 'circle', 'square', 'triangle', 'l1', 'r1', 'l2', 'r2', 'share', 'options', 'l3', 'r3', 'up', 'down', 'left', 'right', 'ps', 'pad'];
class Input {
  constructor() {
    this.keys = new Set(); this.now = {}; this.was = {}; this.hit = {}; this.axes = [0, 0, 0, 0]; this.l2 = this.r2 = 0; this.pad = null; this.blocked = false; this.last = 'keys'; this.invert = false;
    this.touch = { x: 0, y: 0, rud: 0, thr: null, btn: new Set(), look: [0, 0] }; this.rep = {}; this.onchange = () => {};
    const map = { Enter: 'cross', Escape: 'options', Backspace: 'circle', KeyC: 'triangle', KeyG: 'circle', KeyF: 'down', KeyV: 'up', KeyP: 'square', KeyR: 'share', KeyH: 'pad', KeyX: 'l3', Tab: 'none' }; this.map = map;
    addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input')) return; if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); this.kq = this.kq || new Set(); if (map[e.code]) this.kq.add(map[e.code]); } this.use('keys'); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    addEventListener('gamepadconnected', e => { this.pick(); this.onchange(true, e.gamepad.id); }); addEventListener('gamepaddisconnected', e => { this.pick(); this.onchange(false, e.gamepad.id); });
  }
  use(k) { if (this.last !== k) { this.last = k; document.body.dataset.input = k; } }
  pick() {
    let l = []; try { l = navigator.getGamepads ? [...navigator.getGamepads()] : []; this.blocked = !navigator.getGamepads; } catch (e) { this.blocked = true; }
    const p = l.filter(g => g && g.connected && g.axes.length >= 2); const sony = g => /054c|dualshock|dualsense|wireless controller|playstation/i.test(g.id); this.pad = p.find(g => this.pad && g.index === this.pad.index) || p.find(sony) || p[0] || null; return this.pad;
  }
  read(g) { // normalise to the standard layout; older browsers report a DualShock 4 in raw order
    const b = g.buttons.map(x => typeof x === 'object' ? x.value : x), a = [...g.axes]; if (g.mapping === 'standard' || !/054c|wireless controller|dualshock|playstation/i.test(g.id)) return { a: [a[0] || 0, a[1] || 0, a[2] || 0, a[3] || 0], b };
    const o = new Array(18).fill(0), hat = a.length > 9 ? a[9] : 2; [2, 0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17].forEach((t, i) => o[t] = b[i] || 0);
    if (a.length >= 6) { o[6] = Math.max(o[6], (a[3] + 1) / 2 * (this.raw3 = this.raw3 || a[3] !== 0 ? 1 : 0)); o[7] = Math.max(o[7], (a[4] + 1) / 2 * (this.raw4 = this.raw4 || a[4] !== 0 ? 1 : 0)); }
    if (hat <= 1.01) { const d = Math.round((hat + 1) * 3.5); if ([7, 0, 1].includes(d)) o[12] = 1; if ([1, 2, 3].includes(d)) o[15] = 1; if ([3, 4, 5].includes(d)) o[13] = 1; if ([5, 6, 7].includes(d)) o[14] = 1; } else for (let i = 14; i < 18; i++) if (b[i]) o[i - 2] = b[i];
    return { a: [a[0], a[1], a[2], a.length >= 6 ? a[5] : a[3]], b: o };
  }
  poll(dt) {
    const g = this.pick(), n = {}; let ax = [0, 0, 0, 0]; this.l2 = this.r2 = 0;
    const dz = (x, y) => { const m = Math.hypot(x, y); if (m < .12) return [0, 0]; const k = Math.min(1, (m - .12) / .85) / m; return [x * k, y * k]; };
    if (g) { const r = this.read(g); ax = [...dz(r.a[0], r.a[1]), ...dz(r.a[2], r.a[3])]; BTN.forEach((k, i) => { if (r.b[i] > .5) n[k] = 1; }); this.l2 = r.b[6] > .06 ? r.b[6] : 0; this.r2 = r.b[7] > .06 ? r.b[7] : 0; if (ax.some(v => v) || Object.keys(n).length || this.l2 || this.r2) this.use('pad'); }
    this.axes = ax; for (const b of this.touch.btn) n[b] = 1;
    const K = c => this.keys.has(c) ? 1 : 0; this.kx = lerp(this.kx || 0, K('ArrowRight') + K('KeyD') - K('ArrowLeft') - K('KeyA'), Math.min(1, dt * 7)); this.ky = lerp(this.ky || 0, K('ArrowDown') + K('KeyS') - K('ArrowUp') - K('KeyW'), Math.min(1, dt * 7)); this.kr = lerp(this.kr || 0, K('KeyE') - K('KeyQ'), Math.min(1, dt * 7));
    this.hit = {}; for (const k of BTN) if (n[k] && !this.now[k]) this.hit[k] = 1; if (this.kq) { for (const k of this.kq) this.hit[k] = 1; this.kq.clear(); } this.now = n;
    // menu direction with auto-repeat
    const dir = { up: n.up || ax[1] < -.55 || K('ArrowUp'), down: n.down || ax[1] > .55 || K('ArrowDown'), left: n.left || ax[0] < -.55 || K('ArrowLeft'), right: n.right || ax[0] > .55 || K('ArrowRight') }; this.nav = {}; const t = performance.now(); for (const k in dir) { if (!dir[k]) this.rep[k] = 0; else if (!this.rep[k]) { this.nav[k] = 1; this.rep[k] = t + 380; } else if (t > this.rep[k]) { this.nav[k] = 1; this.rep[k] = t + 130; } }
  }
  flight() {
    const ex = (v, e = 1.55) => Math.sign(v) * Math.pow(Math.min(1, Math.abs(v)), e), K = c => this.keys.has(c) ? 1 : 0, T = this.touch, py = clamp(ex(this.axes[1]) + this.ky * .8 + ex(T.y, 1.35), -1, 1) * (this.invert ? -1 : 1), z = v => Math.abs(v) < .012 ? 0 : v;
    return { pitch: z(py), roll: z(clamp(ex(this.axes[0]) + this.kx * .85 + ex(T.x, 1.35), -1, 1)), yaw: z(clamp((this.now.r1 || 0) - (this.now.l1 || 0) + this.kr + T.rud, -1, 1)), up: Math.max(this.r2, K('ShiftLeft') || K('ShiftRight') || K('Equal')), dn: Math.max(this.l2, K('ControlLeft') || K('Minus') || K('KeyZ')), brake: this.now.cross || K('Space') || K('KeyB') ? 1 : 0, lx: clamp(this.axes[2] + T.look[0], -1, 1), ly: clamp(this.axes[3] + T.look[1], -1, 1), smoke: this.now.l3 || K('KeyX') };
  }
  rumble(strong, weak, ms) { const v = this.pad && this.pad.vibrationActuator; if (v && v.playEffect && this.last === 'pad') try { v.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch(() => {}); } catch (e) {} }
}
