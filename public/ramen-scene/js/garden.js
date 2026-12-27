// Ground, pond basin, stepping stones, grass, koi, stone lanterns, string lights and sky.
import * as THREE from 'three';
import { rng, lerp, smooth, noise, fbm, clamp, Batch, bevelBox, canvasTex, LIGHT_GLSL, lampUniforms, uni } from './util.js';
import { paperMaterial } from './shop.js';

export const WATER_Y = 0;
const cx = z => 1.0 + 0.5 * Math.sin(z * 0.42 + 0.4) - Math.max(0, z - 8) * 0.12;
const hw = z => lerp(2.1, 3.1, clamp((z - 3) / 8));
export function pondD(x, z) { // below zero = in the pond
  const wob = (noise(x * 0.9 + 40, z * 0.9 + 40) - 0.5) * 0.9 + (noise(x * 3 + 9, z * 3 + 9) - 0.5) * 0.22;
  return Math.max(Math.abs(x - cx(z)) - hw(z) + wob, 2.78 - z + (noise(x * 4, 3) - 0.5) * 0.1);
}
export function groundY(x, z) {
  const d = pondD(x, z);
  if (d < 0) return -0.62 * smooth(0, 0.75, -d);
  const n = fbm(x * 0.35 + 30, z * 0.35 + 30, 3) - 0.5, shop = smooth(1.6, 0, Math.max(Math.abs(x) - 3.6, Math.abs(z) - 2.9));
  const far = Math.hypot(x, z * 0.8);
  // hollows dip under the water plane, which turns them into puddles with real reflections
  let h = 0.13 * smooth(0, 0.35, d) + n * 0.34 * smooth(0.3, 2, d) + smooth(12, 34, far) * 0.7 * fbm(x * 0.1 + 9, z * 0.1, 2);
  if (x < 0) h = Math.max(h, 0.05 * smooth(0, 0.3, d)); // keep the lawn by the camera dry
  return lerp(h, 0.09 * smooth(0, 0.3, d), shop);
}
const inShop = (x, z, m = 0) => x > -3.5 - m && x < 3.5 + m && z > -2.4 - m && z < 2.7 + m;

export function buildGarden(scene, tex, Q) {
  const std = o => new THREE.MeshStandardMaterial(o), N2 = v => new THREE.Vector2(v, v);

  // ---- ground: grid packed tight around the pond and stretched into the distance
  {
    const n = 230, g = new THREE.PlaneGeometry(1, 1, n, n), p = g.attributes.position, u = g.attributes.uv, col = new Float32Array(p.count * 3);
    const warp = (t, c, near, far) => { const s = t * 2 - 1; return c + Math.sign(s) * (Math.abs(s) * near + Math.pow(Math.abs(s), 5) * far); };
    for (let i = 0; i < p.count; i++) {
      const x = warp(u.getX(i), 0.6, 9, 40), z = warp(1 - u.getY(i), 6.5, 9, 45), y = groundY(x, z), d = pondD(x, z);
      p.setXYZ(i, x, y, z); u.setXY(i, x * 0.42, z * 0.42);
      const wet = smooth(0.5, 0.02, d), deep = smooth(0, 0.6, -d);
      const k = lerp(lerp(1, 0.55, wet), 1.15, deep);
      col.set([k * lerp(0.62, 0.8, deep), k * lerp(0.72, 0.8, deep), k * lerp(0.5, 0.74, deep)], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, std({ ...tex.soil, vertexColors: true, roughness: 0.75, normalScale: N2(1.3) })); m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
  }

  // ---- stepping stones: irregular slabs, packed with darts then trimmed so they never touch
  const stones = []; let pebbles;
  {
    const r = rng(12), B = new Batch();
    const tryAdd = (x, z, R) => { if (pondD(x, z) > -0.1) return; for (const s of stones) if (Math.hypot(s.x - x, s.z - z) < (s.R + R) * 1.08) return; stones.push({ x, z, R }); };
    for (const R0 of [0.6, 0.48, 0.36]) for (let i = 0; i < 700; i++) {
      const z = lerp(3.15, 12.6, r()), side = lerp(0.42, 0.1, clamp((z - 3) / 6)), x = cx(z) + hw(z) * lerp(-0.95, side, r());
      tryAdd(x, z, R0 * lerp(0.9, 1.1, r()));
    }
    for (const s of stones) {
      const k = 7 + (r() * 3 | 0), corner = []; const a0 = r() * 6.28;
      for (let i = 0; i < k; i++) corner.push([a0 + (i + (r() - 0.5) * 0.45) / k * 6.283, s.R * lerp(0.9, 1.08, r())]);
      const seg = 40, rim = [];
      for (let i = 0; i < seg; i++) { // polygon edge, softened
        const a = a0 + i / seg * 6.283; let best = 1e9;
        for (let c = 0; c < k; c++) { const [a1, r1] = corner[c], [a2, r2] = corner[(c + 1) % k]; const X1 = Math.cos(a1) * r1, Z1 = Math.sin(a1) * r1, X2 = Math.cos(a2) * r2, Z2 = Math.sin(a2) * r2; const ex = X2 - X1, ez = Z2 - Z1, nx = ez, nz = -ex, L = Math.hypot(nx, nz), dd = (X1 * nx + Z1 * nz) / L, q = (Math.cos(a) * nx + Math.sin(a) * nz) / L; if (q > 0.01) best = Math.min(best, dd / q); }
        rim.push([a, best * (0.985 + 0.03 * noise(i * 0.7, s.x * 9))]);
      }
      const top = 0.055 + r() * 0.03, tx = (r() - 0.5) * 0.03, tz = (r() - 0.5) * 0.03, P = [], U = [], I = [];
      const rings = [[0, 0.004], [0.45, 0.004], [0.8, 0.002], [0.93, -0.004], [0.985, -0.022], [1.0, -0.05], [0.97, -0.15], [0.7, -0.3]];
      for (const [f, dy] of rings) for (const [a, R] of rim) { const X = Math.cos(a) * R * f, Z = Math.sin(a) * R * f; P.push(X, top + dy + X * tx + Z * tz + (f < 0.95 ? (noise((s.x + X) * 5 + 60, (s.z + Z) * 5 + 60) - 0.5) * 0.016 : 0), Z); U.push((s.x + X) * 0.7, (s.z + Z + dy * 2) * 0.7); }
      for (let q = 0; q < rings.length - 1; q++) for (let i = 0; i < seg; i++) { const a = q * seg + i, b = q * seg + (i + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
      for (let i = 0; i < seg; i++) g.attributes.normal.setXYZ(i, 0, 1, 0);
      s.y = top; B.add(g, new THREE.Matrix4().makeTranslation(s.x, 0, s.z));
    }
    scene.add(B.mesh(std({ ...tex.stone, color: 0x6d6880, roughness: 0.5, normalScale: N2(0.38), envMapIntensity: 1.2 })));
  }

  // ---- pebbles on the pond floor and boulders round the bank
  {
    const r = rng(31), rock = detail => {
    const geo = new THREE.IcosahedronGeometry(1, detail), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.42 * noise(x * 1.6 + 20, y * 1.6 + z * 1.3 + 20); p.setXYZ(i, x * k, y * k * 0.62, z * k); }
    // weld-friendly smooth normals from position keep the facets from showing
    { const m = new Map(); geo.computeVertexNormals(); const n = geo.attributes.normal; const key = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const k = key(i), v = m.get(k) || [0, 0, 0]; v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); m.set(k, v); } for (let i = 0; i < p.count; i++) { const v = m.get(key(i)), l = Math.hypot(...v); n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); } }
    return geo; };
    const list = [];
    for (let i = 0; i < 5200 && list.length < Q.pebbles; i++) { const x = lerp(-3, 5, r()), z = lerp(2.8, 13, r()), d = pondD(x, z); if (d > -0.05) continue; const s = lerp(0.03, 0.1, r() ** 2); list.push([x, groundY(x, z) + s * 0.2, z, s, 0.6 + r() * 0.9]); }
    for (let i = 0; i < 6000 && list.length < Q.pebbles + 120; i++) { const x = lerp(-4.5, 7, r()), z = lerp(3, 14, r()), d = pondD(x, z); if (d < 0.0 || d > 0.2) continue; const s = lerp(0.07, 0.26, r() ** 2.2); list.push([x, groundY(x, z) + s * 0.1, z, s, 0.45 + r() * 0.5]); }
    const cut = list.findIndex(p => p[1] > 0), mat = std({ ...tex.stone, color: 0x9a94a4, roughness: 0.45, normalScale: N2(0.7) });
    // plain stones under the water, finer ones on the bank where they catch the light
    for (const [part, detail] of [[list.slice(0, cut), 1], [list.slice(cut), 3]]) {
    const im = new THREE.InstancedMesh(rock(detail), mat, part.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), C = new THREE.Color();
    part.forEach(([x, y, z, s, k], i) => { e.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5); im.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s * lerp(0.7, 1.1, r()), s * lerp(0.8, 1.2, r())))); im.setColorAt(i, C.setRGB(k, k * lerp(0.9, 1.02, r()), k)); });
    im.castShadow = detail > 1; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); if (detail === 1) pebbles = im;
    }
  }

  // ---- grass: tufts of curved blades, lit per vertex by every lamp
  let grass;
  {
    const r = rng(64), P = [], H = [], I = [];
    for (let b = 0; b < 7; b++) {
      const a = r() * 6.28, d = r() * 0.09, h = lerp(0.55, 1, r()), ln = lerp(0.15, 0.55, r()), w = 0.0085, o = P.length / 3, ca = Math.cos(a), sa = Math.sin(a), bx = Math.cos(a * 3.1) * d, bz = Math.sin(a * 3.1) * d;
      for (const [t, wd] of [[0, 1], [0.4, 0.95], [0.75, 0.6]]) for (const s of [-1, 1]) { P.push(bx + ca * ln * t * t * h - sa * w * wd * s, t * h, bz + sa * ln * t * t * h + ca * w * wd * s); H.push(t); }
      P.push(bx + ca * ln * h, h * 0.97, bz + sa * ln * h); H.push(1);
      I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6);
    }
    const A = [], R2 = [];
    for (let i = 0; i < Q.grass * 14 && A.length < Q.grass * 4; i++) {
      const x = lerp(-15, 14, r()), z = lerp(-9, 13.4, r());
      const near = Math.hypot(x + 2.6, z - 11);
      if (r() > Math.max(0.06, 1.15 - near / 11)) continue;
      const d = pondD(x, z); if (d < 0.1 || inShop(x, z, 0.3)) continue;
      const y = groundY(x, z); if (y < 0.0) continue;
      const cl = fbm(x * 0.8 + 70, z * 0.8 + 70, 2); if (r() > cl * 1.9 - 0.15) continue;
      A.push(x, y - 0.02, z, lerp(0.16, 0.44, r()) * lerp(0.6, 1.25, cl) * smooth(0.02, 0.5, d + 0.12)); R2.push(r() * 6.28, r(), r(), cl);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1)); g.setIndex(I);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(new Float32Array(R2), 4)); g.instanceCount = A.length / 4;
    grass = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: lampUniforms(),
      vertexShader: LIGHT_GLSL + /* glsl */`attribute vec4 aPos, aRnd; attribute float aH; varying vec3 vC; varying float vD;
        void main(){
          float c=cos(aRnd.x), s=sin(aRnd.x); vec3 q=position; q.xz=mat2(c,-s,s,c)*q.xz;
          vec3 p=aPos.xyz+q*vec3(aPos.w*1.5,aPos.w,aPos.w*1.5);
          float ph=dot(aPos.xz,vec2(.9,.7));
          float g=sin(uTime*1.4+ph)+.5*sin(uTime*3.1+ph*2.3);
          p.xz+=vec2(.8,.35)*g*.028*uWind*aH*aH*(aPos.w*3.); p.y-=.01*aH*sin(uTime*9.+aRnd.y*40.);
          vec3 n=normalize(vec3(q.x*2.,1.1,q.z*2.));
          vec3 L=lampLight(p,n,.5,.7)*1.15+skyLight(n)*1.0+uMoonCol*.35*max(0.,dot(n,uMoonDir)*.5+.5);
          float ao=mix(.12,1.,aH*aH*.6+aH*.4);
          vec3 base=mix(vec3(.05,.1,.035),vec3(.17,.25,.075),aRnd.z*.6+aH*.4); base=mix(base,vec3(.24,.2,.09),step(.93,aRnd.y)*.6);
          vC=base*L*ao*1.25; vec4 mv=viewMatrix*vec4(p,1.); vD=-mv.z;
          // wet blades glint
          vec3 V=normalize(cameraPosition-p); vC+=uMoonCol*pow(max(0.,dot(normalize(V+uMoonDir),n)),24.)*.12*aH;
          gl_Position=projectionMatrix*mv; }`,
      fragmentShader: LIGHT_GLSL + `varying vec3 vC; varying float vD; void main(){ gl_FragColor=vec4(applyFog(vC,vD),1.); }`,
    }));
    grass.frustumCulled = false; scene.add(grass);
  }

  // ---- koi
  const koi = (() => {
    const P = [], T = [], I = [], sec = 16, rad = 10;
    const w = t => 0.085 * Math.pow(Math.sin(Math.PI * Math.pow(t * 0.94 + 0.03, 0.62)), 0.9) + 0.004;
    for (let i = 0; i <= sec; i++) { const t = i / sec; for (let k = 0; k <= rad; k++) { const a = k / rad * 6.283; P.push(Math.cos(a) * w(t), Math.sin(a) * w(t) * 1.12, 0.32 - t * 0.6); T.push(t, 0); } }
    for (let i = 0; i < sec; i++) for (let k = 0; k < rad; k++) { const a = i * (rad + 1) + k; I.push(a, a + 1, a + rad + 1, a + 1, a + rad + 2, a + rad + 1); }
    const fin = pts => { const o = P.length / 3; for (const q of pts) { P.push(...q); T.push((0.32 - q[2]) / 0.6, 1); } for (let i = 1; i < pts.length - 1; i++) I.push(o, o + i, o + i + 1); };
    // the tail fans almost flat so it reads from above
    fin([[0, 0, -0.25], [0.02, 0.04, -0.33], [0.075, 0.07, -0.46], [0.03, 0.02, -0.41], [0, 0, -0.39]]); fin([[0, 0, -0.25], [-0.02, -0.02, -0.33], [-0.075, 0, -0.46], [-0.03, 0.01, -0.41], [0, 0, -0.39]]);
    fin([[0, 0.085, 0.1], [0.012, 0.15, 0.02], [0, 0.12, -0.12], [0, 0.07, -0.13]]);
    for (const s of [1, -1]) fin([[s * 0.07, -0.02, 0.16], [s * 0.19, -0.03, 0.09], [s * 0.18, -0.03, 0.03], [s * 0.1, -0.02, 0.07]]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals();
    const n = Q.koi, seeds = new Float32Array(n).map((_, i) => i * 7.31 + 1.7); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    const im = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: lampUniforms(),
      vertexShader: LIGHT_GLSL + /* glsl */`attribute vec2 aT; attribute float aSeed; varying vec2 vT; varying vec3 vP, vN, vW; varying float vS, vD;
        void main(){ vec3 p=position; vT=aT; vP=p; vS=aSeed;
          float a=aT.x*aT.x*.075+.006; p.x+=a*sin(aT.x*5.2-uTime*(4.2+fract(aSeed)*1.5)+aSeed);
          if(aT.y>.5&&abs(position.x)>.09&&position.z>0.) p.y+=.02*sin(uTime*3.+aSeed);
          vec4 w=modelMatrix*instanceMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: LIGHT_GLSL + /* glsl */`varying vec2 vT; varying vec3 vP, vN, vW; varying float vS, vD;
        float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
          float k=n2(vP.xz*vec2(13.,9.)+vS*3.1), kind=fract(vS*.37);
          vec3 c=mix(vec3(.95,.9,.84),vec3(.95,.2,.035),smoothstep(.4,.5,k+(kind>.6?.35:0.)));
          if(kind<.35) c=mix(c,vec3(.03,.03,.05),smoothstep(.62,.68,n2(vP.xz*vec2(17.,14.)+vS*9.)));
          if(vT.y>.5) c=mix(c,vec3(.95,.72,.6),.5);
          vec3 L=lampLight(vW,n,.4,.4)*2.2+skyLight(n)*1.4+.10; vec3 V=normalize(cameraPosition-vW);
          gl_FragColor=vec4(c*L+pow(max(0.,dot(n,normalize(V+vec3(0.,1.,0.)))),30.)*.2,1.); }`,
    }), n);
    im.frustumCulled = false; scene.add(im);
    const r = rng(3), S = seeds.map ? Array.from({ length: n }, () => ({ zc: lerp(6.2, 10.4, r()), az: lerp(1.2, 2.6, r()), w1: lerp(0.09, 0.17, r()), p1: r() * 6.28, w2: lerp(0.13, 0.24, r()), p2: r() * 6.28, y: lerp(-0.3, -0.15, r()), s: lerp(0.62, 1.05, r()) })) : [];
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), po = new THREE.Vector3();
    const at = (k, t) => { const z = clamp(k.zc + k.az * Math.sin(t * k.w1 + k.p1), 3.9, 12.4); return [cx(z) + hw(z) * (0.12 + 0.6 * Math.sin(t * k.w2 + k.p2)), z]; };
    return t => { S.forEach((k, i) => { const [x, z] = at(k, t), [x2, z2] = at(k, t + 0.4); q.setFromAxisAngle(Y, Math.atan2(x2 - x, z2 - z)); im.setMatrixAt(i, M.compose(po.set(x, k.y + 0.03 * Math.sin(t * 0.7 + i), z), q, sc.setScalar(k.s))); }); im.instanceMatrix.needsUpdate = true; };
  })();

  // ---- stone lanterns
  const at = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  const flatT = canvasTex(4, 4, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); });
  const hex = (pts, seg = 6) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg).toNonIndexed(); g.computeVertexNormals(); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + p.getZ(i)) * 0.8, (p.getY(i) + p.getZ(i) * 0.4) * 0.8); return g; };
  const stoneM = std({ ...tex.stone, color: 0xc4bdca, roughness: 0.6, normalScale: N2(1.3) });
  for (const [x, z, ry, s] of [[-5.05, 3.7, 0.35, 1], [6.6, 2.6, 0.1, 0.95]]) {
    const G = new THREE.Group(); G.position.set(x, groundY(x, z) - 0.05, z); G.scale.setScalar(s); G.rotation.y = ry; scene.add(G);
    const B = new Batch();
    B.add(hex([[0, 0], [0.36, 0], [0.36, 0.1], [0.3, 0.16], [0.2, 0.2], [0, 0.2]]));
    B.add(new THREE.CylinderGeometry(0.125, 0.15, 0.82, 20), at(0, 0.58, 0)); B.add(new THREE.CylinderGeometry(0.155, 0.155, 0.06, 20), at(0, 0.6, 0));
    B.add(hex([[0, 0.96], [0.14, 0.96], [0.31, 1.07], [0.33, 1.1], [0.33, 1.17], [0.27, 1.18], [0, 1.18]]));
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; B.add(bevelBox(0.055, 0.36, 0.055, 0.008, i), at(Math.sin(a) * 0.235, 1.35, Math.cos(a) * 0.235, a)); }
    B.add(hex([[0, 1.52], [0.27, 1.52], [0.3, 1.56], [0, 1.57]]));
    // roof with lifted corners
    const rf = new THREE.LatheGeometry([[0.0, 1.55], [0.52, 1.535], [0.56, 1.57], [0.54, 1.61], [0.38, 1.7], [0.2, 1.79], [0.1, 1.84], [0, 1.85]].map(p => new THREE.Vector2(...p)), 36); { const p = rf.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), R = Math.hypot(X, Z), a = Math.atan2(X, Z), c = Math.abs(Math.cos(a * 3)); const k = 1 - 0.1 * (1 - c) * smooth(0.1, 0.5, R); p.setXYZ(i, X * k, p.getY(i) + 0.05 * Math.pow(c, 6) * smooth(0.2, 0.55, R), Z * k); } rf.computeVertexNormals(); }
    B.add(rf); B.add(hex([[0, 1.83], [0.09, 1.84], [0.1, 1.88], [0.07, 1.9], [0.1, 1.95], [0.085, 2.02], [0, 2.1]], 14));
    G.add(B.mesh(stoneM));
    const pg = new THREE.CylinderGeometry(0.2, 0.2, 0.36, 6, 1, true).toNonIndexed(); pg.computeVertexNormals();
    const paper = new THREE.Mesh(pg, paperMaterial(flatT, [1.0, 0.56, 0.18], 1.9, [0, -0.05, 0], true)); paper.position.y = 1.35; G.add(paper);
    const bars = new Batch(); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 6.283; bars.add(bevelBox(0.012, 0.36, 0.012, 0.002, i), at(Math.sin(a) * 0.18, 1.35, Math.cos(a) * 0.18, a)); } G.add(bars.mesh(std({ color: 0x2a1a12, roughness: 0.8 })));
  }

  // ---- string lights on sagging wires
  {
    const W = new Batch(), b = [], bulb = new THREE.SphereGeometry(1, 18, 14);
    const run = (a, c, n, sag, R) => {
      const A = new THREE.Vector3(...a), C = new THREE.Vector3(...c), pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20, p = A.clone().lerp(C, t); p.y -= sag * 4 * t * (1 - t); pts.push(p); }
      W.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.007, 4));
      for (let i = 0; i < n; i++) { const t = (i + 0.6) / n, p = A.clone().lerp(C, t); p.y -= sag * 4 * t * (1 - t) + R + 0.05; b.push([p, R]); W.add(new THREE.CylinderGeometry(R * 0.4, R * 0.45, 0.07, 10), at(p.x, p.y + R + 0.015, p.z)); }
    };
    run([-3.66, 2.95, 2.6], [-8.9, 3.75, 4.6], 4, 0.18, 0.125); run([-3.66, 2.9, -2.2], [-9.4, 3.1, -3.2], 5, 0.22, 0.09);
    run([4.35, 2.95, 2.4], [9.4, 3.55, 2.4], 4, 0.2, 0.115); run([4.3, 2.9, -2.4], [10.5, 3.2, -3.4], 4, 0.2, 0.09);
    scene.add(W.mesh(std({ color: 0x0c0a10, roughness: 0.8 }), false));
    const im = new THREE.InstancedMesh(bulb, new THREE.ShaderMaterial({ uniforms: lampUniforms(), vertexShader: LIGHT_GLSL + `varying vec3 vN,vV; varying float vD; void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vN=normalize(position); vV=normalize(cameraPosition-w.xyz); vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`, fragmentShader: LIGHT_GLSL + `varying vec3 vN,vV; varying float vD; void main(){ float f=max(0.,dot(normalize(vN),normalize(vV))); vec3 c=mix(vec3(1.9,.95,.36),vec3(4.4,3.1,1.65),pow(f,1.3)); gl_FragColor=vec4(applyFog(c,vD*.6),1.); }` }), b.length);
    b.forEach(([p, R], i) => im.setMatrixAt(i, new THREE.Matrix4().makeScale(R, R, R).setPosition(p))); im.frustumCulled = false; scene.add(im);
  }

  // ---- sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: lampUniforms(),
    vertexShader: `varying vec3 vP; void main(){ vP=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: LIGHT_GLSL + /* glsl */`varying vec3 vP;
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 d=normalize(vP); float y=max(d.y,0.);
        vec3 c=mix(vec3(.088,.072,.215),vec3(.05,.036,.13),smoothstep(.0,.6,y));
        vec2 q=d.xz/(y+.22)*1.3+uTime*.004; float n=n2(q)*.5+n2(q*2.1)*.3+n2(q*4.3)*.2;
        c*=.72+.62*n; c+=uMoonCol*.09*pow(max(0.,dot(d,uMoonDir)),5.)*(.6+n);
        c=mix(uFog.rgb*1.15,c,smoothstep(-.02,.2,d.y)); gl_FragColor=vec4(c,1.); }`,
  }));
  sky.renderOrder = 10; sky.frustumCulled = false; scene.add(sky);

  return { grass, stones, koi, sky, pebbles };
}

// Image-based light for wet reflections: a purple sky with a warm band where the shop stands.
export function buildEnvironment(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: `varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec3 p; void main(){ vec3 d=normalize(p); vec3 c=mix(vec3(.11,.09,.25),vec3(.055,.045,.15),smoothstep(0.,.8,d.y)); c=mix(vec3(.012,.01,.018),c,smoothstep(-.12,.1,d.y)); gl_FragColor=vec4(c,1.); }` })));
  const box = (x, y, z, w, h, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  box(0, 1.6, -9, 6, 1.6, [1.6, 0.8, 0.32]); box(-8, 1.5, 2, 1, 1, [2.4, 1.4, 0.6]); box(8, 1.5, 1, 1, 1, [2.4, 1.4, 0.6]); box(0, 3.4, -9, 6, 0.6, [1.2, 0.2, 0.1]);
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.02); pm.dispose();
  return rt.texture;
}
