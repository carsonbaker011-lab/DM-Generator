/* Aircraft exteriors and cockpits, built from lofted sections and canvas textures. -z is the nose. */
const superPt = (t, w, h, n) => { const c = Math.cos(t), s = Math.sin(t); return [w * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), h * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)]; };
/* sections: [z, halfWidth, halfHeight, centreY, squareness] ; u runs right(0) > top(.25) > left(.5) > belly(.75), v runs nose to tail */
function loft(secs, seg = 40, caps = true) {
  const z0 = secs[0][0], L = secs[secs.length - 1][0] - z0, rows = [], P = [], UV = [], I = [], cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < secs.length - 1; i++) for (let k = 0; k < 5; k++) { const a = secs[Math.max(0, i - 1)], b = secs[i], c = secs[i + 1], d = secs[Math.min(secs.length - 1, i + 2)], t = k / 5; rows.push(b.map((_, j) => j === 0 ? lerp(b[0], c[0], t) : cr(a[j], b[j], c[j], d[j], t))); }
  rows.push(secs[secs.length - 1]);
  rows.forEach(r => { for (let j = 0; j <= seg; j++) { const [x, y] = superPt(j / seg * Math.PI * 2, Math.max(.005, r[1]), Math.max(.005, r[2]), r[4]); P.push(x, y + r[3], r[0]); UV.push(j / seg, 1 - (r[0] - z0) / L); } });
  const w = seg + 1; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * w + j; I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  if (caps) for (const e of [0, rows.length - 1]) { const r = rows[e], c = P.length / 3; P.push(0, r[3], r[0]); UV.push(.75, e ? 0 : 1); for (let j = 0; j < seg; j++) e ? I.push(c, e * w + j, e * w + j + 1) : I.push(c, j + 1, j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i < rows.length; i++) { const a = i * w, b = a + seg, v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
const AF = [[1, 0], [.8, .32], [.55, .62], [.3, .8], [.14, .68], [.04, .4], [0, 0], [.04, -.24], [.14, -.36], [.3, -.38], [.55, -.28], [.8, -.13]]; // chordwise, thickness
/* Wing panel through stations [x, y, zLead, chord, thickness]; from/to cut the chord so flaps and ailerons fit behind */
function panel(st, from = 0, to = 1, vertical = false) {
  const pr = AF.map(([c, t]) => [lerp(from, to, from ? c : c), t]); if (from) pr.forEach((p, i) => { const c = AF[i][0]; p[0] = from + (1 - from) * c; p[1] = (AF[i][1] >= 0 ? 1 : -1) * (1 - c) * .42; });
  else if (to < 1) pr.forEach((p, i) => { p[0] = AF[i][0] * to; p[1] = AF[i][1] * (1 - .0) + (AF[i][0] > .9 ? 0 : 0); if (AF[i][0] === 1) p[1] = .12; });
  const P = [], I = [], n = pr.length; for (const s of st) for (const [c, t] of pr) vertical ? P.push(t * s[4], s[0], s[2] + c * s[3]) : P.push(s[0], s[1] + t * s[4], s[2] + c * s[3]);
  for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; I.push(a, a + n, b, b, a + n, b + n); }
  for (const e of [0, st.length - 1]) for (let j = 1; j < n - 1; j++) e ? I.push(e * n, e * n + j + 1, e * n + j) : I.push(0, j, j + 1);
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
const P3 = (o = {}) => hazed(new THREE.MeshStandardMaterial({ roughness: .32, metalness: .05, envMapIntensity: 1, side: THREE.DoubleSide, ...o }));
const mesh = (g, m, x = 0, y = 0, z = 0) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.castShadow = true; k.receiveShadow = true; return k; };
function rod(a, b, r, m, flat = 1) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), k = mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 10), m); k.position.copy(A).add(B).multiplyScalar(.5); k.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); k.scale.x = flat; return k; }
const LIVERY = { trainer: { base: '#f5f4ef', a: '#e8501f', b: '#173f4f', reg: 'N172WW' }, stunt: { base: '#f7c531', a: '#c4202f', b: '#1a1d22', reg: 'N88FX' }, jet: { base: '#d9dfe2', a: '#d6382a', b: '#16384a', reg: 'WW-07' } };

function skin(id, zs, paint) { // colour + roughness canvases for the fuselage
  const W = 2048, H = 2048, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, A = mk(), R = mk(), a = A.getContext('2d'), r = R.getContext('2d'), z0 = zs[0], L = zs[1] - z0, l = LIVERY[id];
  a.fillStyle = l.base; a.fillRect(0, 0, W, H); r.fillStyle = 'rgb(0,95,10)'; r.fillRect(0, 0, W, H);
  const Y = z => (z - z0) / L * H, both = (u0, u1, f) => { f(u0, u1, 1); f(.5 - u0, .5 - u1, -1); if (Math.min(u0, u1) < 0) f(u0 + 1, u1 + 1, 1); };
  const poly = (pts, col, glass) => { for (const g of glass ? [a, r] : [a]) { g.fillStyle = g === r ? 'rgb(0,12,60)' : col; for (const f of [u => u, u => .5 - u, u => u + 1]) { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](f(p[0]) * W, Y(p[1]))); g.closePath(); g.fill(); } } };
  const text = (s, u, z, size, col) => { for (const m of [0, 1]) { a.save(); a.translate((m ? .5 - u : u) * W, Y(z)); a.rotate(m ? Math.PI / 2 : -Math.PI / 2); const k = H / L; a.scale(1, -2.7); a.fillStyle = col; a.font = `700 ${size * k}px "Barlow Condensed",Arial`; a.textAlign = 'center'; a.textBaseline = 'middle'; a.fillText(s, 0, 0); a.restore(); } };
  const line = (z, u0 = 0, u1 = 1) => { a.fillStyle = 'rgba(30,35,40,.28)'; a.fillRect(u0 * W, Y(z), (u1 - u0) * W, 2.5); };
  paint({ poly, text, line, l, a, W, H, Y });
  const t = c => { const q = new THREE.CanvasTexture(c); q.anisotropy = 8; return q; }, map = t(A); map.colorSpace = THREE.SRGBColorSpace; const rm = t(R);
  return P3({ map, roughnessMap: rm, metalnessMap: rm, roughness: 1, metalness: 1, side: THREE.FrontSide });
}
function propDisc(r, col) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128);
  for (let i = 0; i < 2; i++) { g.rotate(Math.PI); const gr = g.createConicGradient ? g.createConicGradient(0, 0, 0) : null; if (gr) { gr.addColorStop(0, 'rgba(25,25,28,.42)'); gr.addColorStop(.16, 'rgba(25,25,28,.05)'); gr.addColorStop(.5, 'rgba(25,25,28,.0)'); gr.addColorStop(1, 'rgba(25,25,28,0)'); g.fillStyle = gr; } else g.fillStyle = 'rgba(25,25,28,.12)'; g.beginPath(); g.arc(0, 0, 124, 0, 7); g.fill(); }
  g.strokeStyle = col; g.globalAlpha = .22; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 118, 0, 7); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.renderOrder = 5; return m;
}
function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

function buildPlane(spec) {
  const id = spec.id, root = new THREE.Group(), body = new THREE.Group(), wings = new THREE.Group(), l = LIVERY[id]; root.add(body, wings);
  const base = P3({ color: l.base }), acc = P3({ color: l.a }), dark = P3({ color: 0x1b1e21, roughness: .75 }), metal = P3({ color: 0xb9bfc4, metalness: .85, roughness: .3 }), rub = P3({ color: 0x141416, roughness: .9 }), glass = P3({ color: 0x0d1a22, roughness: .06, metalness: .6, transparent: true, opacity: .62, depthWrite: false });
  const out = { root, body, wings, ail: [], flaps: [], elev: [], rud: [], gear: [], wheels: [], prop: null, mats: [base, acc, dark, metal, rub, glass] };
  const both = f => { f(1); f(-1); };
  /* a wing half from stations; tip coloured; flap and aileron hinged at 74% chord */
  const wing = (st, ySplit, o = {}) => both(s => {
    const at = x => { let i = 0; while (i < st.length - 2 && x > st[i + 1][0]) i++; const t = (x - st[i][0]) / (st[i + 1][0] - st[i][0]); return st[i].map((v, k) => lerp(v, st[i + 1][k], t)); }, m = a => a.map(q => [q[0] * s, ...q.slice(1)]), a = st[0][0], b = st[st.length - 1][0], tp = a + (b - a) * .87, h = .75;
    const inner = [at(a), ...st.filter(q => q[0] > a && q[0] < tp), at(tp)]; wings.add(mesh(panel(m(inner), 0, h), base), mesh(panel(m([at(tp), ...st.filter(q => q[0] > tp && q[0] < b), at(b)]), 0, tp < b ? 1 : h), acc));
    const cap = at(b), tipm = mesh(new THREE.SphereGeometry(1, 12, 8), acc); tipm.scale.set(.12, cap[4] * .62, cap[3] * .5); tipm.position.set(cap[0] * s, cap[1] + cap[4] * .18, cap[2] + cap[3] * .5); if (!o.sharp) wings.add(tipm);
    const surf = (x0, x1, list, mt) => { const p = at(x0), q = at(x1), g = new THREE.Group(), H = r => [r[0], r[1] + r[4] * .1, r[2] + r[3] * h]; const A = H(p), B = H(q); A[0] *= s; B[0] *= s; g.position.set(...A); const ax = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize().multiplyScalar(s); const k = mesh(panel(m([p, q]), h, 1), mt); k.position.set(-A[0], -A[1], -A[2]); g.add(k); wings.add(g); list.push({ g, ax, s }); };
    surf(a + .02, a + (b - a) * ySplit - .02, out.flaps, base); surf(a + (b - a) * ySplit + .02, tp - .02, out.ail, acc);
  });
  const tail = (st, h, list, mt, vertical) => { const add = s => { const m = st.map(q => vertical ? q : [q[0] * s, ...q.slice(1)]); body.add(mesh(panel(m, 0, h, vertical), mt)); const p = m[0], q = m[m.length - 1], H = r => vertical ? [0, r[0], r[2] + r[3] * h] : [r[0], r[1] + r[4] * .1, r[2] + r[3] * h], A = H(p), B = H(q), g = new THREE.Group(); g.position.set(...A); const k = mesh(panel(m, h, 1, vertical), vertical ? acc : base); k.position.set(-A[0], -A[1], -A[2]); g.add(k); body.add(g); list.push({ g, ax: new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize().multiplyScalar(s), s }); }; vertical ? add(1) : both(add); };
  const wheel = (p, r, w, grp) => { const g = new THREE.Group(); g.position.set(...p); const t = mesh(new THREE.TorusGeometry(r * .7, r * .34, 10, 22).rotateY(Math.PI / 2), rub); t.scale.x = w; const hub = mesh(new THREE.CylinderGeometry(r * .5, r * .5, r * .5, 14).rotateZ(Math.PI / 2), metal); g.add(t, hub); grp.add(g); out.wheels.push(g); return g; };
  const lamp = (x, y, z, c, s = .7) => { const k = new THREE.Sprite(new THREE.SpriteMaterial({ map: buildPlane.glow || (buildPlane.glow = glowTex()), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); k.position.set(x, y, z); k.scale.setScalar(s); k.renderOrder = 6; wings.add(k); return k; };
  if (id === 'trainer') {
    const S = [[-2.45, .30, .30, -.12, 2.3], [-2.3, .46, .40, -.12, 2.6], [-1.7, .54, .46, -.10, 2.8], [-1.25, .57, .50, -.06, 2.9], [-.75, .60, .72, .13, 3], [-.2, .61, .76, .17, 3.1], [.7, .59, .74, .16, 3], [1.5, .46, .58, .17, 2.7], [2.6, .30, .38, .20, 2.3], [3.9, .17, .23, .28, 2.1], [4.75, .05, .14, .34, 2]];
    const m = skin(id, [-2.45, 4.75], ({ poly, text, line, l }) => {
      poly([[-.03, -2.45], [.03, -2.45], [.045, -1], [.03, 1.6], [.07, 4.75], [-.02, 4.75], [-.035, 1.6], [-.02, -1]], l.a); poly([[-.05, -2.45], [-.035, -2.45], [-.03, -1], [-.045, 1.6], [-.03, 4.75], [-.05, 4.75], [-.062, 1.6], [-.045, -1]], l.b);
      poly([[.055, -1.32], [.25, -1.42], [.25, -.72], [.19, -.70], [.075, -.72]], '#0c171d', 1); poly([[.065, -.62], [.158, -.60], [.158, .28], [.062, .28]], '#0c171d', 1); poly([[.062, .38], [.158, .38], [.156, 1.12], [.075, 1.02]], '#0c171d', 1); poly([[.18, 1.42], [.25, 1.32], [.25, 2.02], [.2, 1.9]], '#0c171d', 1);
      line(-1.28); line(-.67, 0, .16); line(-.67, .34, .5); line(.33, 0, .16); line(.33, .34, .5); line(1.9); line(3.1); text(l.reg, .012, 2.85, .3, '#ffffff');
    }); body.add(mesh(loft(S), m)); out.mats.push(m);
    body.add(mesh(loft([[-2.95, .02, .02, -.1, 2], [-2.86, .12, .12, -.1, 2], [-2.62, .2, .2, -.1, 2], [-2.45, .22, .22, -.1, 2]], 24), acc)); both(s => body.add(mesh(new THREE.BoxGeometry(.2, .16, .05), dark, s * .29, -.02, -2.43)));
    wing([[.3, .95, -.85, 1.63, .2], [2.9, .98, -.85, 1.63, .2], [5.45, 1.08, -.72, 1.14, .13]], .5);
    wings.add(mesh(new THREE.BoxGeometry(.7, .16, 1.15), base, 0, .93, -.25));
    both(s => { wings.add(rod([s * .56, -.42, -.12], [s * 2.75, .92, -.3], .055, base)); body.add(rod([s * .45, -.45, .4], [s * 1.25, -.98, .45], .055, base)); const p = mesh(loft([[-.02, .02, .03, 0, 2], [.2, .13, .17, 0, 2.2], [.5, .13, .17, .02, 2.2], [1.0, .03, .05, .05, 2]], 18), acc, s * 1.25, -.96, -.02); body.add(p); wheel([s * 1.25, -1.0, .42], .19, .9, body); });
    body.add(rod([0, -.4, -1.75], [0, -.95, -1.75], .045, metal), mesh(loft([[-.02, .02, .03, 0, 2], [.2, .11, .15, 0, 2.2], [.48, .11, .15, .02, 2.2], [.95, .03, .04, .05, 2]], 18), acc, 0, -1.0, -2.13)); wheel([0, -1.03, -1.75], .16, .9, body);
    tail([[.08, .32, 3.72, 1.0, .11], [1.7, .34, 3.9, .72, .07]], .58, out.elev, base); tail([[.4, 0, 3.2, 1.55, .12], [1.75, 0, 4.1, .82, .07]], .62, out.rud, acc, true);
    out.prop = new THREE.Group(); out.prop.position.set(0, -.1, -2.68); both(s => { const b = mesh(panel([[.1, 0, -.02, .14, .06], [.5, 0, -.09, .17, .035], [.94, 0, -.05, .1, .015]], 0, 1), dark); if (s < 0) b.rotation.z = Math.PI; out.prop.add(b); }); body.add(out.prop); out.disc = propDisc(.97, '#e8c22d'); out.disc.position.copy(out.prop.position); body.add(out.disc);
    out.nav = [lamp(-5.6, 1.1, -.4, 0xff2020), lamp(5.6, 1.1, -.4, 0x20ff50)]; out.beacon = lamp(0, 1.95, 4.4, 0xff2a1a, .6); out.land = lamp(0, -.3, -2.55, 0xfff2d0, 1.6);
  } else if (id === 'stunt') {
    const S = [[-2.35, .34, .33, -.02, 2.2], [-2.15, .47, .42, -.02, 2.4], [-1.5, .50, .47, 0, 2.5], [-.7, .47, .48, .02, 2.5], [.6, .42, .46, .03, 2.4], [1.8, .28, .36, .08, 2.2], [3, .14, .25, .14, 2], [3.85, .04, .16, .2, 2]];
    const m = skin(id, [-2.35, 3.85], ({ poly, text, l, a, W, Y }) => { poly([[-.25, -2.35], [.06, -2.35], [.02, -1.4], [-.03, -.4], [-.02, .8], [.25, 3.4], [.25, 3.85], [-.25, 3.85]], l.a); poly([[.06, -2.35], [.075, -2.35], [.035, -1.4], [-.015, -.4], [-.005, .8], [.25, 3.1], [.25, 3.4], [-.02, .8], [-.03, -.4], [.02, -1.4]], l.b); poly([[.14, -1.55], [.25, -1.65], [.25, -.6], [.17, -.7]], '#1a1d22'); text(l.reg, .02, 1.9, .3, '#fff'); });
    body.add(mesh(loft(S), m)); out.mats.push(m); body.add(mesh(loft([[-2.86, .02, .02, 0, 2], [-2.75, .13, .13, 0, 2], [-2.5, .22, .22, 0, 2], [-2.35, .25, .25, 0, 2]], 24), acc)); both(s => body.add(mesh(new THREE.BoxGeometry(.2, .2, .05), dark, s * .3, .05, -2.33)));
    const can = mesh(loft([[-.65, .05, .05, .42, 2], [-.3, .27, .27, .45, 2.1], [.35, .34, .42, .48, 2.1], [.95, .28, .34, .46, 2.1], [1.6, .05, .08, .42, 2]], 28), glass); can.renderOrder = 3; out.canopy = can; body.add(can);
    wing([[.32, -.2, -.72, 1.6, .24], [3.85, -.14, -.45, .98, .13]], .42);
    both(s => { body.add(rod([s * .3, -.35, .3], [s * 1, -.92, .48], .05, acc)); body.add(mesh(loft([[0, .02, .03, 0, 2], [.2, .12, .16, 0, 2.2], [.5, .11, .15, .02, 2.2], [.95, .03, .04, .05, 2]], 18), acc, s, -.9, .05)); wheel([s, -.95, .5], .18, .9, body); });
    body.add(rod([0, -.35, -1.7], [0, -.9, -1.7], .04, metal)); wheel([0, -.97, -1.7], .15, .9, body);
    tail([[.1, .14, 2.95, .95, .1], [1.45, .14, 3.15, .62, .06]], .55, out.elev, acc); tail([[.3, 0, 2.7, 1.3, .1], [1.5, 0, 3.25, .8, .06]], .58, out.rud, base, true);
    out.prop = new THREE.Group(); out.prop.position.set(0, 0, -2.58); for (let i = 0; i < 3; i++) { const b = mesh(panel([[.12, 0, -.05, .18, .07], [.5, 0, -.1, .2, .04], [.98, 0, -.05, .11, .015]], 0, 1), dark); b.rotation.z = i * 2.094; out.prop.add(b); } body.add(out.prop); out.disc = propDisc(1, '#ffffff'); out.disc.position.copy(out.prop.position); body.add(out.disc);
    out.nav = [lamp(-3.95, -.1, 0, 0xff2020), lamp(3.95, -.1, 0, 0x20ff50)]; out.beacon = lamp(0, 1.65, 3.6, 0xff2a1a, .6); out.land = lamp(0, -.2, -2.45, 0xfff2d0, 1.5);
  } else {
    const S = [[-6.3, .02, .02, -.1, 2], [-5.7, .17, .15, -.08, 2], [-4.4, .38, .36, 0, 2.1], [-3, .5, .52, .06, 2.2], [-1.4, .62, .58, .08, 2.4], [.5, .74, .58, .06, 2.6], [2.4, .66, .54, .06, 2.4], [4, .46, .46, .06, 2.1], [4.8, .38, .38, .06, 2]];
    const m = skin(id, [-6.3, 4.8], ({ poly, text, line, l }) => { poly([[-.25, -6.3], [.75, -6.3], [.75, -5.75], [-.25, -5.75]], '#22282c'); poly([[-.02, -5.75], [.25, -5.75], [.25, -3.2], [.10, -3.6]], '#22303a'); poly([[-.03, -4.9], [.0, -4.9], [.03, 4.8], [-.045, 4.8]], l.a); poly([[-.06, -4.2], [-.045, -4.2], [-.06, 4.8], [-.09, 4.8]], l.b); for (const z of [-4.7, -3, -1.3, .3, 1.8, 3.2, 4.2]) line(z); text(l.reg, .015, -4.05, .3, l.b); });
    body.add(mesh(loft(S), m)); out.mats.push(m);
    const can = mesh(loft([[-4.05, .05, .04, .36, 2], [-3.4, .29, .32, .42, 2.1], [-2.6, .36, .5, .46, 2.1], [-1.5, .34, .48, .46, 2.1], [-.5, .1, .14, .52, 2]], 28), glass); can.renderOrder = 3; out.canopy = can; body.add(can, mesh(new THREE.BoxGeometry(.4, .6, .1), dark, 0, .5, -2.05));
    both(s => { const i = mesh(loft([[-2.1, .22, .32, .04, 3], [-.6, .28, .38, .04, 3], [1, .24, .36, .04, 2.6], [2.8, .06, .15, .05, 2]], 24), base, s * .68); body.add(i, mesh(new THREE.BoxGeometry(.33, .5, .02), dark, s * .68, .04, -2.11)); });
    body.add(mesh(new THREE.CylinderGeometry(.36, .31, .7, 24, 1, true).rotateX(Math.PI / 2), P3({ color: 0x5b5f63, metalness: .9, roughness: .35 }), 0, .06, 5.05), mesh(new THREE.CircleGeometry(.33, 20), dark, 0, .06, 4.82));
    const fl = new THREE.Mesh(new THREE.ConeGeometry(.27, 3.2, 18, 1, true).rotateX(Math.PI / 2).translate(0, .06, 6.9), new THREE.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); const f2 = new THREE.Mesh(new THREE.ConeGeometry(.17, 1.9, 14, 1, true).rotateX(Math.PI / 2).translate(0, .06, 6.2), new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); out.flame = new THREE.Group(); out.flame.add(fl, f2); body.add(out.flame);
    wing([[.6, .02, -1.5, 3.7, .24], [4.55, -.02, 1.0, 1.15, .07]], .46, { sharp: 1 });
    tail([[.4, .04, 3.1, 1.55, .1], [2.2, 0, 4.3, .75, .04]], .5, out.elev, base); tail([[.45, 0, 2.0, 2.5, .14], [2.45, 0, 4.15, 1.0, .05]], .72, out.rud, base, true);
    for (const [x, z, r] of [[0, -3.4, .22], [-1.35, 1, .3], [1.35, 1, .3]]) { const g = new THREE.Group(); g.position.set(x, -.35, z); const L = 1.25 - r; g.add(rod([0, .1, 0], [0, -L, 0], .06, metal), rod([0, .1, -.45], [0, -L * .6, 0], .035, metal)); wheel([.0, -L, 0], r, .85, g); body.add(g); out.gear.push(g); }
    out.nav = [lamp(-4.6, 0, 1.6, 0xff2020), lamp(4.6, 0, 1.6, 0x20ff50)]; out.beacon = lamp(0, 2.55, 5, 0xff2a1a, .6); out.land = lamp(0, -.7, -3.6, 0xfff2d0, 1.8);
  }
  return out;
}
function animatePlane(m, a, dt, t) {
  const rot = (l, ang) => l.g.setRotationFromAxisAngle(l.ax, ang);
  for (const x of m.ail) rot(x, -a.da * .38 * x.s); for (const x of m.flaps) rot(x, a.flaps * .62); for (const x of m.elev) rot(x, -a.de * .42); for (const x of m.rud) rot(x, a.dr * .45);
  if (m.prop) { const sp = a.crashed ? 0 : 6 + a.eng * 60; m.prop.rotation.z -= sp * dt; m.disc.rotation.z -= sp * dt * .21; const b = clamp((sp - 5) / 12, 0, 1); m.disc.material.opacity = b; m.prop.visible = b < .85; }
  if (m.flame) { const b = sstep(.93, 1, a.eng); m.flame.visible = b > .02 && !a.crashed; m.flame.scale.set(1, 1, 1); m.flame.children.forEach((f, i) => f.material.opacity = b * (.55 + .3 * i) * (.8 + .2 * Math.sin(t * 70 + i))); }
  for (let i = 0; i < m.gear.length; i++) { const g = m.gear[i]; g.rotation.x = (1 - a.gearP) * (i ? 1.45 : -1.5); g.visible = a.gearP > .04; }
  if (a.wheels) for (const w of m.wheels) w.rotation.x -= a.gs * dt / .2;
  const n = U.uNight.value > .2 || U.uOver.value > .5; for (const l of m.nav) l.visible = n; m.beacon.visible = (t % 1.1) < .13; m.land.visible = n && a.gearP > .5;
}

/* ================= cockpit ================= */
const PW = 1536, PH = 672;
class Cockpit {
  constructor(spec, world) {
    this.s = spec; this.world = world; this.root = new THREE.Group(); const id = spec.id, r = this.root;
    const mk = () => { const c = document.createElement('canvas'); c.width = PW; c.height = PH; return c; };
    this.cv = mk(); this.g = this.cv.getContext('2d'); this.bg = mk(); this.tx = new THREE.CanvasTexture(this.cv); this.tx.colorSpace = THREE.SRGBColorSpace; this.tx.generateMipmaps = false; this.tx.minFilter = THREE.LinearFilter;
    const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, ...o }), trim = M(id === 'trainer' ? 0x3b352f : 0x24282c), blk = M(0x15171a, { roughness: .95 }), paint = M(LIVERY[id].base, { roughness: .35 }), pa = M(LIVERY[id].a, { roughness: .35 });
    this.panelMat = new THREE.MeshStandardMaterial({ map: this.tx, emissiveMap: this.tx, emissive: 0xffffff, emissiveIntensity: .35, roughness: .75 });
    const add = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.rotation.set(rx, ry, rz); r.add(k); return k; };
    const bar = (a, b, w, d, m) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), k = new THREE.Mesh(new THREE.BoxGeometry(w, A.distanceTo(B), d), m); k.position.copy(A).add(B).multiplyScalar(.5); k.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); r.add(k); return k; };
    const side = id === 'trainer' ? .28 : 0; // the trainer pilot sits left of centre
    const w = id === 'trainer' ? 1.26 : 1.0, h = w * PH / PW, px = side * .86, top = id === 'trainer' ? -.17 : -.19;
    const pan = add(new THREE.PlaneGeometry(w, h), this.panelMat, px, top - h / 2, -.78, -.13);
    // hooded glareshield
    const sh = new THREE.Shape(), hw = w / 2 + .05; sh.moveTo(-hw, -h * .55); sh.bezierCurveTo(-hw, -.02, -hw + .07, .025, -hw + .22, .03); sh.bezierCurveTo(-.2, .05, .2, .05, hw - .22, .03); sh.bezierCurveTo(hw - .07, .025, hw, -.02, hw, -h * .55); sh.lineTo(hw - .035, -h * .55); sh.bezierCurveTo(hw - .035, -.03, hw - .1, -.005, hw - .24, 0); sh.lineTo(-hw + .24, 0); sh.bezierCurveTo(-hw + .1, -.005, -hw + .035, -.03, -hw + .035, -h * .55);
    add(new THREE.ExtrudeGeometry(sh, { depth: .1, bevelEnabled: true, bevelSize: .008, bevelThickness: .01, bevelSegments: 2, curveSegments: 14 }), blk, px, top + .012, -.85);
    add(new THREE.PlaneGeometry(w + .1, .42), blk, px, top + .03, -1.05, -Math.PI / 2 + .1);
    add(new THREE.BoxGeometry(w + .4, .5, .04), trim, px, top - h - .22, -.76, -.2);
    if (id === 'trainer') {
      const xl = -.47, xr = 1.0; bar([xl, -.24, -1.12], [xl + .04, .47, -.5], .05, .05, trim); bar([xr, -.24, -1.12], [xr - .04, .47, -.5], .05, .05, trim); bar([xl, .47, -.5], [xr, .47, -.5], .05, .07, trim); add(new THREE.BoxGeometry(1.5, .04, 1.5), M(0x9b948a), px + .1, .5, .25);
      for (const x of [xl - .01, xr + .01]) { add(new THREE.BoxGeometry(.05, .62, 2), trim, x, -.62, -.1); add(new THREE.BoxGeometry(.05, .8, .05), trim, x, .1, .28); }
      bar([side, .46, -.52], [side, 0.24, -.62], .012, .012, blk); // compass hangs from the windscreen
      add(new THREE.BoxGeometry(.105, .085, .07), blk, side, .2, -.64); const cc = document.createElement('canvas'); cc.width = 192; cc.height = 128; this.cg = cc.getContext('2d'); this.ctx = new THREE.CanvasTexture(cc); this.ctx.colorSpace = THREE.SRGBColorSpace; add(new THREE.PlaneGeometry(.085, .055), new THREE.MeshBasicMaterial({ map: this.ctx }), side, .2, -.604);
      const cowl = loft([[-2.75, .3, .22, 0, 2.4], [-2.55, .46, .34, 0, 2.6], [-1.9, .54, .38, .02, 2.8], [-1.1, .58, .42, .06, 2.9]], 30), cm = new THREE.Mesh(cowl, paint); cm.position.set(side, -.66, -.06); r.add(cm); const st = new THREE.Mesh(new THREE.BoxGeometry(.1, .01, 1.4), pa); st.position.set(side, -.268, -2.1); st.rotation.x = -.035; r.add(st);
    } else {
      const hoop = (z, rr, y) => { const k = new THREE.Mesh(new THREE.TorusGeometry(rr, .016, 8, 40, Math.PI), trim); k.position.set(0, y, z); k.scale.y = 1.05; r.add(k); }; hoop(-.62, .52, -.2); if (id === 'stunt') hoop(.4, .5, -.2);
      for (const x of [-.53, .53]) { add(new THREE.BoxGeometry(.06, .5, 2), trim, x, -.45, -.1); bar([x, -.2, -.62], [x * .55, -.16, -1.15], .025, .025, trim); }
      const cw = id === 'jet' ? [[-3.9, .02, .02, -.1, 2], [-3.2, .17, .15, -.05, 2], [-1.9, .38, .3, 0, 2.1], [-1, .5, .4, .05, 2.2]] : [[-3.1, .3, .25, -.02, 2.2], [-2.8, .46, .38, 0, 2.4], [-1.9, .5, .42, .02, 2.5], [-.9, .48, .42, .04, 2.5]];
      const cm = new THREE.Mesh(loft(cw, 30), id === 'jet' ? M(0x2b3942) : blk); cm.position.set(0, -.68, 0); r.add(cm);
    }
    // controls
    this.yoke = new THREE.Group();
    if (id === 'trainer') { const y = new THREE.Group(); const arc = new THREE.Mesh(new THREE.TorusGeometry(.115, .013, 10, 30, Math.PI * 1.24), blk); arc.rotation.z = Math.PI * .88; y.add(arc); const hub = new THREE.Mesh(new THREE.BoxGeometry(.2, .032, .026), blk); y.add(hub); for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.CapsuleGeometry(.0165, .07, 4, 10), blk); k.position.set(s * .11, .05, 0); k.rotation.z = s * .12; y.add(k); } const sf = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .3, 10).rotateX(Math.PI / 2), M(0xaab0b5, { metalness: .8, roughness: .3 })); sf.position.z = -.15; this.yoke.add(y, sf); this.yokeR = y; this.yoke.position.set(0, -.5, -.57); }
    else { const s = new THREE.Mesh(new THREE.CylinderGeometry(.016, .02, .3, 12), blk); const g = new THREE.Mesh(new THREE.CapsuleGeometry(.026, .08, 4, 12), blk); g.position.y = .17; const b = new THREE.Mesh(new THREE.SphereGeometry(.009, 8, 8), M(0xd12a1a)); b.position.set(0, .225, .012); this.yoke.add(s, g, b); this.yoke.position.set(0, -.74, -.5); }
    r.add(this.yoke);
    this.lever = new THREE.Group(); { const k = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .13, 8).rotateX(Math.PI / 2), M(0xb0b5ba, { metalness: .8, roughness: .3 })), n = new THREE.Mesh(new THREE.SphereGeometry(.022, 14, 10), id === 'trainer' ? blk : pa); n.position.z = .07; this.lever.add(k, n); this.lever.position.set(id === 'trainer' ? side + .03 : -.42, id === 'trainer' ? top - h - .035 : -.5, -.7); } r.add(this.lever);
    if (id === 'jet') { this.hud = document.createElement('canvas'); this.hud.width = 640; this.hud.height = 560; this.hx = new THREE.CanvasTexture(this.hud); this.hx.generateMipmaps = false; this.hx.minFilter = THREE.LinearFilter; this.hx.colorSpace = THREE.SRGBColorSpace; const k = add(new THREE.PlaneGeometry(.42, .3675), new THREE.MeshBasicMaterial({ map: this.hx, transparent: true, depthWrite: false, toneMapped: false }), 0, .035, -.82); k.renderOrder = 9; add(new THREE.BoxGeometry(.44, .012, .02), blk, 0, -.153, -.82); for (const x of [-.215, .215]) bar([x, -.16, -.82], [x * .97, .13, -.86], .008, .012, blk); }
    r.traverse(o => { o.frustumCulled = false; }); this.layout(); this.face();
  }
  layout() {
    const glass = this.s.jet; this.G = {};
    if (!glass) { const R = 104, x = [250, 474, 698], y = [138, 366]; Object.assign(this.G, { asi: [x[0], y[0], R], ai: [x[1], y[0], R], alt: [x[2], y[0], R], tc: [x[0], y[1], R], hi: [x[1], y[1], R], vsi: [x[2], y[1], R], rpm: [698, 578, 82], g: [474, 578, 82], fuel: [92, 90, 62], oil: [92, 236, 62], amp: [92, 382, 62] }); this.map = [900, 34, 590, 440]; }
    else { this.pfd = [40, 34, 690, 560]; this.map = [806, 34, 690, 560]; }
  }
  arc(g, c, a) { return [c[0] + Math.sin(a) * c[2], c[1] - Math.cos(a) * c[2]]; }
  face() {  // everything that never moves is painted once
    const g = this.bg.getContext('2d'), F = (s, w = 600) => `${w} ${s}px "Barlow Condensed","Arial Narrow",Arial`; this.F = F;
    g.fillStyle = this.s.id === 'trainer' ? '#33475a' : '#2a2e33'; g.fillRect(0, 0, PW, PH); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},.025)`; g.fillRect(Math.random() * PW, Math.random() * PH, 3, 3); }
    const v = g.createLinearGradient(0, 0, 0, PH); v.addColorStop(0, 'rgba(0,0,0,.55)'); v.addColorStop(.16, 'rgba(0,0,0,.05)'); v.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = v; g.fillRect(0, 0, PW, PH);
    const screw = (x, y) => { g.fillStyle = '#12161a'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.strokeStyle = '#6d7780'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y - 3); g.lineTo(x + 4, y + 3); g.stroke(); };
    const dial = (c, draw) => { const [x, y, R] = c; g.fillStyle = '#0a0c0e'; g.beginPath(); g.arc(x, y, R + 9, 0, 7); g.fill(); const q = g.createLinearGradient(x - R, y - R, x + R, y + R); q.addColorStop(0, '#59626a'); q.addColorStop(.5, '#1b1f23'); q.addColorStop(1, '#3a4148'); g.strokeStyle = q; g.lineWidth = 7; g.beginPath(); g.arc(x, y, R + 5, 0, 7); g.stroke(); g.fillStyle = '#0b0d0f'; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) screw(x + a * R * .94, y + b * R * .94); draw && draw(x, y, R); };
    const tick = (x, y, R, a, len, w = 3, col = '#fff') => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x + Math.sin(a) * R, y - Math.cos(a) * R); g.lineTo(x + Math.sin(a) * (R - len), y - Math.cos(a) * (R - len)); g.stroke(); };
    const num = (s, x, y, R, a, sz) => { g.fillStyle = '#fff'; g.font = F(sz); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x + Math.sin(a) * R, y - Math.cos(a) * R + 1); };
    const lab = (s, x, y, sz = 17) => { g.fillStyle = 'rgba(255,255,255,.8)'; g.font = F(sz, 500); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
    const G = this.G;
    if (G.asi) {
      const mx = this.s.id === 'trainer' ? 200 : 260; this.asiA = k => clamp((k - 20) / (mx - 20), 0, 1) * 5.6 + .3; const st = this.s.id === 'trainer' ? { w: [40, 85], g: [48, 129], y: [129, 163] } : { w: [52, 100], g: [58, 170], y: [170, 225] };
      dial(G.asi, (x, y, R) => { const ar = (a, b, r, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, this.asiA(a) - Math.PI / 2, this.asiA(b) - Math.PI / 2); g.stroke(); }; ar(...st.w, R * .8, '#fff', 6); ar(...st.g, R * .92, '#2fae4a', 9); ar(...st.y, R * .92, '#f2c230', 9); for (let k = 40; k <= mx; k += 10) tick(x, y, R * .97, this.asiA(k), k % 20 ? 9 : 17); for (let k = 40; k <= mx; k += mx > 200 ? 40 : 20) num(k, x, y, R * .63, this.asiA(k), 25); tick(x, y, R * .98, this.asiA(st.y[1]), 22, 5, '#e5301e'); lab('AIRSPEED', x, y - 26, 15); lab('KNOTS', x, y + 28, 15); });
      dial(G.alt, (x, y, R) => { for (let i = 0; i < 50; i++) tick(x, y, R * .97, i / 50 * 6.2832, i % 5 ? 8 : 17, i % 5 ? 2 : 4); for (let i = 0; i < 10; i++) num(i, x, y, R * .67, i / 10 * 6.2832, 31); lab('ALT', x, y - 30); });
      dial(G.vsi, (x, y, R) => { for (let i = -20; i <= 20; i++) tick(x, y, R * .97, i / 20 * 2.9 - Math.PI / 2, i % 5 ? 8 : 17, 2.5); for (const i of [0, 5, 10, 15]) { num(i, x, y, R * .66, i / 20 * 2.9 - 1.571, 27); if (i) num(i, x, y, R * .66, -i / 20 * 2.9 - 1.571, 27); } num(20, x, y, R * .66, 1.571, 27); lab('VERTICAL SPEED', x + 8, y - 24, 13); lab('100 FT PER MIN', x + 8, y + 26, 13); });
      dial(G.tc, (x, y, R) => { for (const a of [-1.571, 1.571, -1.92, 1.92]) tick(x, y, R * .95, a, 18, 6); lab('L', x - R * .72, y + R * .55, 24); lab('R', x + R * .72, y + R * .55, 24); lab('2 MIN TURN', x, y + R * .8, 14); g.fillStyle = '#e9e6dc'; g.beginPath(); g.roundRect ? g.roundRect(x - 46, y + 34, 92, 24, 12) : g.rect(x - 46, y + 34, 92, 24); g.fill(); g.fillStyle = '#111'; g.fillRect(x - 15, y + 34, 2.5, 24); g.fillRect(x + 13, y + 34, 2.5, 24); });
      dial(G.hi); dial(G.ai);
      dial(G.rpm, (x, y, R) => { g.strokeStyle = '#2fae4a'; g.lineWidth = 8; g.beginPath(); g.arc(x, y, R * .9, -.35 - .2, .75 - .35); g.stroke(); for (let i = 0; i <= 35; i++) tick(x, y, R * .97, -2.2 + i / 35 * 4.4, i % 5 ? 6 : 14, 2.5, i > 27 && i < 29 ? '#e5301e' : '#fff'); for (let i = 0; i <= 35; i += 5) num(i, x, y, R * .66, -2.2 + i / 35 * 4.4, 21); lab('RPM ×100', x, y + 30, 14); });
      dial(G.g, (x, y, R) => { for (let i = -4; i <= 8; i++) { tick(x, y, R * .97, -1.571 + (i - 1) * .42, 13, 3); if (i % 2 === 0) num(i, x, y, R * .66, -1.571 + (i - 1) * .42, 21); } lab('G', x + 26, y, 22); });
      for (const [k, s] of [['fuel', 'FUEL'], ['oil', 'OIL'], ['amp', 'AMP']]) dial(G[k], (x, y, R) => { for (let i = 0; i <= 8; i++) tick(x, y, R * .95, -1.1 + i / 8 * 2.2, i % 4 ? 7 : 13, 2.5); g.strokeStyle = '#2fae4a'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, R * .8, -2.2, -.95); g.stroke(); lab(s, x, y + 24, 17); });
      // lower panel: switches
      ['MASTER', 'FUEL PUMP', 'BEACON', 'LANDING', 'NAV', 'PITOT'].forEach((s, i) => { const x = 58 + i * 57; g.fillStyle = '#0d1013'; g.fillRect(x - 15, 540, 30, 54); g.fillStyle = i ? '#d8dadb' : '#cf2d1c'; g.fillRect(x - 11, 544, 22, 26); lab(s, x, 612, 12); });
      g.fillStyle = '#0a0c0e'; g.fillRect(900, 500, 590, 138); lab('WING FLAPS', 1330, 520, 17); lab('ELEVATOR TRIM', 1100, 520, 17); lab('BRAKE', 962, 520, 17);
    } else { for (const p of [this.pfd, this.map]) { g.fillStyle = '#0a0c0e'; g.fillRect(p[0] - 18, p[1] - 16, p[2] + 36, p[3] + 32); for (let i = 0; i < 9; i++) { g.fillStyle = '#30363c'; g.fillRect(p[0] + 20 + i * 74, p[1] + p[3] + 22, 52, 22); } } ['MASTER ARM', 'FUEL', 'HYD'].forEach((s, i) => lab(s, 768, 120 + i * 130, 11)); }
    { const m = this.map; if (!this.s.jet) { g.fillStyle = '#090b0d'; g.fillRect(m[0] - 14, m[1] - 14, m[2] + 28, m[3] + 28); g.strokeStyle = '#4c555d'; g.lineWidth = 3; g.strokeRect(m[0] - 14, m[1] - 14, m[2] + 28, m[3] + 28); } }
  }
  needle(x, y, a, len, w = 6, col = '#fff', tail = 16) { const g = this.g; g.save(); g.translate(x, y); g.rotate(a); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4; g.shadowOffsetY = 3; g.fillStyle = col; g.beginPath(); g.moveTo(-w / 2, tail); g.lineTo(-w / 2, -len * .75); g.lineTo(0, -len); g.lineTo(w / 2, -len * .75); g.lineTo(w / 2, tail); g.fill(); g.restore(); g.fillStyle = '#1b1f22'; g.beginPath(); g.arc(x, y, w * 1.5, 0, 7); g.fill(); }
  horizon(x, y, w, h, a, ppd, round) {
    const g = this.g, F = this.F, p = a.pitch / D2R; g.save(); g.beginPath(); round ? g.arc(x, y, w / 2, 0, 7) : g.rect(x - w / 2, y - h / 2, w, h); g.clip(); g.translate(x, y); g.rotate(-a.bank); g.translate(0, p * ppd); const B = 2400;
    const s = g.createLinearGradient(0, -300, 0, 0); s.addColorStop(0, '#1857a8'); s.addColorStop(1, '#4b9ade'); g.fillStyle = s; g.fillRect(-B, -B, B * 2, B); const e = g.createLinearGradient(0, 0, 0, 300); e.addColorStop(0, '#8d5a2b'); e.addColorStop(1, '#4e3118'); g.fillStyle = e; g.fillRect(-B, 0, B * 2, B); g.fillStyle = '#fff'; g.fillRect(-B, -1.5, B * 2, 3);
    g.font = F(round ? 15 : 22); g.textAlign = 'center'; g.textBaseline = 'middle'; const st = round ? 10 : 5; for (let d = -80; d <= 80; d += st) { if (!d || Math.abs(d + 0 - p) > (round ? 25 : 32)) continue; const L = d % 10 ? w * .07 : w * .16; g.fillRect(-L, -d * ppd - 1.2, L * 2, 2.4); if (d % 10 === 0 && !round) { g.fillText(Math.abs(d), -L - 22, -d * ppd); g.fillText(Math.abs(d), L + 22, -d * ppd); } }
    g.restore();
  }
  drawMap(st) {
    const g = this.g, F = this.F, [x, y, w, h] = this.map, a = st.ac, cx = x + w * .5, cy = y + h * .62, sc = h / 9000, W = this.world, S = W.mapImg.width; // pixels per metre
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#184a6c'; g.fillRect(x, y, w, h); g.save(); g.translate(cx, cy); g.rotate(-a.hdg); const k = W.mapE * sc; g.imageSmoothingEnabled = true; g.globalAlpha = .82; g.drawImage(W.mapImg, -(a.pos.x + W.mapE / 2) * sc, -(a.pos.z + W.mapE / 2) * sc, k, k); g.globalAlpha = 1;
    for (const p of AIRPORTS) { const px = (p.x - a.pos.x) * sc, pz = (p.z - a.pos.z) * sc; if (Math.hypot(px, pz) > w) continue; g.save(); g.translate(px, pz); g.save(); g.rotate(p.h); g.fillStyle = '#fff'; g.fillRect(-3, -p.len * sc / 2, 6, p.len * sc); g.setLineDash([6, 5]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -240); g.lineTo(0, 240); g.stroke(); g.restore(); g.rotate(a.hdg); g.font = F(24, 700); g.textAlign = 'left'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,20,30,.8)'; g.strokeText(p.id, 14, 5); g.fillStyle = '#8ff0ff'; g.fillText(p.id, 14, 5); g.restore(); }
    if (st.rings) { g.strokeStyle = '#ff5fd2'; g.lineWidth = 4; g.beginPath(); st.rings.forEach((r, i) => { const px = (r.p.x - a.pos.x) * sc, pz = (r.p.z - a.pos.z) * sc; i ? g.lineTo(px, pz) : g.moveTo(px, pz); }); g.stroke(); st.rings.forEach((r, i) => { g.fillStyle = i === st.next ? '#fff' : '#ff5fd2'; g.beginPath(); g.arc((r.p.x - a.pos.x) * sc, (r.p.z - a.pos.z) * sc, i === st.next ? 9 : 5, 0, 7); g.fill(); }); }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, h * .5, 0, 7); g.stroke(); g.font = F(20, 600); g.textAlign = 'center'; g.textBaseline = 'middle'; for (let d = 0; d < 360; d += 30) { const q = d * D2R - a.hdg, qx = cx + Math.sin(q) * h * .5, qy = cy - Math.cos(q) * h * .5; g.fillStyle = '#0a1318'; g.beginPath(); g.arc(qx, qy, 15, 0, 7); g.fill(); g.fillStyle = d % 90 ? '#fff' : '#ffb14d'; g.fillText(d % 90 ? d / 10 : 'NESW'[d / 90], qx, qy + 1); }
    g.fillStyle = '#fff'; g.strokeStyle = '#0a1318'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy - 20); g.lineTo(cx + 13, cy + 15); g.lineTo(cx, cy + 8); g.lineTo(cx - 13, cy + 15); g.closePath(); g.stroke(); g.fill();
    const [np, nd] = nearestAirport(a.pos.x, a.pos.z), br = ((Math.atan2(np.x - a.pos.x, -(np.z - a.pos.z)) / D2R) + 360) % 360, bar = (yy, items) => { g.fillStyle = 'rgba(6,14,18,.82)'; g.fillRect(x, yy, w, 42); items.forEach(([l, v], i) => { const X = x + 14 + i * (w - 10) / items.length; g.textAlign = 'left'; g.font = F(19, 500); g.fillStyle = '#8fb3bf'; g.fillText(l, X, yy + 22); const m = g.measureText(l).width; g.font = F(26, 700); g.fillStyle = '#5ff08a'; g.fillText(v, X + m + 8, yy + 22); }); };
    bar(y, [['GS', Math.round(a.gs * KT) + ' kt'], ['TRK', String(Math.round(((Math.atan2(a.vel.x, -a.vel.z) / D2R) + 360) % 360)).padStart(3, '0') + '°'], ['AGL', Math.round(a.agl * FT) + ' ft']]); bar(y + h - 42, [['NEAREST', np.id], ['BRG', String(Math.round(br)).padStart(3, '0') + '°'], ['DIST', (nd / 1852).toFixed(1) + ' nm']]);
    if (a.agl < 90 && a.airT > 4 && a.vel.y < -1 && a.gearP < .5 || a.warn) { g.fillStyle = '#d8231a'; g.fillRect(x + w / 2 - 110, y + 60, 220, 46); g.fillStyle = '#fff'; g.font = F(30, 700); g.textAlign = 'center'; g.fillText(a.warn || 'GEAR UP', x + w / 2, y + 84); }
    g.restore();
  }
  draw(st, dt) {
    const g = this.g, a = st.ac, G = this.G, k = a.ias * KT, alt = a.pos.y * FT, vs = a.vel.y * FT * 60; this.vs = lerp(this.vs || 0, vs, Math.min(1, dt * 4)); g.drawImage(this.bg, 0, 0);
    if (G.asi) {
      { const [x, y, R] = G.ai; this.horizon(x, y, R * 2, R * 2, a, R / 24, true); g.save(); g.translate(x, y); g.save(); g.rotate(-a.bank); g.fillStyle = '#f7f7f2'; for (const d of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) { g.save(); g.rotate(d * D2R); g.fillRect(-1.5, -R, 3, d % 30 ? 9 : 15); g.restore(); } g.restore(); g.fillStyle = '#ff9d1f'; g.beginPath(); g.moveTo(0, -R + 16); g.lineTo(-8, -R + 32); g.lineTo(8, -R + 32); g.fill(); g.fillRect(-R * .62, -3, R * .36, 6); g.fillRect(R * .26, -3, R * .36, 6); g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); g.restore(); }
      { const [x, y, R] = G.hi; g.save(); g.translate(x, y); g.save(); g.rotate(-a.hdg); g.fillStyle = '#fff'; g.font = this.F(27); g.textAlign = 'center'; g.textBaseline = 'middle'; for (let d = 0; d < 360; d += 5) { g.save(); g.rotate(d * D2R); g.fillRect(-1.2, -R * .96, 2.4, d % 10 ? 8 : 14); if (d % 30 === 0) g.fillText(d % 90 ? d / 10 : 'NESW'[d / 90], 0, -R * .67); g.restore(); } g.restore(); g.fillStyle = '#ff9d1f'; g.beginPath(); g.moveTo(0, -R * .5); g.lineTo(8, -R * .15); g.lineTo(R * .42, R * .08); g.lineTo(R * .42, R * .17); g.lineTo(7, R * .1); g.lineTo(5, R * .38); g.lineTo(R * .16, R * .5); g.lineTo(-R * .16, R * .5); g.lineTo(-5, R * .38); g.lineTo(-7, R * .1); g.lineTo(-R * .42, R * .17); g.lineTo(-R * .42, R * .08); g.lineTo(-8, -R * .15); g.fill(); g.restore(); }
      { const [x, y, R] = G.tc, r = -a.w.y; g.save(); g.fillStyle = '#111'; g.beginPath(); g.arc(x - clamp((a.beta || 0) * 200, -33, 33), y + 46, 10, 0, 7); g.fill(); g.translate(x, y); g.rotate(clamp(r / .0524 * .35, -.7, .7)); g.fillStyle = '#fff'; g.fillRect(-R * .8, -4, R * 1.6, 8); g.fillRect(-3, -R * .28, 6, R * .28); g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.restore(); }
      this.needle(G.asi[0], G.asi[1], this.asiA(k), 82);
      { const [x, y] = G.alt; this.needle(x, y, alt / 10000 * 6.2832, 50, 11); this.needle(x, y, alt / 1000 * 6.2832, 88, 6); }
      this.needle(G.vsi[0], G.vsi[1], -1.571 + clamp(this.vs / 2000, -1, 1) * 2.9, 84);
      const rpm = a.crashed ? 0 : 650 + a.eng * 2050; this.needle(G.rpm[0], G.rpm[1], -2.2 + rpm / 3500 * 4.4, 62); this.needle(G.g[0], G.g[1], -1.571 + (clamp(a.nz || 1, -4, 8) - 1) * .42, 62);
      this.needle(G.fuel[0], G.fuel[1], .75, 46, 5); this.needle(G.oil[0], G.oil[1], .1 + a.eng * .35, 46, 5); this.needle(G.amp[0], G.amp[1], .15, 46, 5);
      const bar = (x, w, v, col) => { g.fillStyle = '#23292e'; g.fillRect(x, 556, w, 18); g.fillStyle = col; g.fillRect(x + (w - 12) * v, 548, 12, 34); }; bar(1210, 240, a.flaps, '#fff'); bar(1030, 140, .5 + a.trim / 2, '#ffb14d'); g.fillStyle = st.brake > .1 ? '#ff4a2a' : '#26302f'; g.fillRect(932, 548, 60, 34); g.fillStyle = '#fff'; g.font = this.F(22); g.textAlign = 'center'; ['0', '10', '20', '30'].forEach((s, i) => g.fillText(s + '°', 1216 + i * 76, 606));
      g.fillStyle = a.stalled ? '#ff3a22' : '#3a1512'; g.fillRect(800, 60, 74, 34); g.fillStyle = a.stalled ? '#fff' : '#8a5a55'; g.font = this.F(20, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STALL', 837, 78);
    } else {
      const [x, y, w, h] = this.pfd, cx = x + w / 2, cy = y + h * .45; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); this.horizon(cx, cy, w, h * 1.2, a, 8.5, false); g.fillStyle = '#ffd23c'; g.fillRect(cx - 130, cy - 4, 75, 8); g.fillRect(cx + 55, cy - 4, 75, 8); g.fillRect(cx - 5, cy - 5, 10, 10);
      const tape = (X, W2, v, step, lab, ppu, sgn) => { g.fillStyle = 'rgba(10,16,22,.55)'; g.fillRect(X, y, W2, h); g.fillStyle = '#fff'; g.font = this.F(24); g.textAlign = sgn > 0 ? 'left' : 'right'; g.textBaseline = 'middle'; const b = Math.floor(v / step) * step; for (let i = -6; i <= 7; i++) { const q = b + i * step, Y = cy - (q - v) * ppu; if (q < 0) continue; g.fillRect(sgn > 0 ? X : X + W2 - 12, Y - 1, 12, 2); if (Math.round(q / step) % lab === 0) g.fillText(q, sgn > 0 ? X + 18 : X + W2 - 18, Y); } g.fillStyle = '#050a0d'; g.fillRect(X + 4, cy - 24, W2 - 8, 48); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(X + 4, cy - 24, W2 - 8, 48); g.fillStyle = '#5ff08a'; g.font = this.F(35, 700); g.textAlign = 'center'; g.fillText(Math.round(v), X + W2 / 2, cy + 2); };
      tape(x, 104, k, 10, 2, 3.2, -1); tape(x + w - 112, 112, alt, 100, 2, .32, 1); g.fillStyle = 'rgba(10,16,22,.75)'; g.fillRect(x, y + h - 80, w, 80); const it = [['MACH', (a.V / 340).toFixed(2)], ['VS', Math.round(this.vs / 100) * 100], ['HDG', String(Math.round(a.hdg / D2R) % 360).padStart(3, '0')], ['G', (a.nz || 1).toFixed(1)], ['PWR', Math.round(a.eng * 100) + '%'], ['GEAR', a.gearP > .95 ? 'DOWN' : a.gearP < .05 ? 'UP' : '···']]; it.forEach(([l, v], i) => { const X = x + 60 + i * w / 6.05; g.textAlign = 'center'; g.fillStyle = '#8fb3bf'; g.font = this.F(19, 500); g.fillText(l, X, y + h - 60); g.fillStyle = l === 'GEAR' && a.gearP > .95 ? '#5ff08a' : '#fff'; g.font = this.F(30, 700); g.fillText(v, X, y + h - 28); }); g.restore();
    }
    this.drawMap(st); this.tx.needsUpdate = true;
    if (this.cg) { const c = this.cg, h = a.hdg / D2R; c.fillStyle = '#101214'; c.fillRect(0, 0, 192, 128); c.fillStyle = '#f2f0e6'; c.font = this.F(44, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; for (let d = -60; d <= 60; d += 5) { const q = Math.round((h + d) / 5) * 5, X = 96 + (q - h) * 3.2, n = ((q % 360) + 360) % 360; c.fillRect(X - 1, 92, 3, n % 10 ? 14 : 24); if (n % 30 === 0) c.fillText(n % 90 ? n / 10 : 'NESW'[n / 90], X, 54); } c.fillStyle = '#ff5a2a'; c.fillRect(94, 10, 4, 108); this.ctx.needsUpdate = true; }
    if (this.hud) this.drawHud(a, k, alt);
  }
  drawHud(a, k, alt) {
    const g = this.hud.getContext('2d'), W = 640, H = 560, cx = 320, cy = 333; g.clearRect(0, 0, W, H); g.strokeStyle = g.fillStyle = '#6dff8e'; g.lineWidth = 3; g.font = this.F(28); g.textBaseline = 'middle'; const ppd = 640 / .42 * .82 * D2R; // conformal with the outside world
    g.save(); g.beginPath(); g.rect(100, 40, 440, 500); g.clip(); g.translate(cx, cy); g.rotate(-a.bank); g.translate(0, a.pitch / D2R * ppd); for (let d = -90; d <= 90; d += 5) { const y = -d * ppd; if (Math.abs(d - a.pitch / D2R) > 15) continue; const L = d ? 95 : 260; g.setLineDash(d < 0 ? [14, 9] : []); g.beginPath(); g.moveTo(-L, y); g.lineTo(-38, y); g.moveTo(38, y); g.lineTo(L, y); g.stroke(); if (d) { g.textAlign = 'right'; g.fillText(Math.abs(d), -L - 8, y); } } g.restore(); g.setLineDash([]);
    if (a.V > 20) { const f = new THREE.Vector3().copy(a.vel).applyQuaternion(a.q.clone().invert()), X = cx + f.x / -f.z * 640 / .42 * .82, Y = cy - f.y / -f.z * 640 / .42 * .82; if (f.z < 0) { g.beginPath(); g.arc(X, Y, 11, 0, 7); g.moveTo(X - 11, Y); g.lineTo(X - 30, Y); g.moveTo(X + 11, Y); g.lineTo(X + 30, Y); g.moveTo(X, Y - 11); g.lineTo(X, Y - 22); g.stroke(); } }
    const box = (x, v) => { g.strokeRect(x, cy - 22, 86, 44); g.textAlign = 'center'; g.font = this.F(33, 700); g.fillText(v, x + 43, cy + 1); }; box(4, Math.round(k)); box(550, Math.round(alt)); g.font = this.F(26); g.textAlign = 'left'; g.fillText('M ' + (a.V / 340).toFixed(2), 8, cy + 46); g.fillText('G ' + (a.nz || 1).toFixed(1), 8, cy + 76); g.fillText('α ' + ((a.alpha || 0) / D2R).toFixed(0), 8, cy + 106);
    const h = a.hdg / D2R; g.textAlign = 'center'; for (let d = -20; d <= 20; d += 5) { const q = Math.round((h + d) / 5) * 5, X = cx + (q - h) * 11, n = ((q % 360) + 360) % 360; g.fillRect(X - 1, 30, 3, n % 10 ? 7 : 13); if (n % 10 === 0) g.fillText(String(n / 10).padStart(2, '0'), X, 14); } g.beginPath(); g.moveTo(cx, 48); g.lineTo(cx - 8, 60); g.lineTo(cx + 8, 60); g.closePath(); g.stroke(); this.hx.needsUpdate = true;
  }
  animate(a, c) {
    if (this.yokeR) { this.yokeR.rotation.z = -c.roll * 1.1; this.yoke.position.z = -.57 + c.pitch * .07; } else { this.yoke.rotation.set(c.pitch * .28, 0, -c.roll * .28); }
    if (this.s.id === 'trainer') this.lever.position.z = -.66 - a.thr * .07; else { this.lever.position.z = -.5 - a.thr * .16; }
    this.panelMat.emissiveIntensity = lerp(.28, .42, U.uNight.value); if (this.disc) this.disc.material.color.setScalar(1 - U.uNight.value * .85);
  }
}
