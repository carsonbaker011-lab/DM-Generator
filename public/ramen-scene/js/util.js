// Shared helpers: seeded random, noise, procedural PBR textures, geometry batching, scene lights.
import * as THREE from 'three';

export function rng(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  return r;
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- tileable value noise -------------------------------------------------
const P = new Float32Array(65536);
{ const r = rng(77); for (let i = 0; i < 65536; i++) P[i] = r(); }
const lat = (x, y) => P[((y & 255) << 8) | (x & 255)];
export function noise(x, y, px = 256, py = px) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py;
  const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const a = lat(x0, y0), b = lat(x1, y0), c = lat(x0, y1), d = lat(x1, y1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x, y, oct = 4, px = 256, py = px) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x + i * 17, y + i * 31, px, py); n += a; a *= 0.5; x *= 2; y *= 2; px *= 2; py *= 2; }
  return s / n;
}

// ---- procedural PBR: one function gives height + colour + roughness, ------
// ---- and the normal map is derived from the height field ------------------
export function makePBR(size, strength, fn) {
  const N = size * size, H = new Float32Array(N);
  const col = new Uint8Array(N * 4), nor = new Uint8Array(N * 4), rou = new Uint8Array(N * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = fn(x / size, y / size);
    H[i] = o[0];
    col[i * 4] = clamp(o[1]) * 255; col[i * 4 + 1] = clamp(o[2]) * 255; col[i * 4 + 2] = clamp(o[3]) * 255; col[i * 4 + 3] = 255;
    const r = clamp(o[4]) * 255;
    rou[i * 4] = 255; rou[i * 4 + 1] = r; rou[i * 4 + 2] = 0; rou[i * 4 + 3] = 255;
  }
  const m = size - 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const dx = (H[y * size + ((x + 1) & m)] - H[y * size + ((x - 1) & m)]) * strength;
    const dy = (H[((y + 1) & m) * size + x] - H[((y - 1) & m) * size + x]) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    nor[i * 4] = (-dx * l * 0.5 + 0.5) * 255; nor[i * 4 + 1] = (-dy * l * 0.5 + 0.5) * 255; nor[i * 4 + 2] = (l * 0.5 + 0.5) * 255; nor[i * 4 + 3] = 255;
  }
  const tex = (d, srgb) => {
    const t = new THREE.DataTexture(d, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(col, true), normalMap: tex(nor), roughnessMap: tex(rou) };
}

export function makeTextures(S) {
  const wood = makePBR(S, 5, (u, v) => {
    const warp = fbm(u * 6, v * 2, 3, 6, 2) * 1.5;
    const ring = Math.abs(Math.sin((u * 14 + warp) * Math.PI));
    const fib = fbm(u * 64, v * 4, 3, 64, 4);
    const pore = smooth(0.62, 0.8, noise(u * 128, v * 8, 128, 8));
    const h = ring * 0.25 + fib * 0.6 - pore * 0.35;
    const k = 0.62 + h * 0.62;
    return [h, k, k * 0.93, k * 0.86, 0.62 - fib * 0.2 + pore * 0.2];
  });
  const stone = makePBR(S, 7, (u, v) => {
    const a = fbm(u * 5, v * 5, 5, 5), b = fbm(u * 24, v * 24, 3, 24);
    const pit = smooth(0.7, 0.85, noise(u * 90, v * 90, 90));
    const moss = smooth(0.55, 0.75, fbm(u * 4 + 9, v * 4, 4, 4));
    const h = a * 0.7 + b * 0.4 - pit * 0.3, k = 0.42 + h * 0.5;
    return [h, k * lerp(1, 0.72, moss), k * lerp(0.99, 0.86, moss), k * lerp(0.98, 0.6, moss), 0.42 + b * 0.4];
  });
  const bark = makePBR(S, 9, (u, v) => {
    // cherry bark: vertical fissures crossed by short horizontal lenticels
    const w = fbm(u * 4, v * 4, 3, 4) * 2;
    const fis = 1 - Math.abs(noise(u * 16 + w, v * 3, 256, 3) * 2 - 1);
    const len = smooth(0.66, 0.8, noise(u * 10, v * 60, 10, 60));
    const f = fbm(u * 40, v * 30, 3, 40, 30);
    const h = Math.pow(fis, 1.6) * -0.7 + f * 0.45 + len * 0.3, k = 0.62 + h * 0.62;
    return [h, k, k * 0.86, k * 0.82, 0.75 - len * 0.2];
  });
  const soil = makePBR(S, 8, (u, v) => {
    const a = fbm(u * 8, v * 8, 5, 8), g = noise(u * 70, v * 70, 70), m = fbm(u * 5 + 3, v * 5, 4, 5);
    const h = a * 0.7 + g * 0.3, k = 0.25 + h * 0.6;
    return [h, k * lerp(0.9, 0.5, m), k * lerp(0.78, 0.78, m), k * lerp(0.62, 0.42, m), 0.55 + g * 0.35];
  });
  const glaze = makePBR(S >> 1, 2.5, (u, v) => {
    const a = fbm(u * 6, v * 6, 4, 6), b = noise(u * 60, v * 60, 60), k = 0.75 + a * 0.4;
    return [a * 0.6 + b * 0.25, k, k, k, 0.3 + a * 0.35];
  });
  return { wood, stone, bark, soil, glaze };
}

// ---- canvas texture -------------------------------------------------------
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ---- merged geometry batch ------------------------------------------------
const V = new THREE.Vector3(), NM = new THREE.Matrix3();
export class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  add(geo, matrix) {
    const base = this.p.length / 3, g = geo.attributes, idx = geo.index;
    if (matrix) NM.getNormalMatrix(matrix);
    for (let i = 0; i < g.position.count; i++) {
      V.fromBufferAttribute(g.position, i); if (matrix) V.applyMatrix4(matrix); this.p.push(V.x, V.y, V.z);
      V.fromBufferAttribute(g.normal, i); if (matrix) V.applyMatrix3(NM).normalize(); this.n.push(V.x, V.y, V.z);
      if (g.uv) this.u.push(g.uv.getX(i), g.uv.getY(i)); else this.u.push(0, 0);
    }
    if (idx) for (let i = 0; i < idx.count; i++) this.i.push(base + idx.getX(i));
    else for (let i = 0; i < g.position.count; i++) this.i.push(base + i);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    return g;
  }
  mesh(mat, cast = true, receive = true) {
    const m = new THREE.Mesh(this.build(), mat); m.castShadow = cast; m.receiveShadow = receive; return m;
  }
}

// Box with bevelled edges (24 vertices, 44 triangles). Bevels catch the light, which
// is most of what separates "real timber" from "computer box". Grain follows the long axis.
export function bevelBox(w, h, d, c = 0.012, seed = 0) {
  const s = [w / 2, h / 2, d / 2];
  c = Math.min(c, s[0] * 0.45, s[1] * 0.45, s[2] * 0.45);
  const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
  const p = [], n = [], u = [], idx = [];
  const ou = P[(seed * 131 + 7) & 65535] * 7, ov = P[(seed * 57 + 13) & 65535] * 7;
  for (let k = 0; k < 8; k++) for (let a = 0; a < 3; a++) {
    const sg = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
    const q = [0, 1, 2].map(i => sg[i] * (i === a ? s[i] : s[i] - c));
    p.push(...q); n.push(a === 0 ? sg[0] : 0, a === 1 ? sg[1] : 0, a === 2 ? sg[2] : 0);
    const o = [0, 1, 2].filter(i => i !== a);
    const va = o.includes(long) ? long : o[1], ua = o.find(i => i !== va);
    u.push(q[ua] * 1.1 + ou, q[va] * 0.55 + ov);
  }
  const id = (k, a) => k * 3 + a;
  const tri = (a, b, d2) => {
    const A = p.slice(a * 3, a * 3 + 3), B = p.slice(b * 3, b * 3 + 3), C = p.slice(d2 * 3, d2 * 3 + 3);
    const e = B.map((v, i) => v - A[i]), f = C.map((v, i) => v - A[i]);
    const cr = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const out = cr[0] * (A[0] + B[0] + C[0]) + cr[1] * (A[1] + B[1] + C[1]) + cr[2] * (A[2] + B[2] + C[2]);
    out > 0 ? idx.push(a, b, d2) : idx.push(a, d2, b);
  };
  const quad = (a, b, d2, e) => { tri(a, b, d2); tri(a, d2, e); };
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, e = (a + 2) % 3, B = 1 << b, E = 1 << e, A = 1 << a;
    for (const k of [0, A]) quad(id(k, a), id(k | B, a), id(k | B | E, a), id(k | E, a));
    for (const k of [0, B, E, B | E]) quad(id(k, b), id(k | A, b), id(k | A, e), id(k, e));
  }
  for (let k = 0; k < 8; k++) tri(id(k, 0), id(k, 1), id(k, 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(idx);
  return g;
}

// ---- lights that every custom shader shares -------------------------------
// The grass, blossoms, petals, rain and mist all read this one list, so a lantern
// colours everything around it, including individual raindrops.
export const NL = 10;
export const LIGHTS = [
  // position, colour, reach
  [[-0.6, 1.95, 2.75], [1.0, 0.52, 0.19], 8.0],    // counter spill
  [[2.35, 1.5, 2.6], [1.0, 0.56, 0.21], 4.2],      // shoji door
  [[-2.1, 2.45, 3.0], [1.0, 0.17, 0.09], 1.7],     // red lanterns, left pair
  [[0.9, 2.45, 3.0], [1.0, 0.17, 0.09], 1.7],      // red lanterns, right pair
  [[3.65, 2.4, 2.75], [1.0, 0.17, 0.09], 1.5],     // red lantern by the banner
  [[-5.05, 1.5, 3.7], [1.0, 0.68, 0.32], 3.2],      // stone lantern, left
  [[6.6, 1.35, 2.6], [1.0, 0.68, 0.32], 3.0],      // stone lantern, right
  [[-0.35, 4.55, 2.6], [1.0, 0.74, 0.42], 2.2],    // sign lamps
  [[-7.6, 3.5, 2.6], [1.0, 0.7, 0.36], 2.4],       // string lights, left
  [[7.6, 3.35, 1.6], [1.0, 0.7, 0.36], 2.4],       // string lights, right
];
export const uni = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uRain: { value: 1 },
  uLP: { value: LIGHTS.map(l => new THREE.Vector3(...l[0])) },
  uLC: { value: LIGHTS.map(l => new THREE.Vector3(...l[1]).multiplyScalar(l[2])) },
  uMoonDir: { value: new THREE.Vector3(-0.42, 0.62, -0.66).normalize() },
  uMoonCol: { value: new THREE.Vector3(0.36, 0.34, 0.72) },
  uSkyCol: { value: new THREE.Vector3(0.17, 0.135, 0.33) },
  uGndCol: { value: new THREE.Vector3(0.035, 0.03, 0.05) },
  uFog: { value: new THREE.Vector4(0.058, 0.046, 0.158, 0.026) }, // colour, density
};
export const LIGHT_GLSL = /* glsl */`
  uniform float uTime, uWind;
  uniform vec3 uLP[${NL}]; uniform vec3 uLC[${NL}];
  uniform vec3 uMoonDir, uMoonCol, uSkyCol, uGndCol; uniform vec4 uFog;
  // wrap > 0 lets light bleed round thin things; trans is light coming through from behind
  vec3 lampLight(vec3 p, vec3 n, float wrap, float trans){
    vec3 s = vec3(0.);
    for(int i=0;i<${NL};i++){
      vec3 d = uLP[i]-p; float r2 = dot(d,d); d *= inversesqrt(r2);
      float c = dot(n,d);
      float k = max(0.,(c+wrap)/(1.+wrap)) + trans*max(0.,-c);
      s += uLC[i]*k/(r2+.35);
    }
    return s;
  }
  vec3 skyLight(vec3 n){ return mix(uGndCol,uSkyCol,n.y*.5+.5); }
  vec3 applyFog(vec3 c, float dist){ float f = 1.-exp(-dist*dist*uFog.w*uFog.w); return mix(c,uFog.rgb,f); }
`;
export const lampUniforms = () => ({
  uTime: uni.uTime, uWind: uni.uWind, uLP: uni.uLP, uLC: uni.uLC, uMoonDir: uni.uMoonDir,
  uMoonCol: uni.uMoonCol, uSkyCol: uni.uSkyCol, uGndCol: uni.uGndCol, uFog: uni.uFog, uRain: uni.uRain,
});
