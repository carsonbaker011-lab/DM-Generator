import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { COMMON } from './shaders.js';
import { LOCATIONS } from './locations.js';
import { buildCity } from './city.js';
const A = 'assets/'; const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); const V3 = (a) => new THREE.Vector3(...a);
const mstep = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const loadGLB = f => gl.loadAsync(A + f);
export async function gz(f) { const r = await fetch(A + f); if (!r.ok) throw new Error(f); const b = new Uint8Array(await r.arrayBuffer()); if (b[0] !== 31) return b.buffer; return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
export function tex(f, { srgb = false, rep = true, aniso = 4, mip = true } = {}) {
  return new Promise((ok, no) => new THREE.TextureLoader().load(A + f, t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.generateMipmaps = mip; if (!mip) t.minFilter = THREE.LinearFilter; t.needsUpdate = true; ok(t); }, undefined, () => no(new Error(f))));
}
const fsVS = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

export async function buildWorld(id, renderer, shared, quality, progress) {
  const L = LOCATIONS[id], scene = new THREE.Scene(), W = { id, L, scene, updates: [], blockers: [] }; let done = 0, total = 1;
  const track = p => { total++; return p.then(x => { progress(++done / total); return x; }); };
  const J = await (await fetch(`${A}world/${id}.json`)).json(); W.J = J; const N = J.n, S = J.size;
  const pbr = { forest: ['grass', 'petals', 'rock', 'stone'], island: ['grass', 'sand', 'rock', 'stone'], city: ['stone'] }[id];
  const propTex = { forest: ['wood', 'redwood', 'stone', 'tile', 'plaster', 'straw', 'rock'], island: ['wood', 'redwood', 'straw', 'plaster', 'stone', 'rock', 'tile'], city: [] }[id];
  const names = [...new Set([...pbr, ...propTex])], T = {};
  const cards = { cherry0: 'blossom', cherry1: 'blossom', cedar0: 'cedar', broad0: 'green', palm0: 'frond', palm1: 'frond' };
  const [hBuf, tBuf, nTex, mTex, sky, waterN, noise, propsG, ...rest] = await Promise.all([
    track(gz(`world/${id}_h.gz.bin`)), track(gz(`world/${id}_t.gz.bin`)), track(tex(`world/${id}_n.webp`, { rep: false })), track(tex(`world/${id}_m.webp`, { rep: false })), track(tex(`sky/${id}.webp`)), track(tex('tex/water_n.webp')), track(tex('tex/noise.webp')), track(loadGLB(L.props)),
    ...names.map(n => track(Promise.all([tex(`tex/${n}_a.webp`, { srgb: true, aniso: 8 }), tex(`tex/${n}_n.webp`, { aniso: 4 })]).then(t => { T[n] = t; }))),
    ...J.treeTypes.map(t => track(Promise.all([loadGLB(`tree/${t}.glb`), tex(`tree/${cards[t]}_a.webp`, { srgb: true, rep: false }), tex(`tree/imp_${t}_a.webp`, { srgb: true, rep: false }), tex(`tree/imp_${t}_n.webp`, { rep: false })]))),
    ...(['forest', 'island'].includes(id) || J.treeTypes.length ? [track(tex('tex/bark_a.webp', { srgb: true }))] : [])
  ]);
  const trees = rest.slice(names.length, names.length + J.treeTypes.length), bark = rest[rest.length - 1];
  [nTex, mTex].forEach(t => { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.flipY = false; t.needsUpdate = true; }); sky.wrapT = THREE.ClampToEdgeWrapping;
  W.waterN = waterN; W.noise = noise;
  shared.tSky.value = sky; shared.sunDir.value.fromArray(J.sun).normalize(); shared.sunCol.value.fromArray(L.sun); shared.ambUp.value.fromArray(L.ambUp); shared.ambDn.value.fromArray(L.ambDn); shared.night.value = L.night;

  // ---- heights (delta + byte-plane encoded)
  const u8 = new Uint8Array(hBuf), H = new Float32Array(N * N), q = new Uint16Array(N * N), [lo, hi] = J.h, NN = N * N;
  for (let i = 0; i < NN; i++) q[i] = u8[i] | (u8[i + NN] << 8);
  for (let r = 0; r < N; r++) { let o = r * N; if (r) q[o] = q[o] + q[o - N]; for (let c = 1; c < N; c++) q[o + c] = q[o + c] + q[o + c - 1]; }
  for (let i = 0; i < NN; i++) H[i] = lo + q[i] / 65535 * (hi - lo);
  const hTex = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType); hTex.magFilter = hTex.minFilter = THREE.LinearFilter; hTex.wrapS = hTex.wrapT = THREE.MirroredRepeatWrapping; hTex.needsUpdate = true;
  const mir = v => { v = ((v % (2 * N)) + 2 * N) % (2 * N); return v >= N ? 2 * N - 1 - v : v; };
  W.height = (x, z) => { const u = (x / S + .5) * N - .5, v = (z / S + .5) * N - .5, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, h = (i, j) => H[mir(j) * N + mir(i)]; return (h(a, b) * (1 - f) + h(a + 1, b) * f) * (1 - g) + (h(a, b + 1) * (1 - f) + h(a + 1, b + 1) * f) * g; };

  // ---- image-based light from the sky panorama
  const eq = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter }); eq.texture.mapping = THREE.EquirectangularReflectionMapping;
  const em = new THREE.ShaderMaterial({ vertexShader: fsVS, uniforms: { ...shared, gnd: { value: V3(L.ambDn) } }, fragmentShader: COMMON + 'varying vec2 vUv; uniform vec3 gnd; void main(){ float p=(vUv.x-.5)*6.2831853, t=(vUv.y-.5)*3.14159265; vec3 d=vec3(cos(t)*sin(p),sin(t),-cos(t)*cos(p)); d=vec3(cos(t)*cos(p),sin(t),cos(t)*sin(p)); vec3 c=min(skyTex(d,2.),vec3(7.)); gl_FragColor=vec4(mix(gnd,c,smoothstep(-.12,.02,d.y)),1.); }', depthTest: false });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), em); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); renderer.setRenderTarget(eq); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null); }
  const pm = new THREE.PMREMGenerator(renderer), envRT = pm.fromEquirectangular(eq.texture); pm.dispose(); eq.dispose(); scene.environment = envRT.texture; scene.environmentIntensity = L.env; W.envRT = envRT;

  // ---- sun
  const sun = new THREE.DirectionalLight(new THREE.Color(...L.sun), 1); sun.intensity = Math.PI; scene.add(sun, sun.target); W.sun = sun;
  if (L.shadows && quality.shadow) { sun.castShadow = true; sun.shadow.mapSize.setScalar(quality.shadow); const c = sun.shadow.camera, R = 150; c.left = c.bottom = -R; c.right = c.top = R; c.near = 10; c.far = 1400; sun.shadow.bias = -.0006; sun.shadow.normalBias = .35; sun.shadow.radius = 2.2; }
  if (L.night) { const h = new THREE.HemisphereLight(new THREE.Color(.10, .13, .26), new THREE.Color(1.0, .62, .34), 1.1); scene.add(h); }
  W.updates.push((dt, cam, focus) => { const st = 300 / (quality.shadow || 2048) * 4, f = new THREE.Vector3(Math.round(focus.x / st) * st, Math.round(focus.y / st) * st, Math.round(focus.z / st) * st); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(shared.sunDir.value, 700); });

  terrain(); vegetation(); props(); if (id === 'city') await buildCity(W, shared, gz, { V3, tex }); if (L.petals) petals(); if (J.koi.length) koi();

  function terrain() {
    const G = 32, pos = [], idx = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) pos.push(i / G, 0, j / G); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i; idx.push(a, a + G + 1, a + 1, a + 1, a + G + 1, a + G + 2); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const MAX = 900, node = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); node.setUsage(THREE.DynamicDrawUsage); g.setAttribute('node', node);
    const K = quality.terrain, U = { tH: { value: hTex }, tN: { value: nTex }, tM: { value: mTex }, tNoise: { value: noise }, lodCam: { value: new THREE.Vector3() }, ...shared };
    pbr.forEach((n, i) => { U['a' + i] = { value: T[n][0] }; U['n' + i] = { value: T[n][1] }; });
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 node; uniform sampler2D tH; uniform vec3 lodCam; varying vec3 wP; float hAt(vec2 p){return textureLod(tH,p/${S.toFixed(1)}+.5,0.).r;}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
        .replace('#include <begin_vertex>', `vec2 gp=position.xz*${G}.; vec2 wp=node.xy+position.xz*node.z; float dd=length(vec3(wp-lodCam.xz,lodCam.y)); float mo=smoothstep(.72,.97,dd/(node.z*2.*${K.toFixed(2)})); wp-=fract(gp*.5)*2.*mo*node.z/${G}.; vec3 transformed=vec3(wp.x,hAt(wp),wp.y); wP=transformed;`);
      const decl = pbr.map((_, i) => `uniform sampler2D a${i},n${i};`).join('');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\n${decl} uniform sampler2D tN,tM,tNoise; varying vec3 wP; vec3 gN; float gAO,gSh,gR; vec3 gE;
        vec3 tri2(sampler2D t,vec2 p,float s){ return mix(texture2D(t,p*s).rgb,texture2D(t,p.yx*s*.231+.37).rgb,.45); }
        vec3 nrm(sampler2D t,vec2 p,float s,float d){ vec3 n=texture2D(t,p*s).rgb; vec3 f=texture2D(t,p.yx*s*.231+.37).rgb; n.xy=(n.xy-.5)*2.*(1.-smoothstep(60.,350.,d))+(f.yx-.5)*1.6*(1.-smoothstep(500.,3000.,d)); return n; }`)
        .replace('#include <map_fragment>', GROUND[id].replaceAll('SIZE', S.toFixed(1)))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normal;').replace('#include <normal_fragment_maps>', '')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=gSh; reflectedLight.directSpecular*=gSh; reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=gAO*.6;');
    };
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
    const fr = new THREE.Frustum(), mat = new THREE.Matrix4(), box = new THREE.Box3();
    W.updates.push((dt, cam) => {
      const c = cam.position; U.lodCam.value.set(c.x, Math.max(0, c.y - 20) * .8, c.z); const cy = U.lodCam.value.y; fr.setFromProjectionMatrix(mat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let n = 0; const a = node.array;
      const rec = (x, z, s) => {
        box.min.set(x, lo, z); box.max.set(x + s, hi, z + s); if (!fr.intersectsBox(box)) return;
        const dx = Math.max(x - c.x, 0, c.x - x - s), dz = Math.max(z - c.z, 0, c.z - z - s), d = Math.hypot(dx, dz, cy);
        if (s > 128 && d < s * K) { const h = s / 2; rec(x, z, h); rec(x + h, z, h); rec(x, z + h, h); rec(x + h, z + h, h); } else if (n < MAX) { a[n * 3] = x; a[n * 3 + 1] = z; a[n * 3 + 2] = s; n++; }
      };
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) rec(i * S - S / 2, j * S - S / 2, S); g.instanceCount = n; node.needsUpdate = true;
    });
  }

  function vegetation() {
    const n = J.trees, dv = new DataView(tBuf), P = new Float32Array(n * 4), Q = new Float32Array(n * 2), ty = new Uint8Array(n); const C = 128, GC = S / C, cell = new Map();
    for (let i = 0; i < n; i++) {
      P[i * 4] = dv.getUint16(i * 2, true) / 65535 * S - S / 2; P[i * 4 + 2] = dv.getUint16(n * 2 + i * 2, true) / 65535 * S - S / 2; P[i * 4 + 1] = dv.getFloat32(n * 4 + i * 4, true); P[i * 4 + 3] = dv.getUint8(n * 8 + i) / 100;
      Q[i * 2] = dv.getUint8(n * 9 + i) / 255 * 6.2832; ty[i] = dv.getUint8(n * 10 + i); Q[i * 2 + 1] = dv.getUint8(n * 11 + i) / 255;
      const k = Math.floor((P[i * 4 + 2] + S / 2) / C) * GC + Math.floor((P[i * 4] + S / 2) / C); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i);
    }
    const crown = t => { const m = J.imp[t]; return m; };
    W.hitTree = (x, y, z) => { const cx = Math.floor((x + S / 2) / C), cz = Math.floor((z + S / 2) / C); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = cell.get((cz + b) * GC + cx + a); if (l) for (const i of l) { const s = P[i * 4 + 3], c = crown(J.treeTypes[ty[i]]), dx = x - P[i * 4], dz = z - P[i * 4 + 2], r = (J.treeTypes[ty[i]].startsWith('c') && J.treeTypes[ty[i]] !== 'cedar0' ? .48 : .28) * c.R * s; if (dx * dx + dz * dz < r * r && y < P[i * 4 + 1] + (c.cz + c.R * .45) * s) return true; } } return false; };
    const near = quality.treeNear, mid = quality.treeMid;
    const vs = COMMON + `attribute vec4 iP; attribute vec2 iQ; varying vec2 vUv; varying vec3 vN,vW; varying vec4 vC; varying float vSh,vD; uniform sampler2D tM; uniform float foliage;
      void main(){ float c=cos(iQ.x),s=sin(iQ.x); mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c); vec3 p=R*(position*iP.w); float sw=foliage*(sin(uTime*1.3+iP.x*.1+position.y*.6)*.05+sin(uTime*3.1+position.x*2.+iP.z)*.025); p.xz+=sw*position.y*.12; vec3 w=p+iP.xyz; vW=w; vN=normalize(R*normal); vUv=uv; vC=vec4(color.rgb,iQ.y); vSh=smoothstep(.10,.27,textureLod(tM,iP.xz/${S.toFixed(1)}+.5,0.).b); if(night>.5)vSh=1.; vec4 mv=viewMatrix*vec4(w,1.); vD=length(w-cameraPosition); gl_Position=projectionMatrix*mv; }`;
    const fsTree = (cut, fol) => COMMON + `varying vec2 vUv; varying vec3 vN,vW; varying vec4 vC; varying float vSh,vD; uniform sampler2D map; uniform vec3 tint; uniform float tr,d0,d1; uniform vec3 lamp;
      void main(){ float di=dither(gl_FragCoord.xy); if(di<smoothstep(d1*.86,d1,vD)) discard; if(d0>0.&&di>smoothstep(d0*.86,d0,vD)) discard; vec4 t=texture2D(map,vUv${fol ? '' : '*.7'}); ${cut ? `float al=t.a*(1.+min(vD*.004,.8)); if(al<.42) discard;` : ''}
      vec3 V=normalize(cameraPosition-vW); vec3 N=normalize(vN); ${fol ? '' : 'if(!gl_FrontFacing)N=-N;'} vec3 a=t.rgb*${fol ? 'tint*(.86+.28*vC.a)' : '1.2'}; gl_FragColor=vec4(leafLight(a,N,V,vC.r*vC.r,vSh,${fol ? 'tr' : '0.'})+a*lamp,1.); }`;
    trees.forEach(([glb, card, impA, impN], ti) => {
      const name = J.treeTypes[ti], list = []; for (let i = 0; i < n; i++) if (ty[i] === ti) list.push(i);
      const tint = V3(L.treeTint[ti]), lamp = V3(L.night ? [.10, .07, .04] : [0, 0, 0]); const lods = [0, 1].map(l => { const o = []; glb.scene.traverse(m => { const k = /^[a-z]+\d_(\d)/.exec(m.name) || /^[a-z]+\d_(\d)/.exec(m.parent?.name || ''); if (m.isMesh && k && +k[1] === l) o.push(m); }); return o; });
      const sets = lods.map((ms, l) => {
        const cap = l ? 5200 : 700, ip = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), iq = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); ip.setUsage(THREE.DynamicDrawUsage); iq.setUsage(THREE.DynamicDrawUsage); const gs = [];
        ms.forEach(m => {
          m.updateWorldMatrix(true, false); const src = m.geometry.clone(); src.deleteAttribute('tangent'); const g = new THREE.InstancedBufferGeometry(); g.index = src.index;
          const dq = (at, k) => { const o = new Float32Array(at.count * k); for (let i = 0; i < at.count; i++) for (let j = 0; j < k; j++) o[i * k + j] = at.getComponent(i, j); return new THREE.BufferAttribute(o, k); };
          const po = dq(src.attributes.position, 3).applyMatrix4(m.matrixWorld); g.setAttribute('position', po); g.setAttribute('normal', dq(src.attributes.normal, 3)); g.setAttribute('uv', dq(src.attributes.uv, 2)); g.setAttribute('color', dq(src.attributes.color, 3)); g.setAttribute('iP', ip); g.setAttribute('iQ', iq);
          const fol = !['bark', 'palmbark', 'coco'].includes(m.material.name), map = fol ? card : bark;
          const mat = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fsTree(fol, fol), side: THREE.DoubleSide, vertexColors: true, uniforms: { ...shared, tM: { value: mTex }, map: { value: map }, tint: { value: tint }, lamp: { value: lamp }, tr: { value: L.treeTr[ti] }, foliage: { value: fol ? 1 : .3 }, d0: { value: l ? near : 0 }, d1: { value: l ? mid : near } } });
          mat.defines = { USE_COLOR: '' }; const me = new THREE.Mesh(g, mat); me.frustumCulled = false; scene.add(me); gs.push(g);
          if (l === 1 && L.shadows) { me.castShadow = true; me.customDepthMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map } }, vertexShader: `attribute vec4 iP; attribute vec2 iQ; varying vec2 vUv; void main(){ float c=cos(iQ.x),s=sin(iQ.x); vec3 p=mat3(c,0.,-s,0.,1.,0.,s,0.,c)*(position*iP.w)+iP.xyz; vUv=uv; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `varying vec2 vUv; uniform sampler2D map; void main(){ ${fol ? 'if(texture2D(map,vUv).a<.4) discard;' : ''} gl_FragColor=vec4(1.); }` }); }
        });
        return { ip, iq, gs, cap, n: 0 };
      });
      // impostors: 8 x 3 Cycles-rendered views per tree
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const ip = new Float32Array(list.length * 4), iq = new Float32Array(list.length * 2); list.forEach((i, k) => { ip.set(P.subarray(i * 4, i * 4 + 4), k * 4); iq.set(Q.subarray(i * 2, i * 2 + 2), k * 2); }); g.setAttribute('iP', new THREE.InstancedBufferAttribute(ip, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(iq, 2)); const imp = J.imp[name];
      const im = new THREE.ShaderMaterial({ uniforms: { ...shared, tM: { value: mTex }, map: { value: impA }, nmap: { value: impN }, tint: { value: tint }, lamp: { value: lamp }, tr: { value: L.treeTr[ti] }, d0: { value: mid }, far: { value: quality.treeFar } },
        vertexShader: COMMON + `attribute vec4 iP; attribute vec2 iQ; varying vec2 vUv,vL; varying vec3 vW; varying vec3 vI; varying float vSh,vD; uniform sampler2D tM; uniform float d0,far; void main(){ vec3 C=iP.xyz+vec3(0.,${imp.cz.toFixed(3)}*iP.w,0.); vec3 d=cameraPosition-C; vD=length(d); d/=vD; vSh=0.; vUv=vL=vec2(0.); vI=vec3(iQ,0.); vW=C; if(vD<d0*.84||vD>far){gl_Position=vec4(2.,2.,2.,1.);return;}
          float az=atan(-d.z,d.x)-iQ.x; az=mod(floor(az/.78539816+.5),8.); float el=asin(clamp(d.y,-1.,1.)); float e=el<.35?0.:el<.89?1.:2.; vec3 r=normalize(cross(vec3(0.,1.,0.),d)),u=cross(d,r); vec3 w=C+(r*position.x+u*position.y)*${imp.R.toFixed(3)}*iP.w; vW=w; vL=position.xy; vUv=(vec2(az,2.-e)+vec2(position.x,position.y)*.496+.5)/vec2(8.,3.); vSh=smoothstep(.10,.27,textureLod(tM,iP.xz/${S.toFixed(1)}+.5,0.).b); if(night>.5)vSh=1.; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
        fragmentShader: COMMON + `varying vec2 vUv,vL; varying vec3 vW,vI; varying float vSh,vD; uniform sampler2D map,nmap; uniform vec3 tint,lamp; uniform float tr,d0; void main(){ if(dither(gl_FragCoord.xy)>=smoothstep(d0*.86,d0,vD)) discard; vec4 t=texture2D(map,vUv); if(t.a*(1.+min(vD*.0006,.9))<.42) discard; vec3 n=texture2D(nmap,vUv).rgb*2.-1.; n=vec3(n.x,n.z,-n.y); float c=cos(vI.x),s=sin(vI.x); n=normalize(mat3(c,0.,-s,0.,1.,0.,s,0.,c)*n); vec3 a=t.rgb*tint*(.86+.28*vI.y)*1.12; gl_FragColor=vec4(leafLight(a,n,normalize(cameraPosition-vW),.8,vSh,tr)+a*lamp,1.); }` });
      const me = new THREE.Mesh(g, im); me.frustumCulled = false; scene.add(me); W['sets' + ti] = sets;
    });
    let last = new THREE.Vector3(1e9, 0, 0), lastF = new THREE.Vector3(), fw = new THREE.Vector3(), cone = .5;
    W.updates.push((dt, cam) => {
      const c = cam.position; cam.getWorldDirection(fw); if (c.distanceToSquared(last) < 25 && fw.dot(lastF) > .996) return; last.copy(c); lastF.copy(fw); { const v = Math.tan(cam.fov * Math.PI / 360); cone = Math.cos(Math.min(1.5, Math.atan(v * Math.hypot(1, cam.aspect)) + .15)); } const cnt = trees.map((_, t) => W['sets' + t]); cnt.forEach(s => s.forEach(x => x.n = 0)); const R = mid + 60, k = Math.ceil(R / C), cx = Math.floor((c.x + S / 2) / C), cz = Math.floor((c.z + S / 2) / C);
      for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) { const gx = cx + a, gz = cz + b; if (gx < 0 || gz < 0 || gx >= GC || gz >= GC) continue; const l = cell.get(gz * GC + gx); if (l) for (const i of l) { const y = P[i * 4 + 1] + 5, d = Math.hypot(P[i * 4] - c.x, y - c.y, P[i * 4 + 2] - c.z), set = cnt[ty[i]], seen = d < 24 || (P[i * 4] - c.x) * fw.x + (y - c.y) * fw.y + (P[i * 4 + 2] - c.z) * fw.z > cone * d - 9; if (d < near + 14 && seen) put(set[0], i); if (d < mid + 14 && (seen ? d > near * .8 || L.shadows : L.shadows && d < 80)) put(set[1], i); } }
      cnt.forEach(s => s.forEach(x => { x.gs.forEach(g => g.instanceCount = x.n); x.ip.needsUpdate = x.iq.needsUpdate = true; }));
    });
    function put(s, i) { if (s.n >= s.cap) return; const o = s.n++; for (let j = 0; j < 4; j++) s.ip.array[o * 4 + j] = P[i * 4 + j]; s.iq.array[o * 2] = Q[i * 2]; s.iq.array[o * 2 + 1] = Q[i * 2 + 1]; }
  }

  function props() {
    const mats = {}, glow = L.night ? [1.0, .30, .10] : [1.0, .52, .20];
    const mk = n => {
      if (mats[n]) return mats[n]; let m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }); m.side = THREE.DoubleSide; let em = 'vec3(0.)';
      if (T[n]) { m.map = T[n][0]; m.normalMap = T[n][1]; m.normalScale.set(.9, .9); }
      const k = L.night ? 1 : 1; if (n === 'paper' || n === 'redpaper') { m.color.set(0); const c = n === 'paper' ? 'vec3(1.,.50,.17)' : 'vec3(1.,.13,.035)'; em = `${c}*(.55+2.1*pow(abs(dot(normalize(vViewPosition),normal)),1.6))*1.55`; }
      else if (n === 'gold') { m.color.setRGB(.95, .62, .22); m.metalness = 1; m.roughness = .3; } else if (n === 'glass') { m.color.setRGB(.05, .08, .10); m.roughness = .08; m.metalness = .3; } else if (n === 'lamp') { m.color.set(0); em = L.night ? 'vec3(2.6,1.9,1.1)' : 'vec3(.7,.75,.7)'; }
      else if (n === 'steel') { m.color.setRGB(.75, .10, .03); em = 'vec3(1.,.20,.045)*(.30+2.4*vColor.a)'; } else if (n === 'steelw') { m.color.setRGB(.6, .62, .68); em = 'vec3(.45,.62,1.)*(.10+1.2*vColor.a)'; } else if (n === 'deck') { m.color.setRGB(.2, .2, .24); em = 'vec3(.10,.06,.03)'; } else if (n === 'neon') em = '(.5+.5*cos(6.2832*(length(gl_FragCoord.xy)*0.+vNe*.006-uTime*.12+vec3(0.,.33,.67))))*2.6';
      m.onBeforeCompile = s => { s.uniforms.uTime = shared.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNe;').replace('#include <project_vertex>', '#include <project_vertex>\nvNe=transformed.x+transformed.z+transformed.y*.7;'); if (T[n]) { // these maps hold normal x,y in r,g and roughness in b
          const ch = THREE.ShaderChunk.normal_fragment_maps, a = 'texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;'; if (!ch.includes(a)) console.warn('normal map chunk changed');
          s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', ch.replace(a, a + ' mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );')).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( texture2D( normalMap, vNormalMapUv ).b, .12, 1. );'); }
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying float vNe;').replace('#include <color_fragment>', 'diffuseColor.rgb*=vColor.rgb;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=${em}+diffuseColor.rgb*vec3(${glow})*vColor.a*${L.night ? '1.2' : '2.2'};`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse*=vColor.r; reflectedLight.indirectSpecular*=vColor.r;'); };
      m.name = n; m.customProgramCacheKey = () => id + n; return mats[n] = m;
    };
    const by = {}; J.props.forEach(p => (by[p.n] ||= []).push(p)); const RAD = { hall: [13, 17], pagoda: [8, 34], gate: [6, 9], tea: [5, 7], hut: [5, 9], lighthouse: [3.5, 30], tower: [14, 200], wheel: [54, 114, .2], torii: [0, 0] };
    for (const n in by) {
      const o = propsG.scene.getObjectByName(n); if (!o) { console.warn('missing prop', n); continue; }
      const L2 = by[n]; o.updateWorldMatrix(true, true); o.traverse(m => { if (!m.isMesh) return; const im = new THREE.InstancedMesh(m.geometry, mk(m.material.name), L2.length); const q = new THREE.Quaternion(), M = new THREE.Matrix4(); L2.forEach((p, i) => { M.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.ry), new THREE.Vector3().setScalar(p.s)); im.setMatrixAt(i, M.multiply(m.matrixWorld)); }); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = !L.night; scene.add(im); });
      const r = RAD[n]; if (r && r[0]) L2.forEach(p => W.blockers.push([p.x, p.z, r[0] * p.s, p.y + r[1] * p.s]));
      if (n === 'pagoda' || n === 'tower') L2.forEach(p => W.blockers.push([p.x, p.z, 2.5, p.y + (n === 'tower' ? 255 : 41) * p.s]));
    }
    W.hitProp = (x, y, z) => W.blockers.some(b => y < b[3] && (x - b[0]) ** 2 + (z - b[1]) ** 2 < b[2] * b[2]);
  }

  function petals() {
    const n = quality.petals, B = 90, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, -.62, .18, 1, 0, 0, 0, .62, .18], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const r = new Float32Array(n * 4).map(Math.random); g.setAttribute('r', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared }, vertexShader: COMMON + `attribute vec4 r; varying vec3 vN; varying vec3 vC; void main(){ float t=uTime; vec3 b=vec3(${B}.); vec3 p=r.xyz*b*2.; p.y-=t*(1.1+r.w*1.1); p.x+=sin(t*.7+r.w*40.)*2.+t*2.2; p.z+=cos(t*.55+r.x*30.)*2.; p=mod(p-cameraPosition+b,b*2.)-b+cameraPosition; float a=t*(1.5+r.w*3.)+r.y*30.,c=t*1.1+r.z*40.; mat3 R=mat3(cos(a),0.,-sin(a),0.,1.,0.,sin(a),0.,cos(a))*mat3(1.,0.,0.,0.,cos(c),sin(c),0.,-sin(c),cos(c)); float d=length(p-cameraPosition); float s=.105*smoothstep(1.5,7.,d)*smoothstep(${B}.,${B * .7},d)*smoothstep(260.,120.,cameraPosition.y); vN=R*vec3(0.,0.,1.); vC=vec3(1.,.66+.2*r.w,.76+.12*r.w); gl_Position=projectionMatrix*viewMatrix*vec4(p+R*position*s,1.); }`, fragmentShader: COMMON + `varying vec3 vN,vC; void main(){ vec3 N=normalize(vN); float l=abs(dot(N,sunDir)); gl_FragColor=vec4(vC*(sunCol*(.18+.45*l)+ambUp*.9),1.); }` });
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; scene.add(me);
  }

  function koi() {
    const o = propsG.scene.getObjectByName('koi'); let src; o.traverse(m => { if (m.isMesh) src = m; }); src.updateWorldMatrix(true, false); const g = new THREE.InstancedBufferGeometry(); g.index = src.geometry.index; const f = (k, c) => { const at = src.geometry.attributes[k], a = new Float32Array(at.count * c); for (let i = 0; i < at.count; i++) for (let j = 0; j < c; j++) a[i * c + j] = at.getComponent(i, j); return new THREE.BufferAttribute(a, c); };
    g.setAttribute('position', f('position', 3).applyMatrix4(src.matrixWorld)); g.setAttribute('uv', f('uv', 2)); g.setAttribute('normal', f('normal', 3)); const a = [], b = []; J.koi.forEach(([x, z, r, n]) => { for (let i = 0; i < n * 3; i++) { const an = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r, px = x + Math.cos(an) * d, pz = z + Math.sin(an) * d; if (W.height(px, pz) > -1.6) continue; a.push(px, pz, 3 + Math.random() * 11, (Math.random() < .5 ? -1 : 1) * (.7 + Math.random() * .8)); b.push(Math.random(), Math.random(), 1.5 + Math.random() * 1.4); } });
    g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(b), 3)); g.instanceCount = b.length / 3;
    const me = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, tNoise: { value: noise } }, vertexShader: COMMON + `attribute vec4 a; attribute vec3 b; varying vec2 vUv; varying vec3 vN,vB; void main(){ float dir=sign(a.w), th=b.x*6.283+uTime*a.w/a.z; float x=position.x; float w=(.5-x); vec3 p=position; float bend=sin(uTime*5.*abs(a.w)+b.y*20.-w*5.5)*.13*w*w; p.z+=bend; p*=b.z; float h=dir>0.?th+1.5708:th-1.5708; vec3 q=vec3(p.x*cos(h)-p.z*sin(h),p.y,p.x*sin(h)+p.z*cos(h)); vec3 W=vec3(a.x+cos(th)*a.z,-.42-.5*b.y,a.y+sin(th)*a.z)+q; vUv=uv; vB=b; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(W,1.); }`, fragmentShader: COMMON + `varying vec2 vUv; varying vec3 vN,vB; uniform sampler2D tNoise; void main(){ float n=texture2D(tNoise,vec2(vUv.x*.12,vUv.y*.10)+vB.xy*7.).g; vec3 wht=vec3(.95,.92,.86),red=vec3(1.,.17,.02),gld=vec3(1.,.52,.05),blk=vec3(.03); vec3 c=vB.x<.3?mix(wht,red,smoothstep(.50,.54,n)):vB.x<.55?mix(red,wht,smoothstep(.62,.66,n)*.9):vB.x<.75?gld:vB.x<.9?mix(mix(wht,red,smoothstep(.5,.54,n)),blk,smoothstep(.70,.73,n)):wht; if(vUv.x>1.2)c=mix(c,wht,.5); gl_FragColor=vec4(c*(sunCol*.42+ambUp),1.); }` })); me.frustumCulled = false; scene.add(me);
  }
  W.textures = { T, sky, nTex, mTex, hTex };
  W.update = (dt, cam, focus) => { for (const u of W.updates) u(dt, cam, focus); };
  W.dispose = () => { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); envRT.dispose();[hTex, nTex, mTex, sky, waterN, noise, bark, ...Object.values(T).flat(), ...trees.flatMap(t => t.slice(1))].forEach(t => t && t.dispose()); if (sun.shadow.map) sun.shadow.map.dispose(); };
  return W;
}
const HEAD = `float dc=length(cameraPosition-wP); vec2 tu=wP.xz/SIZE+.5; vec3 gn=texture2D(tN,tu).rgb, gm=texture2D(tM,tu).rgb; vec2 fl=1.-2.*mod(floor(tu),2.); vec2 nxz=(gn.rg*2.-1.)*abs(fl)*sign(fl); gN=vec3(nxz.x,sqrt(max(0.05,1.-dot(nxz,nxz))),nxz.y); gAO=gn.b; gSh=gm.b; gE=vec3(0.); vec3 mac=texture2D(tNoise,wP.xz*.0011).rgb; float mid=texture2D(tNoise,wP.xz*.013).g; float slope=1.-gN.y; vec3 nn; vec3 al;
#define BUMP(k) gN=normalize(gN+vec3(nn.x,0.,-nn.y)*(k));
`;
const GROUND = {
  forest: HEAD + `
    float pk=smoothstep(.30,.72,gm.r+(mid-.5)*.5); vec3 g=tri2(a0,wP.xz,.16)*vec3(1.75,1.7,1.35); vec3 ng=nrm(n0,wP.xz,.16,dc); vec3 p=tri2(a1,wP.xz,.21)*1.15, np=nrm(n1,wP.xz,.21,dc); vec2 rp=abs(gN.x)>abs(gN.z)?wP.zy:wP.xy; vec3 r=tri2(a2,rp,.05)*1.15,nr=nrm(n2,rp,.05,dc);
    al=mix(g*mix(vec3(.8,.95,.8),vec3(1.25,1.12,.8),mac.r),p,pk); nn=mix(ng,np,pk);
    // distant slopes read as forest canopy
    float cv=smoothstep(26.,90.,wP.y)*smoothstep(700.,1700.,dc+length(wP.xz)*.25); vec2 cp=wP.xz*.05; vec3 cn=texture2D(tNoise,cp).rgb; float cc=smoothstep(.25,.75,cn.g*.6+cn.b*.5); vec3 can=mix(vec3(.018,.035,.012),vec3(.085,.135,.045),cc); can=mix(can,vec3(.62,.36,.42)*(.4+.75*cc),smoothstep(.60,.78,mac.g*.7+cn.r*.35)*smoothstep(520.,120.,wP.y)*.75); al=mix(al,can,cv); gN=normalize(gN+vec3(cn.b-.5,0.,cn.g-.5)*1.1*cv);
    float rk=smoothstep(.30,.46,slope+(mid-.5)*.12); al=mix(al,r,rk); nn=mix(nn,nr,rk); 
    vec3 st=tri2(a3,wP.xz,.30)*1.25,ns=nrm(n3,wP.xz,.30,dc); float pa=smoothstep(.35,.65,gm.g+(mid-.5)*.2); al=mix(al,mix(st,p,.28*step(.6,mid)),pa); nn=mix(nn,ns,pa);
    float bed=smoothstep(.45,-.25,wP.y); vec3 peb=st*vec3(1.0,.88,.68); al=mix(al,peb,bed); nn=mix(nn,ns,bed); al*=mix(1.,.55,smoothstep(.9,.1,wP.y)*step(-.3,wP.y)); gR=mix(nn.z,.35,smoothstep(.6,.1,wP.y)); BUMP(.95) diffuseColor.rgb=al;`,
  island: HEAD + `
    vec3 g=tri2(a0,wP.xz,.12)*vec3(1.55,1.75,1.1); vec3 ng=nrm(n0,wP.xz,.12,dc); vec3 cn=texture2D(tNoise,wP.xz*.035).rgb; float cv=smoothstep(250.,1100.,dc)*smoothstep(4.,12.,wP.y); g=mix(g,mix(vec3(.022,.052,.010),vec3(.11,.19,.035),smoothstep(.2,.8,cn.g*.6+cn.b*.5)),cv); 
    vec3 s=tri2(a1,wP.xz,.11)*1.12,ns=nrm(n1,wP.xz,.11,dc); vec2 rp=abs(gN.x)>abs(gN.z)?wP.zy:wP.xy; vec3 r=tri2(a2,rp,.03),nr=nrm(n2,rp,.03,dc); r=mix(r*vec3(.95,.82,.72),r*vec3(.55,.75,.35),smoothstep(.45,.7,mac.g+cn.r*.2)*smoothstep(620.,300.,wP.y)); r*=mix(1.,.62,smoothstep(420.,700.,wP.y));
    float rk=smoothstep(.30,.50,slope+(mid-.5)*.16)*smoothstep(4.,12.,wP.y); rk=max(rk,smoothstep(540.,680.,wP.y+mid*120.)); al=mix(g,s,smoothstep(.35,.6,gm.r+(mid-.5)*.3)); nn=mix(ng,ns,gm.r); al=mix(al,r,rk); nn=mix(nn,nr,rk); gN=normalize(gN+vec3(cn.b-.5,0.,cn.g-.5)*.9*cv*(1.-rk)*(1.-gm.r));
    float wet=smoothstep(1.25,.25,wP.y+(mid-.5)*.5); al*=mix(vec3(1.),vec3(.62,.55,.48),wet*step(-.6,wP.y)*(1.-smoothstep(-.1,-.6,wP.y)));
    if(wP.y<0.){ float co=gm.g*smoothstep(-.6,-1.6,wP.y); float c1=texture2D(tNoise,wP.xz*.09).b; vec3 cr=mix(vec3(.16,.11,.05),mix(vec3(.55,.28,.16),vec3(.30,.16,.34),step(.55,mac.b)),smoothstep(.45,.75,c1)); al=mix(al,cr,co*.85); gN=normalize(gN+vec3(c1-.5,0.,cn.g-.5)*2.*co); gSh=1.; }
    gSh*=1.-.55*smoothstep(.56,.70,texture2D(tNoise,wP.xz*.00022+vec2(uTime*.0011,uTime*.0006)).r); gR=mix(nn.z,.28,wet); BUMP(.9) diffuseColor.rgb=al;`,
  city: HEAD + `
    vec2 gr=vec2(112.,86.); vec2 id=floor(wP.xz/gr+.5), f=wP.xz-id*gr; vec2 hw=vec2(mod(id.x,4.)==0.?14.:8.,mod(id.y,4.)==0.?14.:8.); float inM=step(abs(tu.x-.5),.5)*step(abs(tu.y-.5),.5); float aa=max(fwidth(wP.x),fwidth(wP.z))+.02; 
    float rx=smoothstep(hw.x+aa,hw.x-aa,abs(f.x)),rz=smoothstep(hw.y+aa,hw.y-aa,abs(f.y)); float road=max(rx,rz)*smoothstep(.2,.6,gm.r); float cross_=rx*rz; float land=smoothstep(1.,2.8,wP.y);
    float n1=texture2D(tNoise,wP.xz*.06).b; vec2 pv=abs(fract(wP.xz/1.6)-.5); vec3 side=vec3(.11,.107,.105)*(.6+.6*n1)*mix(.7,1.,mix(smoothstep(.5,.47,max(pv.x,pv.y)),.9,smoothstep(20.,90.,dc))); al=mix(side,vec3(.024,.025,.028)*(.8+.5*n1),road); al=mix(al,vec3(.02,.035,.012),smoothstep(.3,.6,gm.g)*(1.-road)*.9);
    // lane paint
    float fade=1.-smoothstep(150.,520.,dc); float ln=0.; vec2 al2=vec2(rx*(1.-rz),rz*(1.-rx)); ln+=al2.x*(smoothstep(.22,.10,abs(abs(f.x)-.25)-.0)+step(.5,fract(wP.z/9.))*smoothstep(.2,.1,abs(abs(f.x)-hw.x*.5))); ln+=al2.y*(smoothstep(.22,.10,abs(abs(f.y)-.25))+step(.5,fract(wP.x/9.))*smoothstep(.2,.1,abs(abs(f.y)-hw.y*.5))); float zx=step(abs(abs(f.y)-hw.y-2.2),1.4)*rx*step(.5,fract(f.x/1.1))+step(abs(abs(f.x)-hw.x-2.2),1.4)*rz*step(.5,fract(f.y/1.1)); al+=vec3(.5,.48,.42)*clamp(ln+zx*(1.-cross_),0.,1.)*fade*road*(.5+.5*n1);
    // street lamp pools
    vec2 lp=vec2(abs(f.x)-hw.x,mod(wP.z,28.)-14.),lq=vec2(abs(f.y)-hw.y,mod(wP.x,28.)-14.); float mx=hw.x>10.?1.:.55,mz=hw.y>10.?1.:.55; float po=mx*exp(-dot(lp,lp)/90.)*smoothstep(26.,10.,abs(f.x))+mz*exp(-dot(lq,lq)/90.)*smoothstep(26.,10.,abs(f.y)); vec3 lc=mix(vec3(1.,.55,.22),vec3(.85,.88,1.),step(.62,h12(id+floor(tu)*7.)));
    float dm=gm.b; gE=al*lc*po*7.5*smoothstep(.2,.6,max(gm.r,.35))*land+al*vec3(1.,.62,.36)*(.25+2.2*dm)*land; gE+=road*land*vec3(1.,.5,.2)*.010*(1.+dm*3.)*smoothstep(600.,2500.,dc);
    float wetm=smoothstep(.45,.7,n1*.5+mac.g*.6); gR=mix(.75,.22,road*wetm*.8); gSh=.6; gAO=1.; diffuseColor.rgb=al*land;`
};
