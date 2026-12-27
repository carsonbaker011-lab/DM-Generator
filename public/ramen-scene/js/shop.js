// The ramen shop. A small shape grammar starts from ONE box and keeps splitting it:
// Shop -> Platform + Body; Facade -> post, counter bay, post, doors, post; Lattice -> bars...
// until only timber, paper and plaster pieces are left.
import * as THREE from 'three';
import { rng, lerp, Batch, bevelBox, canvasTex, LIGHT_GLSL, lampUniforms, uni } from './util.js';

export const FONT = '"Zen Maru Gothic","Hiragino Maru Gothic ProN","Noto Sans CJK JP","Noto Sans JP","Yu Gothic","IPAGothic",sans-serif';

// ------------------------------------------------------------------ grammar
class Grammar {
  constructor(rules, emit) { this.rules = rules; this.emit = emit; this.count = 0; }
  run(name, s) { if (!name) return; const r = this.rules[name]; if (r) r(s, this); else { this.count++; this.emit(name, s); } }
  // parts: [[size | '~weight', rule], ...]; fixed sizes first, the rest shared by weight
  split(s, axis, parts) {
    const L = { x: 'w', y: 'h', z: 'd' }[axis];
    let fixed = 0, flex = 0;
    for (const [z] of parts) typeof z === 'string' ? flex += +z.slice(1) : fixed += z;
    let at = s[axis];
    for (const [z, rule] of parts) {
      const len = typeof z === 'string' ? (s[L] - fixed) * +z.slice(1) / flex : z;
      this.run(rule, { ...s, [axis]: at, [L]: len }); at += len;
    }
  }
  // tile a rule along an axis at roughly this size, with thin separators between
  repeat(s, axis, size, rule, gap = 0, gapRule = null) {
    const L = { x: 'w', y: 'h', z: 'd' }[axis], n = Math.max(1, Math.round((s[L] + gap) / (size + gap)));
    const parts = [];
    for (let i = 0; i < n; i++) { if (i && gap) parts.push([gap, gapRule]); parts.push(['~1', rule]); }
    this.split(s, axis, parts);
  }
}
const inset = (s, dz, d) => ({ ...s, z: s.z + dz, d });
const grow = (s, g) => ({ x: s.x - g, y: s.y - g, z: s.z - g, w: s.w + 2 * g, h: s.h + 2 * g, d: s.d + 2 * g });

const RULES = {
  Shop: (s, g) => g.split(s, 'y', [[0.28, 'Platform'], ['~1', 'Body']]),
  Platform: (s, g) => { g.run('stone', { ...s, x: s.x - 0.35, w: s.w + 0.7, h: 0.17 }); g.run('stone', { x: s.x - 0.12, w: s.w + 0.24, y: s.y + 0.12, h: 0.16, z: s.z, d: s.d - 0.32 }); },
  Body: (s, g) => {
    const f = { ...s, z: 1.68, d: 0.18 };
    g.run('Facade', f);
    g.run('SideWall', { ...s, x: -3, w: 0.14, z: -1.8, d: 3.48 });
    g.run('SideWall', { ...s, x: 2.86, w: 0.14, z: -1.8, d: 3.48 });
    g.run('plaster', { ...s, x: -2.86, w: 5.72, z: -1.8, d: 0.12 });
    g.run('Interior', { ...s, x: -2.86, w: 5.72, z: -1.68, d: 3.3 });
  },
  Facade: (s, g) => {
    g.split(s, 'y', [['~1', 'FacadeMain'], [0.16, 'BigBeam']]);
  },
  BigBeam: (s, g) => g.run('dark', { ...s, x: s.x - 0.42, w: s.w + 1.75, z: s.z - 0.02, d: 0.24 }),
  FacadeMain: (s, g) => g.split(s, 'x', [[0.2, 'Post'], ['~4.05', 'CounterBay'], [0.18, 'Post'], ['~1.45', 'DoorBay'], [0.2, 'Post']]),
  Post: (s, g) => { g.run('red', { ...s, z: s.z - 0.02, d: s.d + 0.05 }); g.run('stone', { x: s.x - 0.05, w: s.w + 0.1, y: s.y - 0.02, h: 0.1, z: s.z - 0.05, d: s.d + 0.13 }); },
  CounterBay: (s, g) => g.split(s, 'y', [[0.82, 'Dado'], [0.07, 'CounterTop'], ['~1', null], [0.1, 'Lintel'], [0.52, 'Ranma']]),
  Dado: (s, g) => { g.split(s, 'y', [[0.1, 'Rail'], ['~1', 'Planks'], [0.08, 'Rail']]); },
  Planks: (s, g) => { g.run('dark', inset(s, 0.02, 0.05)); g.repeat(inset(s, 0.07, 0.045), 'x', 0.15, 'red', 0.012, null); },
  Rail: (s, g) => g.run('red', inset(s, 0.03, 0.13)),
  CounterTop: (s, g) => { g.run('pale', { ...s, x: s.x - 0.02, w: s.w + 0.04, z: s.z - 0.28, d: 0.82 }); g.repeat({ ...s, x: s.x + 0.25, w: s.w - 0.5, y: s.y - 0.14, h: 0.14, z: s.z + 0.16, d: 0.26 }, 'x', 0.05, 'Bracket', 0.95, null); },
  Bracket: (s, g) => g.run('dark', s),
  Lintel: (s, g) => g.run('red', { ...s, z: s.z, d: 0.2 }),
  Ranma: (s, g) => { g.repeat(s, 'x', 1.28, 'RanmaPanel', 0.07, 'RanmaPost'); },
  RanmaPost: (s, g) => g.run('red', inset(s, 0.02, 0.15)),
  RanmaPanel: (s, g) => { g.run('paper', inset(s, 0.05, 0.015)); g.run('LatticeV', inset(s, 0.07, 0.035)); g.split(inset(s, 0.075, 0.02), 'y', [['~1', null], [0.018, 'dark'], ['~1.7', null]]); },
  LatticeV: (s, g) => g.repeat(s, 'x', 0.082, null, 0.028, 'dark'),
  DoorBay: (s, g) => g.split(s, 'y', [['~1', 'Doors'], [0.1, 'Lintel'], [0.52, 'Ranma']]),
  Doors: (s, g) => g.split(s, 'x', [['~1', 'ShojiBack'], ['~1', 'ShojiFront']]),
  ShojiBack: (s, g) => g.run('Shoji', { ...s, z: s.z + 0.02, d: 0.05, w: s.w + 0.03 }),
  ShojiFront: (s, g) => g.run('Shoji', { ...s, z: s.z + 0.08, d: 0.05, x: s.x - 0.03, w: s.w + 0.03 }),
  Shoji: (s, g) => g.split(s, 'x', [[0.055, 'dark'], ['~1', 'ShojiMid'], [0.055, 'dark']]),
  ShojiMid: (s, g) => g.split(s, 'y', [[0.07, 'dark'], [0.36, 'Kick'], [0.05, 'dark'], ['~1', 'ShojiPaper'], [0.06, 'dark']]),
  Kick: (s, g) => g.repeat(inset(s, 0.012, 0.025), 'x', 0.14, 'red', 0.006, null),
  ShojiPaper: (s, g) => { g.run('paper', inset(s, 0.014, 0.01)); g.repeat(inset(s, 0.026, 0.02), 'x', 0.14, null, 0.016, 'dark'); g.repeat(inset(s, 0.022, 0.018), 'y', 0.19, null, 0.016, 'dark'); },
  SideWall: (s, g) => g.split(s, 'z', [[0.16, 'dark'], ['~1', 'SidePanel'], [0.14, 'dark'], ['~1', 'SidePanel'], [0.16, 'dark']]),
  SidePanel: (s, g) => g.split(s, 'y', [['~1', 'SidePlanks'], [0.1, 'dark'], [0.95, 'plaster']]),
  SidePlanks: (s, g) => g.repeat(s, 'y', 0.17, 'red', 0.01, null),
  Interior: (s, g) => {
    g.run('dark', { ...s, h: 0.04 });
    g.run('pale', { ...s, y: 3.1, h: 0.04 });
    g.run('BackShelves', { ...s, x: -2.7, w: 3.0, z: -1.64, d: 0.34, y: 1.22, h: 1.2 });
    g.run('pale', { ...s, x: -2.6, w: 3.7, z: -0.55, d: 0.6, y: 1.0, h: 0.06 });
    g.run('red', { ...s, x: -2.55, w: 3.6, z: -0.5, d: 0.5, y: 0.3, h: 0.7 });
    g.run('plaster', { ...s, x: 1.25, w: 0.06, z: -1.6, d: 3.1, h: 2.4 });
  },
  BackShelves: (s, g) => { g.repeat(s, 'y', 0.03, 'pale', 0.42, null); g.repeat({ ...s, z: s.z, d: 0.3 }, 'x', 0.04, 'pale', 1.4, null); },
};

// ------------------------------------------------------------------ materials
// Paper lit from inside. Brightness is the light arriving from the bulb behind the sheet
// (distance and angle), scattered through the fibres, so it glows instead of being flat.
export function paperMaterial(map, color, power, bulb, local = false, face = 0) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...lampUniforms(), map: { value: map }, uCol: { value: new THREE.Vector3(...color) }, uPow: { value: power }, uBulb: { value: new THREE.Vector3(...bulb) } },
    vertexShader: LIGHT_GLSL + /* glsl */`varying vec2 vUv; varying vec3 vP, vN, vW, vWN; varying float vD;
      void main(){ vUv=uv; vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; vP=${local ? 'position' : 'w.xyz'}; vN=normal; vWN=normalize(mat3(modelMatrix)*normal);
      vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: LIGHT_GLSL + /* glsl */`uniform sampler2D map; uniform vec3 uCol, uBulb; uniform float uPow; varying vec2 vUv; varying vec3 vP, vN, vW, vWN; varying float vD;
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec3 toB = uBulb-vP; float d2 = dot(toB,toB);
        float c = abs(dot(normalize(vN), normalize(toB)));
        float through = ${local ? '.055*c/(d2+.012)' : '(.22 + 1.9*c/(d2*.9+.8))'};
        vec3 V = normalize(cameraPosition-vW);
        // a longer path through the sheet at the silhouette soaks up more light and turns it redder
        float edge = ${local ? 'pow(abs(dot(normalize(vWN),V)),.55)' : '1.'};
        float fib = .88+.24*n2(vW.xy*vec2(60.,14.))*n2(vW.xy*9.);
        vec3 t = texture2D(map,vUv).rgb;
        vec3 col = t*pow(uCol, vec3(1.+.5*(1.-edge)))*uPow*through*mix(.35,1.,edge)*fib;
        col += t*uCol*(lampLight(vW,normalize(vWN),.2,.3)*.12+skyLight(vWN)*.25);
        gl_FragColor = vec4(applyFog(col,vD),1.);
      }`,
  });
}

const flat = canvasTex(4, 4, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); });
const text = (g, s, x, y, px, col, w = 900) => { g.font = `${w} ${px}px ${FONT}`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };

// roof height: gentle concave sag, corners lifted a touch
const EAVE = 2.95, RIDGE = 4.55, REACH = 2.85, RX0 = -3.62, RX1 = 4.3;
export const roofY = (x, z) => {
  const t = Math.min(1, Math.abs(z) / REACH), xn = (x - (RX0 + RX1) / 2) / ((RX1 - RX0) / 2);
  return lerp(RIDGE, EAVE, t) - 0.17 * Math.sin(Math.PI * t) + 0.14 * Math.pow(Math.abs(xn), 5) * t;
};
export const ROOF = { x0: RX0, x1: RX1, z: REACH, eave: EAVE, ridge: RIDGE };

export function buildShop(scene, tex) {
  const G = new THREE.Group(); scene.add(G);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const N2 = (v) => new THREE.Vector2(v, v);
  const mats = {
    red: std({ ...tex.wood, color: 0x8a3020, normalScale: N2(0.7), roughness: 0.8 }),
    dark: std({ ...tex.wood, color: 0x43201a, normalScale: N2(0.7), roughness: 0.75 }),
    pale: std({ ...tex.wood, color: 0xc08850, normalScale: N2(0.5), roughness: 0.7 }),
    stone: std({ ...tex.stone, color: 0x8a879a, normalScale: N2(1), roughness: 0.55 }),
    plaster: std({ color: 0xd8b98a, roughness: 0.95 }),
    paper: paperMaterial(flat, [1.0, 0.45, 0.10], 2.1, [0.9, 1.7, 0.2]),
    tile: std({ ...tex.glaze, color: 0x2c3a6e, roughness: 0.62, metalness: 0.15, normalScale: N2(0.6), envMapIntensity: 1.5 }),
    iron: std({ color: 0x17151a, roughness: 0.45, metalness: 0.7 }),
    lacquer: std({ color: 0xa81812, roughness: 0.22 }),
  };

  // ---- run the grammar
  const B = {}; let seed = 1;
  const M = new THREE.Matrix4();
  const g = new Grammar(RULES, (mat, s) => {
    M.makeTranslation(s.x + s.w / 2, s.y + s.h / 2, s.z + s.d / 2);
    (B[mat] ||= new Batch()).add(bevelBox(s.w, s.h, s.d, mat === 'stone' ? 0.03 : 0.008, seed++), M);
  });
  g.run('Shop', { x: -3, y: 0, z: -1.95, w: 6, h: 3.1, d: 4.6 });

  // extra timber: rafters, eave board, gable ends, awning post
  const bx = (mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => (B[mat] ||= new Batch()).add(bevelBox(w, h, d, 0.01, seed++), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  const slope = Math.atan2(RIDGE - EAVE, REACH);
  for (const sgn of [1, -1]) {
    for (let x = RX0 + 0.12; x <= RX1; x += 0.36) for (let k = 0; k < 3; k++) {
      const z0 = REACH * (k / 3) * sgn, z1 = REACH * ((k + 1) / 3) * sgn, y0 = roofY(x, z0) - 0.13, y1 = roofY(x, z1) - 0.13;
      bx('dark', 0.07, 0.1, Math.hypot(z1 - z0, y1 - y0) + 0.03, x, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(y0 - y1, REACH / 3) * sgn);
    }
    for (let i = 0; i < 24; i++) { const x = lerp(RX0, RX1, (i + 0.5) / 24); bx('red', (RX1 - RX0) / 24 + 0.01, 0.09, 0.05, x, roofY(x, REACH) - 0.12, (REACH - 0.02) * sgn); }
  }
  for (const x of [RX0 + 0.02, RX1 - 0.02]) for (const sgn of [1, -1]) for (let k = 0; k < 4; k++) {
    const z0 = REACH * k / 4, z1 = REACH * (k + 1) / 4, y0 = roofY(x, z0) - 0.1, y1 = roofY(x, z1) - 0.1;
    bx('dark', 0.06, 0.2, Math.hypot(z1 - z0, y1 - y0) + 0.05, x, (y0 + y1) / 2, sgn * (z0 + z1) / 2, sgn * Math.atan2(y0 - y1, z1 - z0));
  }
  for (const x of [-2.93, 2.93]) for (let i = 0; i < 9; i++) { const y = 3.1 + i * 0.15, w = REACH * 2 * (1 - (y - 2.85) / 1.75); if (w > 0.3) bx('dark', 0.1, 0.145, w * 0.86, x, y + 0.07, 0); }
  bx('dark', 0.13, 2.75, 0.13, 4.02, 1.55, 1.75); bx('dark', 1.4, 0.13, 0.13, 3.45, 2.98, 1.75); bx('dark', 0.13, 2.75, 0.13, 4.02, 1.55, -1.6);
  // roof deck under the tiles
  { const p = [], id = [], n = 14; for (const s of [1, -1]) for (let i = 0; i <= n; i++) for (const x of [RX0, RX1]) p.push(x, roofY(0, i / n * REACH) - 0.05 + (i === n ? 0 : 0), s * i / n * REACH);
    for (let s = 0; s < 2; s++) for (let i = 0; i < n; i++) { const a = s * (n + 1) * 2 + i * 2; id.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); dg.setIndex(id); dg.computeVertexNormals();
    const m = new THREE.Mesh(dg, std({ color: 0x2a1512, roughness: 0.9, side: THREE.DoubleSide })); m.castShadow = true; G.add(m); }

  for (const k in B) { const m = B[k].mesh(mats[k], k !== 'paper', k !== 'paper'); m.name = k; G.add(m); }

  // ---- roof tiles: one curved clay tile, instanced a few hundred times
  const tw = 0.248, tl = 0.3, tileG = (() => {
    const p = [], u = [], id = [], n = 14, prof = q => q < 0.42 ? 0.062 * Math.sin(q / 0.42 * Math.PI) : -0.018 * Math.sin((q - 0.42) / 0.58 * Math.PI);
    for (const [z, dy] of [[0, 0], [tl * 0.5, 0.004], [tl, 0.012], [tl + 0.006, 0.004], [tl + 0.004, -0.026]]) for (let i = 0; i <= n; i++) { const q = i / n; p.push((q - 0.5) * tw * 1.05, prof(q) + dy, z); u.push(q * 0.4, z * 1.6); }
    for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) { const a = r * (n + 1) + i; id.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); t.setIndex(id); t.computeVertexNormals(); return t;
  })();
  const cols = Math.round((RX1 - RX0) / tw), rows = 12, r = rng(8), list = [];
  const Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color();
  for (const sgn of [1, -1]) for (let i = 0; i < rows; i++) for (let c = 0; c < cols; c++) {
    const x = lerp(RX0, RX1, (c + 0.5) / cols), z0 = i / rows * REACH, z1 = (i + 1) / rows * REACH, y0 = roofY(x, z0), y1 = roofY(x, z1);
    const lift = Math.atan2(roofY(x + 0.1, z1) - roofY(x - 0.1, z1), 0.2);
    E.set(Math.atan2(y0 - y1, z1 - z0) - 0.035, sgn < 0 ? Math.PI : 0, sgn * lift + (r() - 0.5) * 0.02, 'YXZ');
    list.push([new THREE.Matrix4().compose(new THREE.Vector3(x, y0 + 0.012 + r() * 0.004, sgn * (z0 - 0.01)), Q.setFromEuler(E), S), 0.72 + r() * 0.5]);
  }
  const tiles = new THREE.InstancedMesh(tileG, mats.tile, list.length); mats.tile.side = THREE.DoubleSide;
  list.forEach(([m, v], i) => { tiles.setMatrixAt(i, m); tiles.setColorAt(i, C.setRGB(v, v, v * 1.04)); });
  tiles.castShadow = tiles.receiveShadow = true; tiles.frustumCulled = false; G.add(tiles);
  // ridge stack, end ornaments, round eave caps
  const T = new Batch(), at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), S);
  for (let i = 0; i < 4; i++) T.add(bevelBox(RX1 - RX0 + 0.06, 0.05, 0.34 - i * 0.045, 0.012, i), at((RX0 + RX1) / 2, RIDGE + 0.06 + i * 0.058, 0));
  for (let i = 0; i < 26; i++) T.add(new THREE.CylinderGeometry(0.085, 0.09, (RX1 - RX0) / 26 + 0.02, 12, 1), at(lerp(RX0, RX1, (i + 0.5) / 26), RIDGE + 0.31, 0, 0, 0, Math.PI / 2));
  for (const x of [RX0 - 0.03, RX1 + 0.03]) { T.add(bevelBox(0.09, 0.5, 0.42, 0.03, 3), at(x, RIDGE + 0.2, 0)); T.add(new THREE.CylinderGeometry(0.15, 0.15, 0.13, 20), at(x, RIDGE + 0.24, 0, 0, 0, Math.PI / 2)); T.add(bevelBox(0.07, 0.16, 0.12, 0.02, 4), at(x, RIDGE + 0.5, 0)); }
  for (let c = 0; c < cols; c++) { const x = lerp(RX0, RX1, (c + 0.5) / cols) - 0.29 * tw; T.add(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 14), at(x, roofY(x, REACH) + 0.012, REACH + 0.015, Math.PI / 2 + 0.1)); }
  G.add(T.mesh(mats.tile));

  // ---- signboard with three gooseneck lamps
  const sign = new THREE.Group(); sign.position.set(-0.35, 4.32, 1.62); sign.rotation.x = 0.05; G.add(sign);
  const SW = 2.95, SH = 0.78;
  const face = canvasTex(1536, 406, (g, w, h) => {
    g.fillStyle = '#d9c39a'; g.fillRect(0, 0, w, h);
    const q = rng(4); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(110,70,30,${q() * 0.05})`; g.fillRect(0, q() * h, w, 1 + q() * 2); }
    text(g, 'らーめん', w * 0.4, h * 0.53, 210, '#4a1f10'); text(g, '桜', w * 0.79, h * 0.53, 220, '#4a1f10');
  });
  // the lamp pools are painted as emissive so they stay crisp without three more real lights
  const pools = canvasTex(768, 203, (g, w, h) => {
    g.fillStyle = '#2b2118'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
    for (const x of [0.17, 0.5, 0.83]) { g.save(); g.translate(w * x, -h * 0.12); g.scale(1, 0.95); const k = g.createRadialGradient(0, 0, 4, 0, 0, h * 1.15); k.addColorStop(0, 'rgb(255,222,160)'); k.addColorStop(0.35, 'rgb(186,146,90)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(-w, 0, w * 2, h * 2); g.restore(); }
  });
  const lit = canvasTex(1536, 406, (g, w, h) => { g.drawImage(face.image, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(pools.image, 0, 0, w, h); });
  const fm = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), std({ map: face, roughness: 0.5, emissive: 0xffffff, emissiveMap: lit, emissiveIntensity: 1.5 })); fm.position.z = 0.062; sign.add(fm);
  const sb = new Batch(), ib = new Batch();
  sb.add(bevelBox(SW, SH, 0.1, 0.01, 5), at(0, 0, 0));
  for (const s2 of [1, -1]) { sb.add(bevelBox(SW + 0.16, 0.08, 0.17, 0.015, 6), at(0, s2 * (SH / 2 + 0.03), 0.01)); sb.add(bevelBox(0.08, SH + 0.1, 0.17, 0.015, 7), at(s2 * (SW / 2 + 0.04), 0, 0.01)); sb.add(bevelBox(0.08, 0.9, 0.08, 0.01, 8), at(s2 * 1.1, -0.15, -0.12, -0.2)); }
  sign.add(sb.mesh(mats.dark));
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6.2, 3.2) });
  for (const x of [-0.98, 0, 0.98]) {
    const c = new THREE.CatmullRomCurve3([[x, 0.42, -0.02], [x, 0.62, 0.0], [x, 0.72, 0.14], [x, 0.66, 0.29]].map(v => new THREE.Vector3(...v)));
    ib.add(new THREE.TubeGeometry(c, 14, 0.012, 6)); ib.add(new THREE.CylinderGeometry(0.025, 0.085, 0.12, 16, 1, true), at(x, 0.6, 0.32, -0.35));
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), glowMat); b.position.set(x, 0.565, 0.31); sign.add(b);
  }
  mats.iron.side = THREE.DoubleSide; sign.add(ib.mesh(mats.iron));

  // ---- red paper lanterns
  const lanternTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#ff5a40'; g.fillRect(0, 0, w, h);
    for (let i = 0; i <= 15; i++) { const y = i / 15 * h; const k = g.createLinearGradient(0, y - 9, 0, y + 9); k.addColorStop(0, 'rgba(90,0,0,0)'); k.addColorStop(0.5, 'rgba(90,0,0,.55)'); k.addColorStop(1, 'rgba(90,0,0,0)'); g.fillStyle = k; g.fillRect(0, y - 9, w, 18); }
    for (const x of [0.25, 0.75]) { g.save(); g.translate(w * x, 0); g.scale(0.62, 1); text(g, '拉', 0, h * 0.33, 150, '#2a0503'); text(g, '麺', 0, h * 0.67, 150, '#2a0503'); g.restore(); }
  });
  const lanternM = paperMaterial(lanternTex, [1.0, 0.36, 0.22], 2.6, [0, -0.04, 0], true);
  const prof = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = (t - 0.5) * 2; prof.push(new THREE.Vector2(0.235 * Math.pow(1 - Math.pow(Math.abs(a), 3.2) * 0.62, 0.8) + 0.0035 * Math.cos(t * 30 * Math.PI), a * 0.29)); }
  const lg = new THREE.LatheGeometry(prof, 36); lg.rotateY(-Math.PI / 2);
  const capB = new Batch(); for (const s2 of [1, -1]) { capB.add(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 24), at(0, s2 * 0.305, 0)); } capB.add(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 5), at(0, 0.47, 0)); capB.add(new THREE.TorusGeometry(0.03, 0.006, 6, 12), at(0, 0.35, 0)); capB.add(new THREE.CylinderGeometry(0.02, 0.028, 0.12, 8), at(0, -0.39, 0));
  const capG = capB.build(), lanterns = [];
  [[-2.95, 2.33, 2.62], [-1.5, 2.33, 2.62], [-0.05, 2.33, 2.62], [1.42, 2.33, 2.62], [3.55, 2.33, 2.5]].forEach((p, i) => {
    const L = new THREE.Group(); L.position.set(p[0], p[1] + 0.6, p[2]);
    const a = new THREE.Mesh(lg, lanternM), c = new THREE.Mesh(capG, mats.iron); a.position.y = c.position.y = -0.6; c.castShadow = true; L.add(a, c); L.rotation.y = (i % 2 - 0.5) * 0.35; G.add(L); lanterns.push(L);
  });

  // ---- noren curtain, five panels
  const norenTex = canvasTex(1280, 256, (g, w, h) => {
    g.fillStyle = '#26305f'; g.fillRect(0, 0, w, h); const q = rng(3);
    for (let i = 0; i < 2600; i++) { g.fillStyle = q() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'; q() > 0.5 ? g.fillRect(q() * w, 0, 1, h) : g.fillRect(0, q() * h, w, 1); }
    [...'らーめん屋'].forEach((c, i) => text(g, c, (i + 0.5) * w / 5, h * 0.55, 150, '#efe6d2', 700));
  });
  const nor = new Batch();
  for (let i = 0; i < 5; i++) { const pg = new THREE.PlaneGeometry(0.755, 0.52, 10, 8); const u = pg.attributes.uv; for (let k = 0; k < u.count; k++) u.setX(k, (i + u.getX(k)) / 5); nor.add(pg, at(-2.42 + i * 0.775, 2.0, 1.6)); }
  const norenM = std({ map: norenTex, side: THREE.DoubleSide, roughness: 0.95, emissive: 0xffa050, emissiveMap: norenTex, emissiveIntensity: 0.35 });
  cloth(norenM, 'float w=(2.26-position.y); p.z += w*(.05*sin(uTime*1.3+position.x*2.1)+.03*sin(uTime*2.3+position.x*7.)) + .012*sin(position.x*34.);');
  G.add(nor.mesh(norenM));
  { const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 4, 8), mats.iron); rod.rotation.z = Math.PI / 2; rod.position.set(-0.8, 2.26, 1.6); G.add(rod); }

  // ---- tall red banner
  const banT = canvasTex(256, 1024, (g, w, h) => { g.fillStyle = '#c01a16'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < w; i += 3) g.fillRect(i, 0, 1, h); g.fillStyle = '#7d0d0b'; g.fillRect(0, 0, w, 14); [...'営業中'].forEach((c, i) => text(g, c, w / 2, h * (0.3 + i * 0.19), 168, '#f2dfd2')); });
  const bm = std({ map: banT, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xff5040, emissiveMap: banT, emissiveIntensity: 0.16 });
  cloth(bm, 'float w=position.x+.31; p.z += w*(.14*sin(uTime*1.6+position.y*1.7)+.05*sin(uTime*3.1+position.y*4.+position.x*5.)); p.x -= w*.04*(1.+sin(uTime*1.1+position.y));');
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.35, 12, 40), bm); ban.position.set(4.82, 1.72, 2.35); ban.rotation.y = -0.2; ban.castShadow = true; G.add(ban);
  const pole = new Batch(); pole.add(new THREE.CylinderGeometry(0.018, 0.022, 3.1, 8), at(4.5, 1.6, 2.28)); pole.add(new THREE.CylinderGeometry(0.011, 0.011, 0.72, 6), at(4.82, 2.93, 2.35, 0, -0.2, Math.PI / 2)); G.add(pole.mesh(mats.iron));

  // ---- counter life: stools, bowls, bottles, pot
  const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg);
  const sI = new Batch(), sR = new Batch(), bowlR = new Batch(), bowlB = new Batch(), broth = new Batch(), glassG = new Batch(), glassA = new Batch(), cream = new Batch();
  const leg = lathe([[0, 0], [0.19, 0], [0.19, 0.015], [0.05, 0.045], [0.028, 0.07], [0.028, 0.66], [0.05, 0.7], [0, 0.7]]);
  const seat = lathe([[0, 0], [0.185, 0], [0.2, 0.02], [0.2, 0.06], [0.18, 0.085], [0, 0.092]], 32), ringG = new THREE.TorusGeometry(0.13, 0.01, 8, 24);
  for (const x of [-2.15, -1.12, -0.1, 0.86]) { const z = 2.28; sI.add(leg, at(x, 0.17, z)); sR.add(seat, at(x, 0.86, z)); sI.add(ringG, at(x, 0.42, z, Math.PI / 2)); }
  const bowl = lathe([[0.05, 0], [0.055, 0.02], [0.1, 0.05], [0.135, 0.11], [0.14, 0.13], [0.128, 0.128], [0.09, 0.06], [0, 0.045]], 28);
  const soup = new THREE.CircleGeometry(0.122, 20).rotateX(-Math.PI / 2);
  for (const [x, z] of [[-2.1, 1.86], [-1.08, 1.9], [0.02, 1.86], [0.88, 1.88]]) { bowlR.add(bowl, at(x, 1.17, z)); broth.add(soup, at(x, 1.272, z)); }
  const bottle = lathe([[0, 0], [0.036, 0], [0.038, 0.02], [0.038, 0.15], [0.014, 0.21], [0.014, 0.27], [0.019, 0.275], [0.019, 0.29], [0, 0.29]], 14);
  const q = rng(21);
  for (let s2 = 0; s2 < 3; s2++) for (let x = -2.6; x < 0.2; x += 0.13 + q() * 0.07) {
    const y = 1.25 + s2 * 0.435, z = -1.45 + (q() - 0.5) * 0.08, k = q();
    if (k < 0.3) { bowlR.add(bowl, at(x, y, z)); x += 0.16; } else if (k < 0.45) { bowlB.add(bowl, at(x, y, z)); bowlB.add(bowl, at(x, y + 0.05, z)); x += 0.16; } else (k < 0.7 ? glassG : k < 0.85 ? glassA : cream).add(bottle, at(x, y, z));
  }
  for (const x of [-1.6, -0.55, 0.45]) { glassA.add(bottle, at(x, 1.17, 1.72)); cream.add(bottle, at(x + 0.1, 1.17, 1.73)); bowlB.add(lathe([[0, 0], [0.045, 0], [0.05, 0.12], [0.042, 0.12], [0.036, 0.02], [0, 0.02]], 14), at(x - 0.13, 1.17, 1.72)); for (let i = 0; i < 6; i++) bowlB.add(new THREE.CylinderGeometry(0.004, 0.003, 0.2, 4), at(x - 0.13 + (q() - 0.5) * 0.04, 1.29, 1.72 + (q() - 0.5) * 0.04, (q() - 0.5) * 0.3, 0, (q() - 0.5) * 0.3)); }
  for (const x of [-0.2, 0.55]) sI.add(lathe([[0, 0], [0.22, 0], [0.23, 0.03], [0.23, 0.36], [0.245, 0.37], [0.22, 0.37], [0.21, 0.05], [0, 0.05]], 28), at(x, 1.06, -0.3));
  const add = (b, m) => G.add(b.mesh(m));
  mats.steel = std({ color: 0x3a3638, roughness: 0.3, metalness: 0.85 });
  add(sI, mats.steel); add(sR, mats.lacquer); add(bowlR, std({ color: 0xb01c14, roughness: 0.25, side: THREE.DoubleSide })); add(bowlB, std({ color: 0x1d1a22, roughness: 0.3, side: THREE.DoubleSide }));
  add(broth, std({ color: 0xd98a35, roughness: 0.15, emissive: 0x7a3a08, emissiveIntensity: 0.5 })); add(glassG, std({ color: 0x1e6a3a, roughness: 0.12, emissive: 0x0b3a1c, emissiveIntensity: 0.7 })); add(glassA, std({ color: 0x7a3512, roughness: 0.12, emissive: 0x3a1404, emissiveIntensity: 0.7 })); add(cream, std({ color: 0xe8dcc4, roughness: 0.35 }));
  // hand-written menu strips on the back wall
  const menuT = canvasTex(512, 256, (g, w, h) => { g.clearRect(0, 0, w, h); ['醤油', '味噌', '塩', '餃子', '替玉'].forEach((s, i) => { g.fillStyle = '#efe0bd'; g.fillRect(i * 102 + 8, 6, 84, 244); [...s].forEach((c, k) => text(g, c, i * 102 + 50, 60 + k * 74 + (s.length === 1 ? 40 : 0), 60, i === 2 ? '#a01810' : '#251208', 700)); }); });
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), std({ map: menuT, transparent: false, alphaTest: 0.5, roughness: 0.9 })); menu.position.set(0.72, 1.95, -1.64); G.add(menu);

  // ---- barrels, chalkboard, oil-paper umbrella
  const barrel = new THREE.Group(); barrel.position.set(-4.15, 0.08, 1.55); G.add(barrel);
  const stave = new Batch(), hoop = new Batch();
  for (let k = 0; k < 2; k++) { const y = k * 0.63; for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, w = 2 * 0.36 * Math.tan(Math.PI / 18); stave.add(bevelBox(w * 0.98, 0.6, 0.04, 0.008, i + k * 20), at(Math.sin(a) * 0.36, y + 0.3, Math.cos(a) * 0.36, 0, a)); } stave.add(new THREE.CylinderGeometry(0.35, 0.35, 0.03, 24), at(0, y + 0.55, 0)); for (const h of [0.09, 0.17, 0.46, 0.53]) hoop.add(new THREE.TorusGeometry(0.386, 0.013, 6, 36), at(0, y + h, 0, Math.PI / 2)); }
  const bw = stave.mesh(std({ ...tex.wood, color: 0x9a6536, roughness: 0.75 })); barrel.add(bw, hoop.mesh(std({ color: 0x4a3018, roughness: 0.7 })));
  const monT = canvasTex(256, 256, (g, w) => { g.clearRect(0, 0, w, w); g.translate(w / 2, w / 2); g.fillStyle = '#b3201a'; for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * Math.PI * 0.4); g.beginPath(); g.moveTo(0, -8); g.bezierCurveTo(62, -40, 52, -108, 12, -112); g.lineTo(0, -96); g.lineTo(-12, -112); g.bezierCurveTo(-52, -108, -62, -40, 0, -8); g.fill(); g.restore(); } });
  for (const y of [0.31, 0.94]) { const d = new THREE.CylinderGeometry(0.388, 0.388, 0.27, 12, 1, true, -0.36, 0.72); const m = new THREE.Mesh(d, std({ map: monT, alphaTest: 0.5, roughness: 0.8 })); m.position.y = y; m.rotation.y = 0.15; barrel.add(m); }

  const bdT = canvasTex(256, 384, (g, w, h) => { g.fillStyle = '#1a2033'; g.fillRect(0, 0, w, h); const q2 = rng(6); for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,255,255,.02)'; g.fillRect(q2() * w, q2() * h, 60, 12); } text(g, '本日', w / 2, 125, 98, '#e9e4d6'); text(g, '特製', w / 2, 245, 98, '#e9e4d6'); });
  const board = new THREE.Group(); board.position.set(-3.28, 0.06, 2.75); board.rotation.y = 0.12; G.add(board);
  const bf = new Batch(); for (const s2 of [1, -1]) { bf.add(bevelBox(0.05, 0.94, 0.04, 0.008, 3), at(s2 * 0.27, 0.46, 0.06, -0.16)); bf.add(bevelBox(0.05, 0.94, 0.04, 0.008, 4), at(s2 * 0.27, 0.46, -0.14, 0.16)); bf.add(bevelBox(0.56, 0.05, 0.04, 0.008, 5), at(0, 0.46 + s2 * 0.4, 0.06 - s2 * 0.064, -0.16)); }
  board.add(bf.mesh(mats.dark)); const bp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.78), std({ map: bdT, roughness: 0.6, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: bdT, emissiveIntensity: 0.12 })); bp.position.set(0, 0.46, 0.066); bp.rotation.x = -0.16; board.add(bp);

  const umT = canvasTex(1024, 256, (g, w, h) => { const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#a5120e'); k.addColorStop(1, '#c81e16'); g.fillStyle = k; g.fillRect(0, 0, w, h); g.fillStyle = '#f0ddcf'; g.fillRect(0, h * 0.36, w, h * 0.055); g.fillStyle = '#5e0a08'; g.fillRect(0, h * 0.9, w, h * 0.04); g.fillStyle = 'rgba(60,0,0,.5)'; for (let i = 0; i < 32; i++) g.fillRect(i * 32 - 1, 0, 3, h); });
  const ug = new THREE.CylinderGeometry(0.02, 0.68, 0.24, 32, 6, true); { const p = ug.attributes.position; for (let i = 0; i < p.count; i++) { const R = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, 0.12 - 0.24 * Math.pow(R / 0.68, 1.5)); } } const uf = ug.toNonIndexed(); uf.computeVertexNormals();
  const um = new THREE.Group(); um.position.set(3.95, 0.68, 3.0); um.rotation.set(1.22, 0, -0.42, 'YXZ'); um.rotation.y = -0.28;
  const u1 = new THREE.Mesh(uf, std({ map: umT, side: THREE.DoubleSide, roughness: 0.38, emissive: 0xff3020, emissiveMap: umT, emissiveIntensity: 0.12 })); u1.castShadow = true;
  const u2 = new Batch(); u2.add(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 8), at(0, -0.38, 0)); u2.add(new THREE.SphereGeometry(0.035, 10, 8), at(0, 0.13, 0)); um.add(u1, u2.mesh(mats.dark)); G.add(um);

  // chimney
  const ch = new Batch(); ch.add(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 16), at(1.35, 4.65, -0.85)); ch.add(new THREE.CylinderGeometry(0.02, 0.2, 0.12, 16), at(1.35, 5.2, -0.85)); G.add(ch.mesh(mats.iron));

  const update = (t) => { lanterns.forEach((L, i) => { L.rotation.x = 0.03 * Math.sin(t * 1.2 + i * 1.9) * uni.uWind.value; L.rotation.z = 0.045 * Math.sin(t * 0.95 + i * 2.7) * uni.uWind.value; }); };
  return { group: G, update, pieces: g.count, tiles: list.length };
}

function cloth(mat, code) {
  mat.onBeforeCompile = s => {
    s.uniforms.uTime = uni.uTime;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 p = position; ${code} vec3 transformed = p;`);
  };
  mat.customProgramCacheKey = () => code;
}
