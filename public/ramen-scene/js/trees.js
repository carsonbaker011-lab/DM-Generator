// Cherry trees. Branches grow by space colonization: a cloud of attraction points fills the
// canopy, every point pulls on its nearest branch tip, tips grow toward the average pull, and
// points are eaten when a branch reaches them. Blossoms are then instanced on the thin twigs.
import * as THREE from 'three';
import { rng, lerp, smooth, noise, canvasTex, LIGHT_GLSL, lampUniforms } from './util.js';

function growTree(seed, shape) {
  const r = rng(seed);
  const pts = [];
  for (const [cx, cy, cz, rx, ry, rz, n] of shape.puffs) for (let i = 0; i < n; i++) {
    let x, y, z; do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; } while (x * x + y * y + z * z > 1);
    pts.push({ x: cx + x * rx, y: cy + y * ry, z: cz + z * rz, near: -1, d: 1e9 });
  }
  const N = [{ x: 0, y: -0.25, z: 0, p: -1, r: 0, k: 0 }];
  const add = (x, y, z, p) => { N.push({ x, y, z, p, r: 0, k: 0 }); N[p].k++; return N.length - 1; };
  // leaning trunk up to the first fork
  let last = 0;
  const steps = Math.round(shape.trunk / 0.22);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    last = add(shape.lean[0] * t * t + Math.sin(t * 5 + seed) * 0.09, -0.25 + t * (shape.trunk + 0.25), shape.lean[1] * t * t + Math.cos(t * 4 + seed) * 0.08, last);
  }
  const STEP = 0.22, KILL = 0.42, REACH = 2.6;
  let checked = 0, live = pts;
  for (let it = 0; it < 90 && live.length; it++) {
    for (const a of live) for (let j = checked; j < N.length; j++) {
      const b = N[j], d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
      if (d < a.d) { a.d = d; a.near = j; }
    }
    checked = N.length;
    live = live.filter(a => a.d > KILL * KILL);
    const pull = new Map();
    let any = false;
    for (const a of live) {
      if (a.d > REACH * REACH && it > 8) continue;
      const b = N[a.near], l = 1 / Math.sqrt(a.d), v = pull.get(a.near) || [0, 0, 0];
      v[0] += (a.x - b.x) * l; v[1] += (a.y - b.y) * l; v[2] += (a.z - b.z) * l; pull.set(a.near, v);
    }
    for (const [j, v] of pull) {
      const b = N[j]; if (b.k > 3) continue;
      const q = b.p >= 0 ? N[b.p] : b;
      let dx = v[0], dy = v[1], dz = v[2]; let l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      dx += (b.x - q.x) * 1.6 + (r() - 0.5) * 0.35; dy += (b.y - q.y) * 1.6 + (r() - 0.5) * 0.35 - 0.06; dz += (b.z - q.z) * 1.6 + (r() - 0.5) * 0.35;
      l = Math.hypot(dx, dy, dz) || 1;
      add(b.x + dx / l * STEP, b.y + dy / l * STEP, b.z + dz / l * STEP, j); any = true;
    }
    if (!any) break;
  }
  // pipe model: a branch is as thick as everything it feeds
  for (let i = N.length - 1; i > 0; i--) {
    const n = N[i]; n.r = n.k ? Math.pow(n.r, 1 / 2.35) : 0.011;
    N[n.p].r += Math.pow(n.r, 2.35);
  }
  N[0].r = Math.pow(N[0].r, 1 / 2.35);
  const scale = shape.girth / N[steps].r;
  for (const n of N) n.r = Math.max(0.009, n.r * lerp(1, scale, smooth(0.02, N[steps].r, n.r)));
  return N;
}

function branchGeometry(N) {
  const kids = N.map(() => []);
  for (let i = 1; i < N.length; i++) kids[N[i].p].push(i);
  const p = [], nn = [], uv = [], idx = [];
  const v = (a, b) => new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
  const chain = (start, from) => {
    const c = from >= 0 ? [from] : []; let i = start;
    for (;;) { c.push(i); if (!kids[i].length) break; i = kids[i].reduce((a, b) => N[b].r > N[a].r ? b : a); }
    for (const j of c) if (j !== from) for (const k of kids[j]) if (!c.includes(k)) stack.push([k, j]);
    return c;
  };
  const stack = [[0, -1]];
  while (stack.length) {
    const [s, f] = stack.pop(), c = chain(s, f);
    if (c.length < 2) continue;
    const r0 = N[c[Math.min(1, c.length - 1)]].r, sides = r0 > 0.12 ? 12 : r0 > 0.045 ? 6 : 3;
    let ref = new THREE.Vector3(1, 0, 0.2).normalize(), len = 0;
    const base = p.length / 3;
    c.forEach((j, q) => {
      const a = N[c[Math.max(0, q - 1)]], b = N[c[Math.min(c.length - 1, q + 1)]], n = N[j];
      const t = v(a, b).normalize();
      ref.addScaledVector(t, -ref.dot(t)).normalize();
      const bi = new THREE.Vector3().crossVectors(t, ref);
      if (q) len += v(N[c[q - 1]], n).length();
      const rad = Math.min(n.r, q === 0 && f >= 0 ? r0 : 9);
      for (let k = 0; k <= sides; k++) {
        const an = k / sides * Math.PI * 2, cs = Math.cos(an), sn = Math.sin(an);
        let R = rad;
        if (sides === 12) { // knots, and roots flaring into the soil
          const flare = Math.exp(-Math.max(0, n.y + 0.05) * 3.2);
          R *= 1 + 0.16 * Math.sin(an * 3 + n.y * 1.3) + 0.12 * (noise(k % 12 * 1.7, n.y * 3) - 0.5) + flare * (0.75 + 0.55 * Math.sin(an * 5));
        }
        const nx = ref.x * cs + bi.x * sn, ny = ref.y * cs + bi.y * sn, nz = ref.z * cs + bi.z * sn;
        p.push(n.x + nx * R, n.y + ny * R, n.z + nz * R); nn.push(nx, ny, nz);
        uv.push(k / sides * Math.max(1, Math.round(r0 * 8)), len * 0.9);
      }
      if (q) for (let k = 0; k < sides; k++) {
        const w = sides + 1, a0 = base + (q - 1) * w + k, b0 = base + q * w + k;
        idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// A spray of five-petalled cherry flowers, painted once and stamped on every card.
function blossomTexture() {
  const S = 512, r = rng(5);
  const t = canvasTex(S, S, g => {
    g.fillStyle = 'rgba(236,170,196,0)'; g.fillRect(0, 0, S, S);
    const petal = (R) => {
      g.beginPath(); g.moveTo(0, 0);
      g.bezierCurveTo(R * 0.55, -R * 0.25, R * 0.52, -R * 0.95, R * 0.12, -R);
      g.lineTo(0, -R * 0.86); g.lineTo(-R * 0.12, -R);
      g.bezierCurveTo(-R * 0.52, -R * 0.95, -R * 0.55, -R * 0.25, 0, 0); g.fill();
    };
    const flower = (x, y, R, sq, a, shade) => {
      g.save(); g.translate(x, y); g.rotate(a); g.scale(1, sq);
      for (let i = 0; i < 5; i++) {
        g.save(); g.rotate(i * Math.PI * 0.4 + (r() - 0.5) * 0.15);
        const gr = g.createRadialGradient(0, 0, R * 0.05, 0, 0, R);
        const L = v => Math.round(v * shade);
        gr.addColorStop(0, `rgb(${L(205)},${L(84)},${L(128)})`); gr.addColorStop(0.3, `rgb(${L(240)},${L(168)},${L(196)})`); gr.addColorStop(1, `rgb(${L(255)},${L(226)},${L(236)})`);
        g.fillStyle = gr; petal(R); g.restore();
      }
      g.fillStyle = `rgb(${190 * shade | 0},${60 * shade | 0},${95 * shade | 0})`; g.beginPath(); g.arc(0, 0, R * 0.12, 0, 7); g.fill();
      g.fillStyle = 'rgb(250,214,130)';
      for (let i = 0; i < 9; i++) { const q = i * 0.7, d = R * (0.22 + r() * 0.16); g.beginPath(); g.arc(Math.cos(q) * d, Math.sin(q) * d, R * 0.035, 0, 7); g.fill(); }
      g.restore();
    };
    for (let i = 0; i < 64; i++) {
      const a = r() * 6.28, d = Math.pow(r(), 0.62) * 212, k = i / 64;
      flower(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 26 + r() * 22, 0.35 + r() * 0.65, r() * 6.28, 0.5 + k * 0.5);
    }
  });
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const CARD_VERT = /* glsl */`
  attribute vec4 aPos; attribute vec4 aDir; attribute vec4 aTint;
  varying vec2 vUv; varying vec3 vN, vW; varying vec4 vTint; varying float vDist;
  uniform float uSway;
  vec3 place(){
    // build a basis from the outward direction and a per-card spin
    vec3 n = normalize(aDir.xyz), t = normalize(cross(n, abs(n.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))), b = cross(n,t);
    float c = cos(aDir.w), s = sin(aDir.w);
    vec3 T = t*c+b*s, B = b*c-t*s;
    vec3 p = aPos.xyz + (T*position.x + B*position.y + n*position.z)*aPos.w;
    float ph = dot(aPos.xyz, vec3(.7,.3,.5));
    p += uSway*vec3(sin(uTime*1.1+ph), .5*sin(uTime*1.7+ph*1.7), cos(uTime*.9+ph))*(.018+.03*max(0.,position.x*position.y+.2));
    return p;
  }`;

export function buildTrees(scene, tex, Q) {
  // [cx,cy,cz, rx,ry,rz, points] canopy puffs for each species of silhouette
  const shapes = [
    { trunk: 1.7, lean: [0.35, 0.15], girth: 0.27, puffs: [[0.2, 4.6, 0, 2.6, 1.3, 2.3, 230], [-1.9, 3.7, 0.7, 1.5, 0.9, 1.5, 110], [2.3, 3.8, 0.4, 1.7, 0.9, 1.5, 120], [0.4, 5.9, -0.2, 1.7, 1.0, 1.6, 110], [0.5, 3.5, 1.9, 1.5, 0.7, 1.1, 80]] },
    { trunk: 1.4, lean: [-0.4, 0.25], girth: 0.25, puffs: [[-0.6, 4.3, 0.1, 2.3, 1.2, 2.2, 210], [-2.6, 3.2, 0.6, 1.5, 0.8, 1.4, 110], [1.7, 3.9, 0.2, 1.7, 1.0, 1.6, 130], [-0.3, 5.6, 0, 1.6, 0.9, 1.5, 100], [-1.2, 2.9, 1.9, 1.3, 0.6, 1.0, 70]] },
    { trunk: 1.9, lean: [0.1, -0.2], girth: 0.23, puffs: [[0, 5.2, 0, 1.9, 1.6, 1.9, 220], [-1.4, 4.1, 0.3, 1.4, 0.9, 1.4, 100], [1.5, 4.4, 0.1, 1.4, 1.0, 1.4, 110], [0.1, 6.9, 0, 1.2, 0.9, 1.2, 80]] },
  ];
  const skel = shapes.map((s, i) => { const N = growTree(41 + i * 13, s); return { N, geo: branchGeometry(N), s }; });

  // [variant, x, z, scale, turn, blossom share]
  const plant = [
    [0, -7.7, 3.4, 1.12, 0.3, 1.7], [1, -5.2, -1.6, 1.0, 1.1, 1], [0, -10.4, -1.8, 1.2, 2.2, 1],
    [1, 9.3, 2.6, 0.98, 0.25, 1.55], [0, 7.0, -2.6, 1.05, 3.6, 1], [2, 4.6, -5.4, 1.3, 0.7, 0.9], [2, -1.4, -6.0, 1.42, 2.0, 0.95],
    [0, 12.5, -3.6, 1.2, 4.4, 0.8], [2, 1.9, -8.2, 1.72, 5.0, 0.69], [1, -7.0, -7.4, 1.3, 0.2, 0.6], [2, 8.8, -9.4, 1.5, 2.6, 0.6],
    [0, -13.5, -9, 1.4, 1.9, 0.5], [2, -4.4, -10.5, 1.9, 0.6, 0.6], [0, 5, -14, 1.45, 3.1, 0.45], [1, 14.5, -12, 1.5, 1.2, 0.45], [2, -10, -15, 1.5, 4.2, 0.4], [2, 11, -17, 1.6, 0, 0.35], [0, -16.5, 1.5, 1.3, 0.9, 0.6], [1, 17, 2, 1.3, 3.3, 0.5],
  ];
  const bark = new THREE.MeshStandardMaterial({ ...tex.bark, color: 0x6a4a48, roughness: 0.85, normalScale: new THREE.Vector2(1.4, 1.4) });
  const M = new THREE.Matrix4(), W = new THREE.Vector3(), O = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), E = new THREE.Quaternion();
  for (let k = 0; k < 3; k++) {
    const list = plant.filter(p => p[0] === k), im = new THREE.InstancedMesh(skel[k].geo, bark, list.length);
    list.forEach((p, i) => im.setMatrixAt(i, M.compose(new THREE.Vector3(p[1], 0.08, p[2]), E.setFromAxisAngle(Y, p[4]), W.setScalar(p[3]))));
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  }

  const r = rng(99), cards = [], petalSrc = [];
  for (const [k, x, z, sc, turn, share] of plant) {
    const { N, s } = skel[k];
    M.compose(new THREE.Vector3(x, 0.08, z), E.setFromAxisAngle(Y, turn), W.setScalar(sc));
    const twigs = N.filter(n => n.r < 0.03 && n.y > 1.9);
    const want = Math.round(3700 * share * Q.blossom), far = share < 0.7;
    const hue = 0.82 + r() * 0.3;
    for (let i = 0; i < want; i++) {
      const n = twigs[(r() * twigs.length) | 0];
      const j = 0.24;
      W.set(n.x + (r() - 0.5) * 2 * j, n.y + (r() - 0.5) * 2 * j, n.z + (r() - 0.5) * 2 * j);
      // outward direction from the closest puff gives big soft rounded shading
      let best = 1e9, bp = null;
      for (const p of s.puffs) { const d = ((W.x - p[0]) / p[3]) ** 2 + ((W.y - p[1]) / p[4]) ** 2 + ((W.z - p[2]) / p[5]) ** 2; if (d < best) { best = d; bp = p; } }
      O.set((W.x - bp[0]) / bp[3], (W.y - bp[1]) / bp[4], (W.z - bp[2]) / bp[5]).normalize();
      const deep = smooth(0.1, 1.05, best);
      O.x += (r() - 0.5) * 1.1; O.y += (r() - 0.5) * 1.1; O.z += (r() - 0.5) * 1.1;
      O.normalize().applyAxisAngle(Y, turn); W.applyMatrix4(M);
      const size = (far ? 0.6 : 0.33) * lerp(0.65, 1.35, r()) / Math.sqrt(Math.min(1, Q.blossom * 1.2)) * sc;
      const airy = noise(W.x * 1.15 + 50, W.y * 1.3 + W.z * 0.9 + 50) * 0.65 + noise(W.x * 2.7 + 9, W.y * 2.7 + W.z * 2.1 + 9) * 0.35;
      if (airy < (far ? 0.3 : 0.43)) continue;
      cards.push([W.x, W.y, W.z, size, O.x, O.y, O.z, r() * 6.28, hue * lerp(0.86, 1.12, r()), deep, r(), airy]);
      if (i % 12 === 0) petalSrc.push(W.clone());
    }
  }
  // shuffled so the water reflection can draw a random half and still look right
  for (let i = cards.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [cards[i], cards[j]] = [cards[j], cards[i]]; }

  const g = new THREE.InstancedBufferGeometry();
  // two crossed, slightly cupped cards
  const pos = [], uv = [], idx = [];
  for (const [ax, bend] of [[0, 0.16], [1, 0.1]]) {
    const b = pos.length / 3;
    for (const [i, j] of [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]]) {
      const X = i * 0.5, Y2 = j * 0.5, Z = bend * (i ? 1 : -1) * 0.6;
      ax ? pos.push(X, Z * 0.6 + Y2 * 0.35, Y2 * 0.94) : pos.push(X, Y2, Z); uv.push(i * 0.5 + 0.5, j * 0.5 + 0.5);
    }
    idx.push(b, b + 1, b + 4, b, b + 4, b + 3, b + 1, b + 2, b + 5, b + 1, b + 5, b + 4);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const at = (o) => new THREE.InstancedBufferAttribute(new Float32Array(cards.flatMap(c => c.slice(o, o + 4))), 4);
  g.setAttribute('aPos', at(0)); g.setAttribute('aDir', at(4)); g.setAttribute('aTint', at(8));
  g.instanceCount = cards.length;

  const map = blossomTexture();
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...lampUniforms(), map: { value: map }, uSway: { value: 1 } }, side: THREE.DoubleSide, alphaToCoverage: true,
    vertexShader: LIGHT_GLSL + CARD_VERT + /* glsl */`
      varying vec3 vLit;
      void main(){
        vec3 p = place(); vUv = uv; vTint = aTint; vN = normalize(aDir.xyz + vec3(0.,.25,0.)); vW = p;
        // petals are thin: plenty of wrap, and lantern light passes through them
        float inner = mix(.3, 1., aTint.y);
        vLit = lampLight(p, vN, .45, .5)*mix(.4,1.,inner)*vec3(.92,.8,1.);
        vLit += skyLight(vN)*1.5*inner;
        vLit += uMoonCol*(max(0.,dot(vN,uMoonDir)*.6+.4)*.75*inner);
        vec4 mv = viewMatrix*vec4(p,1.); vDist = -mv.z;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: LIGHT_GLSL + /* glsl */`
      uniform sampler2D map; varying vec2 vUv; varying vec3 vN, vW, vLit; varying vec4 vTint; varying float vDist;
      void main(){
        vec4 t = texture2D(map, vUv);
        vec2 q = vUv*512.; float lod = .5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q)))+1e-6);
        float a = t.a*(1.+max(0.,lod)*.22);
        a = clamp((a-.42)/max(fwidth(a),1e-3)+.5,0.,1.);
        if(a<.04) discard;
        vec3 col = t.rgb/max(t.a,.25);
        col = mix(col, vec3(.86,.36,.5), .28*vTint.w + .16*(1.-vTint.y));
        col *= vTint.x*mix(vec3(1.), vec3(1.06,.9,.96), vTint.z);
        gl_FragColor = vec4(applyFog(col*vLit, vDist), a);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.castShadow = true;
  mesh.customDepthMaterial = new THREE.ShaderMaterial({
    uniforms: { ...lampUniforms(), map: { value: map }, uSway: { value: 0 } }, side: THREE.DoubleSide,
    vertexShader: LIGHT_GLSL + CARD_VERT + `varying vec2 vZ; void main(){ vUv=uv; gl_Position = projectionMatrix*viewMatrix*vec4(place(),1.); vZ=gl_Position.zw; }`,
    fragmentShader: `#include <packing>
      uniform sampler2D map; varying vec2 vUv; varying vec2 vZ;
      void main(){ if(texture2D(map,vUv).a<.5) discard; gl_FragColor = packDepthToRGBA(.5*vZ.x/vZ.y+.5); }`,
  });
  mesh.userData.full = cards.length;
  scene.add(mesh);
  return { mesh, petalSrc, stats: { branches: skel.reduce((a, s) => a + s.N.length, 0), blossoms: cards.length } };
}
