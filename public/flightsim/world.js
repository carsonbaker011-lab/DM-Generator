/* The Skerry islands: terrain, sky, sea, clouds, trees, airports and a city, all generated in code. */
const Noise = (() => {
  let s = 1337; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const P = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = P[P[X] + Y], b = P[P[X + 1] + Y], c = P[P[X] + Y + 1], d = P[P[X + 1] + Y + 1];
    const x1 = gx[a] * fx + gy[a] * fy, x2 = gx[b] * (fx - 1) + gy[b] * fy, y1 = gx[c] * fx + gy[c] * (fy - 1), y2 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    return (x1 + (x2 - x1) * u + ((y1 + (y2 - y1) * u) - (x1 + (x2 - x1) * u)) * v) * 1.5;
  };
  const fbm = (x, y, o) => { let a = .5, r = 0; for (let i = 0; i < o; i++) { r += a * n(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; } return r; };
  const ridge = (x, y, o) => { let a = .5, r = 0, w = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(n(x, y)); v *= v * w; w = clamp(v * 1.6, 0, 1); r += a * v; x = x * 2.07 + 5.3; y = y * 2.07 + 3.1; a *= .5; } return r; };
  const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
  return { n, fbm, ridge, hash };
})();

const ISLES = [[2600, -5600, 9800], [-14500, -6500, 6200], [9800, 9200, 2700], [-5200, 11500, 3000], [15500, -500, 2500], [-9000, 3000, 1500], [500, -19500, 3600], [-19000, 9000, 2600]];
const PEAKS = [[6200, -9200, 3600, 1650], [2000, -11200, 2600, 1100], [-16800, -9400, 2400, 750], [-5200, 11700, 1700, 820], [15600, -300, 1500, 420], [400, -19600, 1900, 700], [-19000, 9000, 1500, 520]];
const CITY = [-14300, -6900, 1900];
const AIRPORTS = [
  { id: 'HRB', name: 'Harbor Field', x: 0, z: 0, elev: 14, hdg: 0, len: 1800, wid: 36, tower: 1 },
  { id: 'BAY', name: 'Bayside International', x: -13200, z: -4300, elev: 11, hdg: 80, len: 2900, wid: 50, tower: 1, big: 1 },
  { id: 'CLD', name: 'Cloudrest Strip', x: 9300, z: -7300, elev: 640, hdg: 200, len: 1000, wid: 24 },
  { id: 'SBK', name: 'Sandbar Key', x: 9700, z: 9500, elev: 7, hdg: 40, len: 1250, wid: 28 },
];
for (const a of AIRPORTS) { a.h = a.hdg * D2R; a.dx = Math.sin(a.h); a.dz = -Math.cos(a.h); a.num = [a.hdg || 360, (a.hdg + 180) % 360 || 360].map(d => String(Math.round(d / 10)).padStart(2, '0')); }

function terrainHeight(x, z) {
  const N = Noise, wx = x + N.fbm(x / 3100, z / 3100, 3) * 1500, wz = z + N.fbm(x / 3100 + 40, z / 3100 - 20, 3) * 1500;
  let m = -1;
  for (const i of ISLES) { const d = 1 - Math.hypot(wx - i[0], wz - i[1]) / i[2]; if (d > m) m = d; }
  let h;
  if (m < -.12) h = -45;
  else {
    m += N.fbm(x / 900, z / 900, 3) * .05;
    h = m < 0 ? Math.max(-45, m * 420) : m * 45 + sstep(0, .06, m) * 5;
    const inl = sstep(.05, .32, m);
    if (inl > 0) {
      h += inl * (N.fbm(x / 1500, z / 1500, 4) + .32) * 150;
      let mt = 0; for (const p of PEAKS) { const d = ((x - p[0]) ** 2 + (z - p[1]) ** 2) / (p[2] * p[2]); if (d < 7) mt += Math.exp(-d) * p[3]; }
      if (mt > 4) h += inl * mt * N.ridge(x / 3000, z / 3000, 7) * 1.18;
    }
    if (h > 0) h += Math.min(h, 30) / 30 * N.fbm(x / 130, z / 130, 2) * 5;
  }
  { // volcano crater
    const d = Math.hypot(x + 5200, z - 11700); if (d < 700) h = Math.min(h, 330 + d * .55);
  }
  { const d = Math.hypot(x - CITY[0], z - CITY[1]); if (d < 3400 && h > 0) h = lerp(16, h, sstep(CITY[2], 3400, d)); }
  for (const a of AIRPORTS) {
    const rx = x - a.x, rz = z - a.z; if (rx * rx + rz * rz > 1.2e8) continue;
    const al = Math.abs(rx * a.dx + rz * a.dz) - a.len / 2 - 120, la = Math.abs(-rx * a.dz + rz * a.dx) - (a.big ? 420 : 210);
    const cap = a.elev + Math.max(0, al) * .035 + Math.max(0, la - Math.max(0, al) * .12) * .42;   // clear the approaches
    if (h > cap) h = cap + (h - cap) * .04;
    const d = Math.hypot(Math.max(0, al), Math.max(0, la));
    if (d < 500) h = lerp(a.elev, h, sstep(0, 500, d));
  }
  return h;
}
const forestAt = (x, z, h) => h < 7 || h > 900 ? 0 : sstep(-.05, .22, Noise.fbm(x / 1100 + 9, z / 1100, 3) + .06 + (h > 120 ? .1 : 0)) * sstep(900, 650, h) * sstep(6, 16, h);
function nearestAirport(x, z) { let b = AIRPORTS[0], bd = 1e9; for (const a of AIRPORTS) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; b = a; } } return [b, bd]; }
function onPaved(x, z) {
  for (const a of AIRPORTS) {
    const rx = x - a.x, rz = z - a.z; if (Math.abs(rx) + Math.abs(rz) > 4000) continue;
    const al = rx * a.dx + rz * a.dz, la = -rx * a.dz + rz * a.dx;
    if (Math.abs(al) < a.len / 2 + 5 && Math.abs(la) < a.wid / 2 + 2) return true;
    if (Math.abs(al) < a.len / 2 && la > a.wid / 2 && la < 175) return true;
  }
  return false;
}

/* ---------- shared atmosphere ---------- */
const U = {
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
  uDens: { value: 1 / 40000 }, uTime: { value: 0 }, uNight: { value: 0 }, uNoise: { value: null }, uFlash: { value: 0 }, uOver: { value: 0 }
};
const SKY_GLSL = `
uniform vec3 uSun,uZen,uHor,uGlow; uniform float uDens,uTime,uNight,uFlash,uOver;
vec3 skyCol(vec3 d){ float h=max(d.y,0.), mu=max(dot(d,uSun),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-h*4.2));
  c+=uGlow*(pow(mu,5.)*.32*exp(-h*4.)+pow(mu,48.)*.28)*(1.-uOver*.85);
  return c+uFlash*vec3(.5,.55,.7);}
vec3 haze(vec3 col,vec3 wp){ vec3 v=wp-cameraPosition; float l=length(v); vec3 d=v/max(l,.001);
  float a=1.-exp(-l*uDens*exp(-max(0.,(wp.y+cameraPosition.y)*.5)/2600.));
  return mix(col,skyCol(normalize(vec3(d.x,max(d.y,.015),d.z))),a);}
`;
/* Give any built-in material the same haze as the sky, plus optional extra shader code. */
function hazed(m, o = {}) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec3 vLP;' + (o.vpars || ''))
      .replace('#include <fog_vertex>', `vec4 wpz=vec4(transformed,1.); vec3 nz=normal; vLP=transformed;
#ifdef USE_INSTANCING
 vLP=transformed*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); wpz=instanceMatrix*wpz; nz=mat3(instanceMatrix)*nz;
#endif
 vWP=(modelMatrix*wpz).xyz; vWN=normalize(mat3(modelMatrix)*nz);` + (o.vert || ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec3 vLP; uniform sampler2D uNoise;' + SKY_GLSL + (o.fpars || ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.emissive || ''))
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb=haze(gl_FragColor.rgb,vWP);\n#include <tonemapping_fragment>');
  };
  m.customProgramCacheKey = () => o.key || 'hazed';
  return m;
}
const rawMat = (vs, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: Object.assign({}, U, o.uniforms || {}), vertexShader: vs, fragmentShader: 'uniform sampler2D uNoise;\n' + SKY_GLSL + fs, ...o.opts });
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

function makeNoiseTexture() {
  const S = 256, d = new Uint8Array(S * S * 4), T = (x, y, f, o) => { // tileable by blending four copies
    const u = x / S, v = y / S, g = (a, b) => Noise.fbm(a * f + o, b * f + o, 4);
    return g(u, v) * (1 - u) * (1 - v) + g(u - 1, v) * u * (1 - v) + g(u, v - 1) * (1 - u) * v + g(u - 1, v - 1) * u * v;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4; d[i] = clamp(T(x, y, 6, 3) * 210 + 128, 0, 255); d[i + 1] = clamp(T(x, y, 9, 57) * 210 + 128, 0, 255); d[i + 2] = clamp(T(x, y, 22, 91) * 230 + 128, 0, 255); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ---------- time of day and weather ---------- */
const TIMES = [
  { id: 'dawn', name: 'Dawn', el: 5, az: 70, zen: 0x2f5c96, hor: 0xe3a88c, glow: 0xff8a45, sun: 0xffa566, si: 2.7, sky: 0x8fa6cc, gnd: 0x54483e, hi: 1.9, night: .35 },
  { id: 'day', name: 'Midday', el: 50, az: 145, zen: 0x1c5bb0, hor: 0xa3c8e4, glow: 0xfff0cc, sun: 0xfff3df, si: 3.5, sky: 0xa9cdf5, gnd: 0x6d6a52, hi: 1.35, night: 0 },
  { id: 'sunset', name: 'Golden hour', el: 7, az: 285, zen: 0x35558f, hor: 0xf0a869, glow: 0xff7a2b, sun: 0xff9a4d, si: 3.1, sky: 0x9a9cc8, gnd: 0x5c4738, hi: 1.8, night: .3 },
  { id: 'night', name: 'Night', el: 32, az: 200, zen: 0x040a1c, hor: 0x14233f, glow: 0x5a7196, sun: 0x9db8e8, si: .6, sky: 0x33466f, gnd: 0x171b26, hi: .8, night: 1 },
];
const WEATHER = [
  { id: 'clear', name: 'Clear', vis: 42000, wind: [2.5, 250], turb: 0, clouds: .38, over: 0 },
  { id: 'breezy', name: 'Breezy', vis: 30000, wind: [7, 285], turb: .45, clouds: 1, over: .12 },
  { id: 'mist', name: 'Morning mist', vis: 5200, wind: [1, 90], turb: 0, clouds: .3, over: .3 },
  { id: 'storm', name: 'Thunderstorm', vis: 7500, wind: [12, 300], turb: 1, clouds: 1, over: 1, rain: true },
];

class World {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    U.uNoise.value = makeNoiseTexture();
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 1);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -16; sc.right = sc.top = 16; sc.near = 1; sc.far = 260; this.sun.shadow.bias = -.0008; this.sun.shadow.normalBias = .03;
    scene.add(this.sun, this.sun.target, this.hemi);
    this.env = { height: terrainHeight, wind: new THREE.Vector3(), turb: 0, paved: onPaved, obstacle: p => this.hitBuilding(p) };
    this.flash = 0; this.nextFlash = 5; this.boxes = new Map();
  }
  *build() {               // yields progress 0..1 so the loading bar is real
    this.buildSky(); yield .05;
    const S = 512, E = this.mapE = 56000; this.mapH = new Float32Array(S * S);
    for (let y = 0; y < S; y++) { for (let x = 0; x < S; x++) this.mapH[y * S + x] = terrainHeight((x + .5) / S * E - E / 2, (y + .5) / S * E - E / 2); if (y % 24 === 0) yield .05 + .5 * y / S; }
    this.buildMap(S); this.buildSea(); yield .58;
    this.buildTerrain(); this.buildAirports(); yield .68; this.buildCity(); yield .75;
    this.buildTrees(); this.buildClouds(); this.buildLife(); this.buildRain(); yield .8;
  }
  buildSky() {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), rawMat(
      'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*1000.,1.); gl_Position=p.xyww; }',
      `varying vec3 vD; float h3(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.71)))*43758.54);}
      void main(){ vec3 d=normalize(vD); vec3 c=skyCol(vec3(d.x,max(d.y,.015),d.z));
        float mu=dot(d,uSun); vec3 disk=mix(uGlow*14.,vec3(.75,.8,.88),step(.9,uNight));
        float r=mix(.99985,.99978,uNight); c+=disk*smoothstep(r-.00006,r,mu)*(1.-uOver);
        if(uNight>.5&&d.y>0.){ vec3 g=d*170.; vec3 i=floor(g); float s=h3(i); vec3 f=fract(g)-.5; c+=step(.9965,s)*smoothstep(.32,.0,length(f))*(.35+.65*h3(i+3.))*smoothstep(0.,.25,d.y)*(1.-uOver)*vec3(1.,.97,.9); }
        float hz=texture2D(uNoise,d.xz/(d.y+.12)*.06+uTime*.0003).r+texture2D(uNoise,d.xz/(d.y+.12)*.17).g*.5;
        c=mix(c,uHor*1.25+uGlow*.06,smoothstep(.72,1.25,hz)*smoothstep(.04,.35,d.y)*.5*(1.-uNight*.8));
        gl_FragColor=vec4(c,1.);${OUT}}`, { opts: { side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth } }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
  }
  setConditions(time, wx) {
    const c = h => new THREE.Color(h), t = time, o = wx.over, el = t.el * D2R, az = t.az * D2R;
    U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const grey = c(t.night > .9 ? 0x0a0f18 : 0x6a747c), greyH = c(t.night > .9 ? 0x121923 : 0x8d979c);
    U.uZen.value.copy(c(t.zen)).lerp(grey, o * .92); U.uHor.value.copy(c(t.hor)).lerp(greyH, o * .85); U.uGlow.value.copy(c(t.glow));
    U.uDens.value = 1 / wx.vis; U.uNight.value = t.night; U.uOver.value = o;
    this.sun.color.set(t.sun); this.sun.intensity = t.si * (1 - o * .82); this.hemi.color.set(t.sky); this.hemi.groundColor.set(t.gnd); this.hemi.intensity = t.hi * (1 + o * .1);
    const w = wx.wind[1] * D2R; this.env.wind.set(-Math.sin(w), 0, Math.cos(w)).multiplyScalar(wx.wind[0]); this.env.turb = wx.turb; this.wx = wx; this.time = t;
    this.cloudCount = Math.round(this.clouds.length * wx.clouds); this.cloudDirty = true;
    this.rain.visible = !!wx.rain; this.lights.visible = true; this.lights.material.uniforms.uSize.value = t.night > .2 || o > .5 ? 1 : .45;
    if (this.sock) for (const s of this.sock) { s.rotation.y = Math.atan2(-this.env.wind.x, -this.env.wind.z) + Math.PI; s.children[0].rotation.x = lerp(1.2, 0, clamp(wx.wind[0] / 8, 0, 1)); }
    if (!this.pm) this.pm = new THREE.PMREMGenerator(this.renderer);
    const es = new THREE.Scene(); es.add(new THREE.Mesh(this.sky.geometry, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...U }, vertexShader: 'varying vec3 vD; void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position*20.,1.);}', fragmentShader: SKY_GLSL + 'varying vec3 vD; void main(){vec3 d=normalize(vD); vec3 g=mix(vec3(.10,.14,.12),uHor*.6,.4)*(1.-uNight*.9); gl_FragColor=vec4(mix(g,skyCol(d),smoothstep(-.06,.03,d.y)),1.);}' })));
    if (this.envRT) this.envRT.dispose(); this.envRT = this.pm.fromScene(es, .02, .1, 100); this.envTex = this.envRT.texture;
  }
  buildMap(S) {
    const d = new Uint8Array(S * S * 4), cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), im = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, h = this.mapH[i], hx = this.mapH[y * S + Math.min(S - 1, x + 1)], hy = this.mapH[Math.min(S - 1, y + 1) * S + x];
      d[i * 4] = clamp((h + 45) / 50, 0, 1) * 255; d[i * 4 + 3] = 255;
      const sh = clamp(1 + (h - hx + h - hy) * .0035, .6, 1.4); let c;
      if (h < 0) c = h < -20 ? [24, 74, 108] : [44, 112, 142]; else { c = h < 8 ? [222, 205, 158] : h < 180 ? [104, 142, 82] : h < 520 ? [124, 134, 88] : h < 900 ? [140, 126, 104] : [232, 236, 240]; c = c.map(v => v * sh); }
      im.data.set([c[0], c[1], c[2], 255], i * 4);
    }
    g.putImageData(im, 0, 0); this.mapImg = cv;
    const t = new THREE.DataTexture(d, S, S); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.depthTex = t;
  }
  buildSea() {
    const g = new THREE.CircleGeometry(75000, 72); g.rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(g, rawMat('varying vec3 vWP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      `varying vec3 vWP; uniform sampler2D uDepth; uniform float uE; uniform vec3 uSunC,uAmb;
      void main(){ vec2 p=vWP.xz; vec3 v=vWP-cameraPosition; float l=length(v); vec3 d=v/l; float t=uTime;
        vec2 n=(texture2D(uNoise,p*.0009+t*.0011).rg-.5)*1.1+(texture2D(uNoise,p*.0071-t*.004).gr-.5)*.9+(texture2D(uNoise,p*.047+vec2(t*.016,-t*.011)).rg-.5)*.7*exp(-l*.0012);
        float f=.30/(1.+l*.00022); vec3 N=normalize(vec3(n.x*f,1.,n.y*f));
        vec3 R=reflect(d,N); R.y=abs(R.y)+.01; float fr=.03+.97*pow(1.-max(dot(-d,N),0.),5.);
        vec2 uv=p/uE+.5; float dep=(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.)?texture2D(uDepth,uv).r:0.;
        float sh=smoothstep(.12,.9,dep);
        vec3 lit=uAmb*.55+uSunC*max(uSun.y,.08)*.30;
        vec3 deep=vec3(.008,.055,.10),mid=vec3(.02,.24,.27),lag=vec3(.16,.50,.45);
        vec3 col=mix(mix(deep,mid,smoothstep(0.,.55,sh)),lag,smoothstep(.5,1.,sh))*lit;
        col=mix(col,skyCol(normalize(R)),min(fr,.75));
        float sp=pow(max(dot(normalize(R),uSun),0.),mix(900.,160.,clamp(l/9000.,0.,1.))); col+=uSunC*sp*1.6*(1.-uOver);
        float fo=smoothstep(.80,.9,dep+(texture2D(uNoise,p*.012+t*.006).b-.5)*.22)*smoothstep(.45,.62,texture2D(uNoise,p*.05-t*.01).r);
        col=mix(col,lit*1.0,fo*.65);
        float wc=smoothstep(.70,.80,texture2D(uNoise,p*.011+t*.003).b*.7+texture2D(uNoise,p*.0016).r*.42)*uWind; col=mix(col,lit*.9,wc*.6*exp(-l*.00025));
        gl_FragColor=vec4(haze(col,vWP),1.);${OUT}}`.replace('uniform float uE;', 'uniform float uE,uWind;'), { uniforms: { uDepth: { value: this.depthTex }, uE: { value: this.mapE }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uWind: { value: 0 } }, opts: { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 } }));
    this.sea.frustumCulled = false; this.sea.renderOrder = -1; this.scene.add(this.sea);
  }
  /* ---------- terrain: quadtree of chunks built a few per frame ---------- */
  buildTerrain() {
    this.tMat = hazed(new THREE.MeshLambertMaterial({ color: 0xffffff }), {
      key: 'terrain', vpars: 'attribute float aF; varying float vF;', vert: 'vF=aF;',
      fpars: `varying float vF; uniform vec3 uCity; float N1(vec2 p){return texture2D(uNoise,p).r;} vec2 hs(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.54);}`,
      uniforms: { uCity: { value: new THREE.Vector3(...CITY) } },
      color: `vec2 p=vWP.xz; float y=vWP.y, sl=1.-normalize(vWN).y; float dc=length(vWP-cameraPosition);
        float a=N1(p*.0004)*.5+N1(p*.0031)*.5, b=.5*N1(p*.021)+.5*N1(mat2(.8,.6,-.6,.8)*p*.0137), c=texture2D(uNoise,p*.17).b, nr=exp(-dc*.004);
        float dt=mix(1.,.72+.56*c,nr*exp(-dc*.006))*(.80+.4*b);
        vec3 grass=mix(vec3(.095,.165,.045),vec3(.20,.215,.075),smoothstep(.35,.65,a+(b-.5)*.3));
        // farmland on gentle, open ground
        float flat_=smoothstep(.05,.015,sl)*smoothstep(.45,.1,vF)*smoothstep(8.,16.,y)*smoothstep(210.,120.,y)*smoothstep(.44,.52,N1(p*.00022+.3));
        vec2 q=mat2(.94,.34,-.34,.94)*p/vec2(330.,210.); q.x+=floor(q.y)*.37; vec2 id=floor(q),fq=fract(q); vec2 r=hs(id);
        vec3 crop=r.x<.3?vec3(.30,.26,.09):r.x<.5?vec3(.13,.22,.05):r.x<.7?vec3(.22,.24,.08):r.x<.85?vec3(.17,.115,.065):vec3(.09,.17,.045);
        float edge=min(min(fq.x,1.-fq.x)*330.,min(fq.y,1.-fq.y)*210.); crop*=.92+.12*sin((r.y>.5?q.x*330.:q.y*210.)*1.1)*exp(-dc*.0016); crop=mix(vec3(.05,.085,.028),crop,smoothstep(2.,5.,edge));
        vec3 g=mix(grass,crop,flat_);
        vec3 forest=mix(vec3(.022,.058,.024),vec3(.05,.095,.032),b)*(.72+.30*mix(.5,texture2D(uNoise,mat2(.8,.6,-.6,.8)*p*.047).b,exp(-dc*.0015))+.32*N1(mat2(.6,.8,-.8,.6)*p*.0061));
        g=mix(g,forest,smoothstep(.3,.6,vF+(b-.5)*.35)*smoothstep(.42,.25,sl));
        g=mix(g,vec3(.17,.16,.10),smoothstep(380.,800.,y+(a-.5)*400.)*.8);
        vec3 rock=mix(vec3(.13,.12,.11),vec3(.27,.245,.215),N1(vec2(p.x+p.y,y*3.)*.006))*(.84+.3*N1(vec2(p.x-p.y,y*2.)*.013));
        g=mix(g,rock,smoothstep(.17,.32,sl+(b-.5)*.13));
        float sn=smoothstep(760.,980.,y+(a-.5)*420.+(b-.5)*160.-sl*420.); g=mix(g,vec3(.80,.84,.90),sn);
        vec3 sand=mix(vec3(.52,.43,.28),vec3(.64,.55,.38),b); g=mix(sand,g,smoothstep(3.2,7.5,y+(b-.5)*4.)); g=mix(g*.55,g,smoothstep(-.2,1.6,y));
        // city streets
        float cd=length(p-uCity.xy); float cm=smoothstep(uCity.z*1.05,uCity.z*.93,cd+(a-.5)*700.)*smoothstep(7.,9.,y);
        if(cm>0.){ vec2 s=(p-uCity.xy)/130.; vec2 fs=abs(fract(s)-.5)*130.; float rd=max(smoothstep(55.,56.5,fs.x),smoothstep(55.,56.5,fs.y)); vec2 ci=hs(floor(s));
          vec3 cc=mix(ci.x>.8?vec3(.09,.16,.05):vec3(.23,.22,.21),vec3(.075,.077,.082),rd); float ln=max(smoothstep(64.3,64.7,fs.x),smoothstep(64.3,64.7,fs.y))*exp(-dc*.0015); g=mix(g,mix(cc,vec3(.5),ln*.6),cm); }
        diffuseColor.rgb=g*dt;`,
      emissive: `{ float cd=length(vWP.xz-uCity.xy); if(uNight>.2&&cd<uCity.z*1.05){ vec2 s=(vWP.xz-uCity.xy)/130.; vec2 w=abs(fract(s)-.5)*130.; float rd=max(smoothstep(52.,65.,w.x),smoothstep(52.,65.,w.y)); totalEmissiveRadiance+=vec3(1.,.55,.2)*rd*.55*uNight*smoothstep(uCity.z*1.05,uCity.z*.85,cd); } }`
    });
    const n = this.CN = 32, idx = [], w = n + 3; // border ring becomes the skirt
    for (let y = 0; y < w - 1; y++) for (let x = 0; x < w - 1; x++) { const a = y * w + x; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    this.cIdx = new THREE.BufferAttribute(new Uint16Array(idx), 1);
    this.terrain = new THREE.Group(); this.scene.add(this.terrain); this.roots = []; this.queue = [];
    for (let z = -4; z < 4; z++) for (let x = -4; x < 4; x++) this.roots.push(this.node(x * 8192, z * 8192, 8192, 0));
  }
  node(x, z, s, l) { return { x, z, s, l, cx: x + s / 2, cz: z + s / 2, state: 0, mesh: null, kids: null, used: 0 }; }
  buildChunk(nd) {
    const n = this.CN, w = n + 3, st = nd.s / n, H = new Float32Array((w + 2) * (w + 2)), W2 = w + 2; let mx = -99, mn = 1e9;
    for (let j = 0; j < W2; j++) for (let i = 0; i < W2; i++) { const h = terrainHeight(nd.x + (i - 2) * st, nd.z + (j - 2) * st); H[j * W2 + i] = h; if (h > mx) mx = h; if (h < mn) mn = h; }
    nd.state = 2; nd.top = mx; if (mx < -12) return;
    const P = new Float32Array(w * w * 3), N = new Float32Array(w * w * 3), F = new Float32Array(w * w);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, e = i === 0 || j === 0 || i === w - 1 || j === w - 1, ii = clamp(i, 1, w - 2), jj = clamp(j, 1, w - 2), q = (jj + 1) * W2 + ii + 1, h = H[q];
      P[k * 3] = (ii - 1) * st; P[k * 3 + 1] = e ? h - st * 1.2 - 2 : h; P[k * 3 + 2] = (jj - 1) * st;
      let nx = H[q - 1] - H[q + 1], nz = H[q - W2] - H[q + W2], ny = 2 * st, L = Math.hypot(nx, ny, nz);
      N[k * 3] = nx / L; N[k * 3 + 1] = ny / L; N[k * 3 + 2] = nz / L; F[k] = forestAt(nd.x + (ii - 1) * st, nd.z + (jj - 1) * st, h);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aF', new THREE.BufferAttribute(F, 1)); g.setIndex(this.cIdx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(nd.s / 2, (mx + mn) / 2, nd.s / 2), Math.hypot(nd.s * .71, (mx - mn) / 2 + st * 2));
    nd.mesh = new THREE.Mesh(g, this.tMat); nd.mesh.position.set(nd.x, 0, nd.z); nd.mesh.visible = false; nd.mesh.receiveShadow = nd.l >= 4; nd.mesh.matrixAutoUpdate = false; nd.mesh.updateMatrix(); this.terrain.add(nd.mesh);
  }
  visit(nd, c, f) {
    nd.used = f; const dx = Math.max(0, Math.abs(c.x - nd.cx) - nd.s / 2), dz = Math.max(0, Math.abs(c.z - nd.cz) - nd.s / 2), d = Math.hypot(dx, dz, c.y - clamp(c.y, 0, nd.top > 0 ? nd.top : 0));
    if (nd.state !== 2) { this.queue.push([d / nd.s + nd.l * .02, nd]); return false; }
    if (nd.l < 5 && nd.top > -12 && d < nd.s * this.lod) {
      if (!nd.kids) { const h = nd.s / 2; nd.kids = [0, 1, 2, 3].map(i => this.node(nd.x + (i & 1) * h, nd.z + (i >> 1) * h, h, nd.l + 1)); }
      let ok = true; for (const k of nd.kids) { k.used = f; if (k.state !== 2) { ok = false; this.queue.push([d / nd.s, k]); } }
      if (ok) { if (nd.mesh) nd.mesh.visible = false; for (const k of nd.kids) this.visit(k, c, f); return true; }
    }
    if (nd.mesh) nd.mesh.visible = true; this.hideKids(nd, f); return true;
  }
  hideKids(nd) { if (nd.kids) for (const k of nd.kids) { if (k.mesh) k.mesh.visible = false; this.hideKids(k); } }
  prune(nd, f) { if (!nd.kids) return; let old = true; for (const k of nd.kids) { this.prune(k, f); if (k.kids || f - k.used < 900) old = false; } if (old) { for (const k of nd.kids) if (k.mesh) { this.terrain.remove(k.mesh); k.mesh.geometry.dispose(); } nd.kids = null; } }
  updateTerrain(cam, budget) {
    this.frame = (this.frame || 0) + 1; this.lod = this.lod || 1.5; this.queue.length = 0;
    for (const r of this.roots) this.visit(r, cam, this.frame);
    if (this.queue.length) { this.queue.sort((a, b) => a[0] - b[0]); const t = performance.now(); for (const q of this.queue) { if (q[1].state !== 2) this.buildChunk(q[1]); if (performance.now() - t > budget) break; } }
    if (this.frame % 300 === 0) for (const r of this.roots) this.prune(r, this.frame);
    return this.queue.length;
  }
  /* ---------- airports ---------- */
  buildAirports() {
    const L = [], pOff = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }, std = (c, o = {}) => hazed(new THREE.MeshLambertMaterial({ color: c, ...o }));
    const wall = std(0xd9d6cc), roof = std(0x8c3a2a), metal = std(0x8fa0a8), glass = std(0x24465a), white = std(0xf1f1ec), orange = std(0xf0561d, { side: THREE.DoubleSide }); this.sock = []; this.papi = [];
    for (const a of AIRPORTS) {
      const g = new THREE.Group(); g.position.set(a.x, a.elev, a.z); g.rotation.y = -a.h; this.scene.add(g); // local -z = runway direction
      const W = a.wid, Ln = a.len, k = 8, cv = document.createElement('canvas'); cv.width = 512; cv.height = 4096; const c = cv.getContext('2d'); c.scale(2, 2); const sx = 256 / W, sy = 2048 / Ln;
      c.fillStyle = '#595c5f'; c.fillRect(0, 0, 256, 2048);
      for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '20,20,22' : '110,110,112'},.10)`; c.fillRect(Math.random() * 256, Math.random() * 2048, 2 + Math.random() * 12, 4 + Math.random() * 40); }
      for (const e of [0, 1]) for (let i = 0; i < 160; i++) { c.fillStyle = 'rgba(12,12,13,.13)'; const y = (Ln * .07 + Math.random() * Ln * .13) * sy; c.fillRect(128 + (Math.random() - .5) * 90, e ? 2048 - y : y, 5, 60); }
      const rect = (x, y, w, h) => c.fillRect(128 + x * sx, y * sy, w * sx, h * sy); c.fillStyle = '#f2f2ee';
      rect(-W / 2 + .6, 0, .9, Ln); rect(W / 2 - 1.5, 0, .9, Ln);
      for (let y = 90; y < Ln - 90; y += 50) rect(-.45, y, .9, 30);
      for (const e of [0, 1]) {
        c.save(); if (!e) { c.translate(256, 2048); c.rotate(Math.PI); } // e=0 drawn at the canvas bottom: the end where a take-off starts
        for (let i = 0; i < k; i++) rect(-W * .42 + i * W * .84 / k + W * .02, 6, W * .06, 30);
        for (const s of [-1, 1]) { rect(s * W * .2 - W * .07, 300, W * .14, 45); for (const y of [150, 450]) for (let q = 0; q < 2; q++) rect(s * (W * .16 + q * W * .08) - W * .02, y, W * .04, 22); }
        c.translate(128, 64 * sy); c.scale(sx, sy); c.rotate(Math.PI); c.font = `700 ${W * .55}px "Barlow Condensed",Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(a.num[e], 0, 0); c.restore();
      }
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
      const plane = (w, l, x, z, m, y) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), m); p.position.set(x, y, z); p.receiveShadow = true; g.add(p); return p; };
      const tar = hazed(new THREE.MeshLambertMaterial({ color: 0x46484b, ...pOff })), rw = hazed(new THREE.MeshLambertMaterial({ map: tx, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -14 }));
      plane(W, Ln, 0, 0, rw, .06);
      const tX = W / 2 + 62; plane(15, Ln * .96, tX, 0, tar, .04); for (const z of [-.47, -.16, .16, .47]) plane(62, 15, W / 2 + 30, z * Ln, tar, .04);
      const ap = a.big ? 420 : 170; plane(90, ap, tX + 50, 0, tar, .04);
      // buildings
      const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y + h / 2, z); g.add(b); const v = new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -a.h); this.addBox(a.x + v.x, a.z + v.z, Math.max(w, d) * .5, a.elev + y + h); return b; };
      const bx = tX + 118;
      if (a.big) { box(26, 14, 260, bx, 0, 0, wall); box(27, 5, 256, bx, 5, 0, glass); box(34, 1.2, 270, bx, 14, 0, white); for (let i = -2; i < 3; i++) box(30, 5, 7, bx - 24, 3, i * 55, white); }
      else { box(16, 6, 34, bx, 0, 40, wall); box(16.4, 2, 30, bx, 2.4, 40, glass); box(20, .8, 38, bx, 6, 40, roof); }
      for (let i = 0; i < (a.big ? 5 : a.tower ? 3 : 1); i++) { const z = -ap * .5 - 10 - i * 38; box(26, 7, 30, bx, 0, z, metal); const r = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 26, 20, 1, false, 0, Math.PI), i % 2 ? white : metal); r.rotation.set(0, 0, Math.PI / 2); r.scale.x = .42; r.position.set(bx, 7, z); g.add(r); box(.4, 6, 22, bx - 13.1, 0, z, i % 2 ? roof : glass); }
      if (a.tower) { const z = ap * .5 + 30; box(8, a.big ? 34 : 17, 8, bx, 0, z, wall); const t = a.big ? 34 : 17, cab = new THREE.Mesh(new THREE.CylinderGeometry(8, 6, 5, 8), glass); cab.position.set(bx, t + 2.5, z); g.add(cab); const rf = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.6, .8, 8), white); rf.position.set(bx, t + 5.4, z); g.add(rf); L.push([bx, t + 8, z, 1, .1, .05, 3, g]); }
      // windsocks
      for (const e of [-1, 1]) { const s = new THREE.Group(); s.position.set(-W / 2 - 22, 0, e * (Ln / 2 - 160)); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, 7, 6), white); pole.position.y = 3.5; const arm = new THREE.Group(); arm.position.y = 6.8; const cone = new THREE.Mesh(new THREE.CylinderGeometry(.28, .62, 3.6, 10, 1, true), orange); cone.rotation.x = Math.PI / 2; cone.position.z = 1.9; arm.add(cone); const hd = new THREE.Group(); hd.add(arm); s.add(pole, hd); g.add(s); hd.userData.off = a.h; this.sock.push(hd); }
      // lights
      for (let z = -Ln / 2; z <= Ln / 2 + 1; z += 60) for (const s of [-1, 1]) L.push([s * (W / 2 + 1.5), .5, z, 1, .9, .7, 1, g]);
      for (const e of [-1, 1]) {
        for (let i = -5; i <= 5; i++) { L.push([i * W / 11, .5, e * (Ln / 2 + 3), .1, 1, .35, 1.2, g]); }
        for (let i = 1; i <= 9; i++) for (let q = -1; q <= 1; q++) L.push([q * 2.2, .6, e * (Ln / 2 + i * 45), 1, .95, .85, 1.5, g]);
        for (let i = 0; i < 4; i++) { this.papi.push({ a, e, ang: (3.5 - i * .33) * D2R, i: L.length }); L.push([-e * -1 * -(W / 2 + 14 + i * 7), .9, e * (Ln / 2 - 300), 1, 1, 1, 2.6, g]); }
      }
      g.updateMatrixWorld(true);
      for (const s of this.sock) if (s.userData.off !== undefined) { s.userData.par = 1; s.parent.rotation.y = s.userData.off; s.userData.off = undefined; } // cancel the airport rotation
    }
    const P = [], C = [], Z = [], v = new THREE.Vector3(); for (const l of L) { v.set(l[0], l[1], l[2]).applyMatrix4(l[7].matrixWorld); P.push(v.x, v.y, v.z); C.push(l[3], l[4], l[5]); Z.push(l[6]); }
    for (let i = 0; i < 500; i++) { const a = Noise.hash(i, 3) * 6.283, r = Math.sqrt(Noise.hash(i, 9)) * CITY[2]; P.push(CITY[0] + Math.cos(a) * r, 22, CITY[1] + Math.sin(a) * r); C.push(1, .62, .3); Z.push(1.4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(Z, 1));
    this.lights = new THREE.Points(g, rawMat('attribute vec3 color; attribute float aS; varying vec3 vC; varying float vA; uniform float uSize,uPx; uniform float uDens; void main(){ vC=color; vec4 m=viewMatrix*vec4(position,1.); float d=-m.z; gl_Position=projectionMatrix*m; gl_Position.z-=.0004*gl_Position.w; float s=aS*uPx*2400./max(d,1.); vA=min(1.,s*.6)*exp(-d*uDens*.7)*uSize; gl_PointSize=clamp(s,2.2*uPx,16.*uPx); }',
      'varying vec3 vC; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.0,r); gl_FragColor=vec4(mix(vC,vec3(1.),smoothstep(.45,0.,r)*.6)*2.2,a*vA);' + OUT + '}',
      { uniforms: { uSize: { value: 1 }, uPx: { value: 1 } }, opts: { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } }));
    this.lights.frustumCulled = false; this.lights.renderOrder = 6; this.scene.add(this.lights);
  }
  addBox(x, z, r, top) { const k = Math.floor(x / 200) + ',' + Math.floor(z / 200); if (!this.boxes.has(k)) this.boxes.set(k, []); this.boxes.get(k).push([x, z, r, top]); }
  hitBuilding(p) { const i = Math.floor(p.x / 200), j = Math.floor(p.z / 200); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = this.boxes.get((i + a) + ',' + (j + b)); if (l) for (const q of l) if (p.y < q[3] && Math.abs(p.x - q[0]) < q[2] && Math.abs(p.z - q[1]) < q[2]) return true; } return false; }
  buildCity() {
    const m = hazed(new THREE.MeshLambertMaterial({ color: 0xffffff }), {
      key: 'city', fpars: 'float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}',
      color: `vec3 wn=abs(vWN); float side=step(wn.y,.5); vec2 wq=vec2(wn.x>wn.z?vLP.z:vLP.x,vLP.y)/vec2(3.6,3.7); vec2 wf=fract(wq), wi=floor(wq); float far=exp(-length(vWP-cameraPosition)*.0005);
        float win=step(.18,wf.x)*step(wf.x,.82)*step(.28,wf.y)*step(wf.y,.84)*side; win=mix(.36*side,win,far); vec3 base=diffuseColor.rgb; diffuseColor.rgb=mix(base*(side>.5?1.:.55),vec3(.045,.075,.10),win*.88);`,
      emissive: 'float on=step(.55,hh(wi+floor(vWP.xz/40.)*7.)); totalEmissiveRadiance+=win*mix(.2,on*.8,far)*uNight*mix(vec3(1.,.72,.38),vec3(.8,.9,1.),step(.8,hh(wi.yy+3.)))*.9;'
    });
    const list = [], H = Noise.hash;
    for (let i = -15; i <= 15; i++) for (let j = -15; j <= 15; j++) {
      const cx = CITY[0] + (i + .5) * 130, cz = CITY[1] + (j + .5) * 130, d = Math.hypot(i, j) / 14.2; if (d > 1 || H(i, j) > .86) continue;
      if (Math.abs(cx - AIRPORTS[1].x) < 1900 && Math.abs(cz - AIRPORTS[1].z) < 900) continue;
      const tall = Math.exp(-d * d * 7);
      for (let q = 0; q < 4; q++) {
        if (H(i * 4 + q, j + 50) > .82) continue; const x = cx + (q & 1 ? 26 : -26), z = cz + (q >> 1 ? 26 : -26), g = terrainHeight(x, z); if (g < 9) continue;
        const h = 9 + H(i + q * 9, j * 3) * 20 + tall * (30 + Math.pow(H(i * 2 + q, j * 5 + 1), 2.2) * 210); list.push([x, g - 3, z, 24 + H(q, i + j) * 22, h, 24 + H(j, q + i) * 22, H(i + q, j - q)]);
      }
    }
    // small houses around the other fields
    for (let i = 0; i < 260; i++) { const a = AIRPORTS[[0, 0, 0, 3][i % 4]], an = H(i, 1) * 6.28, r = 520 + H(i, 2) * 1500, x = a.x + Math.cos(an) * r, z = a.z + Math.sin(an) * r, g = terrainHeight(x, z); const al = Math.abs((x - a.x) * a.dx + (z - a.z) * a.dz), la = Math.abs(-(x - a.x) * a.dz + (z - a.z) * a.dx); if (g < 8 || g > 90 || (la < 260 && al < 2600)) continue; list.push([x, g - 1, z, 9 + H(i, 4) * 5, 5.5, 8 + H(i, 5) * 3, H(i, 6), 1]); }
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), m, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), col = new THREE.Color(), pal = [0xb9b2a4, 0x8f9aa0, 0xcfcac0, 0x9c7b66, 0x6f7f8a, 0xdedbd2, 0xa7a08e];
    const roofs = [];
    list.forEach((b, i) => { Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b[7] ? b[6] * 3 : 0); M.compose(new THREE.Vector3(b[0], b[1], b[2]), Q, new THREE.Vector3(b[3], b[4], b[5])); inst.setMatrixAt(i, M); inst.setColorAt(i, col.set(b[7] ? 0xe6e0d2 : pal[Math.floor(b[6] * 7) % 7])); this.addBox(b[0], b[2], Math.max(b[3], b[5]) / 2 + 1, b[1] + b[4] + (b[7] ? 3 : 0)); if (b[7]) roofs.push([b, Q.clone()]); });
    inst.frustumCulled = false; this.scene.add(inst);
    const rg = new THREE.CylinderGeometry(.72, .72, 1, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 6 * 0); const ri = new THREE.InstancedMesh(rg, hazed(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true })), roofs.length);
    roofs.forEach(([b, q], i) => { M.compose(new THREE.Vector3(b[0], b[1] + b[4] + 1, b[2]), q, new THREE.Vector3(b[3] * .9, 3.4, b[5] * 1.08)); ri.setMatrixAt(i, M); ri.setColorAt(i, col.set([0xa04a32, 0x7a3b2c, 0x59656c][i % 3])); }); ri.frustumCulled = false; this.scene.add(ri);
  }
  /* ---------- trees: a wrapping grid of tiles around the camera ---------- */
  buildTrees() {
    const parts = [], cone = (r, h, y, c) => { const g = new THREE.ConeGeometry(r, h, 5, 1, true).toNonIndexed(); g.translate(0, y, 0); const n = g.attributes.position.count, a = new Float32Array(n * 3), col = new THREE.Color(c); for (let i = 0; i < n; i++) { const t = .62 + .5 * clamp((g.attributes.position.getY(i) - y + h / 2) / h, 0, 1); a.set([col.r * t, col.g * t, col.b * t], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g); };
    cone(.25, 2, 1, 0x4b3826); cone(2.3, 5, 3.8, 0x2c5730); cone(1.7, 4.4, 6.4, 0x356437); cone(1, 3.4, 8.8, 0x3f7040);
    const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const n = parts.reduce((s, p) => s + p.attributes[k].array.length, 0), a = new Float32Array(n); let o = 0; for (const p of parts) { a.set(p.attributes[k].array, o); o += p.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
    this.TT = 280; this.TG = 9; this.TN = 150; this.trees = new THREE.InstancedMesh(g, hazed(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), this.TG * this.TG * this.TN);
    this.trees.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.trees.frustumCulled = false; this.tileKey = new Array(this.TG * this.TG).fill(null); this.scene.add(this.trees);
    const z = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color(); for (let i = 0; i < this.trees.count; i++) { this.trees.setMatrixAt(i, z); const h = Noise.hash(i, 7); this.trees.setColorAt(i, c.setRGB(.8 + h * .5, .8 + Noise.hash(i, 8) * .35, .75 + h * .2)); }
  }
  updateTrees(cam, max) {
    const T = this.TT, n = this.TG, h = n >> 1, ci = Math.floor(cam.x / T), cj = Math.floor(cam.z / T), H = Noise.hash; let done = 0; if (!this._m) { this._m = new THREE.Matrix4(); this._z = new THREE.Matrix4().makeScale(0, 0, 0); }
    for (let r = 0; r <= h && done < max; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r || done >= max) continue; const ti = ci + i, tj = cj + j, slot = ((tj % n) + n) % n * n + ((ti % n) + n) % n, key = ti + ',' + tj; if (this.tileKey[slot] === key) continue; this.tileKey[slot] = key; done++;
      for (let k = 0; k < this.TN; k++) {
        const x = (ti + H(ti * 31 + k, tj)) * T, z = (tj + H(ti, tj * 17 + k + .5)) * T, y = terrainHeight(x, z); let ok = y > 7 && y < 850 && H(k + ti, tj * 3) < forestAt(x, z, y) * 1.25 + .025;
        if (ok) { const s = Math.hypot(terrainHeight(x + 6, z) - y, terrainHeight(x, z + 6) - y) / 6; if (s > .75) ok = false; const [a, d] = nearestAirport(x, z); if (ok && d < a.len) { const al = Math.abs((x - a.x) * a.dx + (z - a.z) * a.dz), la = Math.abs(-(x - a.x) * a.dz + (z - a.z) * a.dx); if (la < 270 && al < a.len / 2 + 500) ok = false; } if (Math.hypot(x - CITY[0], z - CITY[1]) < CITY[2] * 1.05) ok = false; }
        if (ok) { const s = .75 + H(k, ti + tj) * .85; this._m.makeScale(s, s * (.85 + H(tj, k) * .4), s); this._m.setPosition(x, y - .4, z); this.trees.setMatrixAt(slot * this.TN + k, this._m); } else this.trees.setMatrixAt(slot * this.TN + k, this._z);
      }
    }
    if (done) this.trees.instanceMatrix.needsUpdate = true; return done;
  }
  /* ---------- clouds: soft puffs grouped into cumulus ---------- */
  buildClouds() {
    const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), im = c.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * 2 - 1, v = y / S * 2 - 1, r = Math.hypot(u, v), n = Noise.fbm(u * 2.6 + 5, v * 2.6, 5) * .75; const a = clamp((1 - r - .12 + n) * 1.9, 0, 1) * sstep(1, .72, r); im.data.set([255, 255, 255, a * 255], (y * S + x) * 4); }
    c.putImageData(im, 0, 0); const tx = new THREE.CanvasTexture(cv);
    const H = Noise.hash; this.clouds = []; this.CW = 30000;
    for (let i = 0; i < 74; i++) { const b = 850 + H(i, 5) * 750, sz = 260 + H(i, 6) * 520, k = { x: H(i, 1) * this.CW, z: H(i, 2) * this.CW, y: b, p: [] }; const n = 8 + Math.floor(H(i, 7) * 7); for (let q = 0; q < n; q++) { const a = H(i, q + 10) * 6.28, r = Math.sqrt(H(i, q + 40)) * sz, hh = (1 - r / sz) * sz * .62 * H(i, q + 70); k.p.push([Math.cos(a) * r * 1.3, hh, Math.sin(a) * r, sz * (.55 + .5 * H(i, q + 90)) * (1.15 - r / sz * .5), H(i, q + 120) * 6.28, clamp(hh / (sz * .5), 0, 1)]); } this.clouds.push(k); }
    const N = this.clouds.reduce((s, k) => s + k.p.length, 0), g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    this.cA = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.cB = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); this.cA.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', this.cA); g.setAttribute('aB', this.cB);
    this.cloudMesh = new THREE.Mesh(g, rawMat(`attribute vec4 aA; attribute vec2 aB; varying vec2 vU; varying float vT,vN; varying vec3 vWP; varying vec2 vR;
      void main(){ vU=uv; vT=aB.y; float c=cos(aB.x),s=sin(aB.x); vec2 p=position.xy; vR=p*2.; p=mat2(c,s,-s,c)*p; vU=p*.98+.5; vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        vWP=aA.xyz+(R*position.x+Up*position.y*.8)*aA.w; float d=distance(aA.xyz,cameraPosition); vN=smoothstep(aA.w*.12,aA.w*.75,d)*smoothstep(15000.,11500.,d); gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.); }`,
      `uniform sampler2D uTex; uniform vec3 uSunC,uAmb; varying vec2 vU,vR; varying float vT,vN; varying vec3 vWP;
      void main(){ float a=texture2D(uTex,vU).a*vN; if(a<.01) discard; vec3 d=normalize(vWP-cameraPosition); float mu=max(dot(d,uSun),0.);
        float top=clamp(vR.y*.42+.5+(vT-.4)*.55,0.,1.); vec3 c=mix(uAmb*.50+uHor*.10,uAmb*.42+uSunC*.27,top*(1.-uOver*.72)); c+=uSunC*pow(mu,10.)*.22*(1.-a*.7)*(1.-uOver);
        c=mix(c,vec3(dot(c,vec3(.33)))*.62,uOver*.85); c+=uFlash*.8; gl_FragColor=vec4(haze(c,vWP),a*.9);${OUT}}`,
      { uniforms: { uTex: { value: tx }, uSunC: this.sea.material.uniforms.uSunC, uAmb: this.sea.material.uniforms.uAmb }, opts: { transparent: true, depthWrite: false } }));
    this.cloudMesh.frustumCulled = false; this.cloudMesh.renderOrder = 4; this.scene.add(this.cloudMesh);
  }
  updateClouds(cam) {
    const W = this.CW, o = [], wx = this.env.wind.x * U.uTime.value, wz = this.env.wind.z * U.uTime.value;
    for (let i = 0; i < this.cloudCount; i++) { const k = this.clouds[i], x = cam.x + ((((k.x + wx - cam.x) % W) + W) % W) - W / 2, z = cam.z + ((((k.z + wz - cam.z) % W) + W) % W) - W / 2; for (const p of k.p) { const X = x + p[0], Y = k.y + p[1], Z = z + p[2]; o.push([(X - cam.x) ** 2 + (Y - cam.y) ** 2 + (Z - cam.z) ** 2, X, Y, Z, p[3], p[4], p[5]]); } }
    o.sort((a, b) => b[0] - a[0]); const A = this.cA.array, B = this.cB.array; o.forEach((p, i) => { A[i * 4] = p[1]; A[i * 4 + 1] = p[2]; A[i * 4 + 2] = p[3]; A[i * 4 + 3] = p[4]; B[i * 2] = p[5]; B[i * 2 + 1] = p[6]; });
    this.cA.needsUpdate = this.cB.needsUpdate = true; this.cloudMesh.geometry.instanceCount = o.length;
  }
  inCloud(p) { return false; }
  /* ---------- balloons, sailboats, lighthouse ---------- */
  buildLife() {
    const H = Noise.hash, cols = [0xf0561d, 0xf4c63d, 0x1f7a8c, 0xc7354a, 0xffffff]; this.balloons = [];
    for (let i = 0; i < 7; i++) { const g = new THREE.Group(), pts = []; for (let k = 0; k <= 14; k++) { const t = k / 14; pts.push(new THREE.Vector2(Math.max(.02, 9 * Math.sin(Math.pow(t, .72) * Math.PI) * (t < .5 ? 1 : 1) + (t < .06 ? 1.6 : 0)), t * 22)); }
      const geo = new THREE.LatheGeometry(pts, 24), n = geo.attributes.position.count, c = new Float32Array(n * 3), a = new THREE.Color(cols[i % 5]), b = new THREE.Color(cols[(i + 2) % 5]); for (let v = 0; v < n; v++) { const s = Math.floor(v / 15); (s % 4 < 2 ? a : b).toArray(c, v * 3); } geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const env = new THREE.Mesh(geo, hazed(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))); const bas = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 2), hazed(new THREE.MeshLambertMaterial({ color: 0x6b4526 }))); bas.position.y = -4; g.add(env, bas);
      const x = -2500 + H(i, 1) * 7000, z = -3800 - H(i, 2) * 3500, y = Math.max(terrainHeight(x, z), 0) + 220 + H(i, 3) * 350; g.position.set(x, y, z); g.userData.y = y; this.scene.add(g); this.balloons.push(g); }
    const hull = new THREE.CylinderGeometry(1.4, .5, 9, 8, 1).rotateX(Math.PI / 2).scale(1, .6, 1), sail = new THREE.BufferGeometry(); sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 3, 0, 13, 0, 0, 1, -.3, 0, 1.4, .3, 0, 12, .1, 0, 1.4, 4.6], 3)); sail.computeVertexNormals();
    const spots = []; for (let i = 0; i < 400 && spots.length < 46; i++) { const x = (H(i, 61) - .5) * 34000, z = (H(i, 62) - .5) * 30000, h = terrainHeight(x, z); if (h < -10 && h > -44) spots.push([x, z, H(i, 63) * 6.28]); }
    this.boats = [new THREE.InstancedMesh(hull, hazed(new THREE.MeshLambertMaterial({ color: 0xf4f1ea })), spots.length), new THREE.InstancedMesh(sail, hazed(new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, emissive: 0x333333 })), spots.length)];
    const o = new THREE.Object3D(); spots.forEach((s, i) => { o.position.set(s[0], .5, s[1]); o.rotation.set(0, s[2], .12); o.scale.setScalar(1.6); o.updateMatrix(); for (const b of this.boats) b.setMatrixAt(i, o.matrix); }); for (const b of this.boats) { b.frustumCulled = false; this.scene.add(b); }
    let lx = 0, lz = 900; while (terrainHeight(lx - 300, lz) > 4 && lx > -9000) lx -= 60; const ly = terrainHeight(lx, lz), lh = new THREE.Group(); lh.position.set(lx, ly, lz);
    [[4, 5, 10, 5, 0xffffff], [3.6, 4, 8, 14, 0xc7354a], [3.1, 3.6, 8, 22, 0xffffff], [3.6, 3.6, 1, 26.5, 0x222222], [2, 2, 3, 28.5, 0xffe9a8], [.2, 2.6, 2.4, 31, 0xc7354a]].forEach(q => { const c = new THREE.Mesh(new THREE.CylinderGeometry(q[0], q[1], q[2], 16), hazed(new THREE.MeshLambertMaterial({ color: q[4] }))); c.position.y = q[3]; lh.add(c); }); this.scene.add(lh);
  }
  buildRain() {
    const n = 1400, P = new Float32Array(n * 6), E = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random() * 30, y = Math.random() * 30, z = Math.random() * 30; P.set([x, y, z, x, y, z], i * 6); E[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.BufferAttribute(E, 1));
    this.rain = new THREE.LineSegments(g, rawMat('attribute float aE; uniform vec3 uV; uniform float uTime; varying float vA; void main(){ vec3 p=mod(position-uV*uTime*0.+vec3(0.,-uTime*11.,0.)-cameraPosition,30.)-15.; vA=1.-aE; vec3 w=cameraPosition+p+aE*(vec3(0.,.55,0.)+uV*.02); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', 'varying float vA; void main(){ gl_FragColor=vec4(uHor*1.3+.05,.12+.2*vA);' + OUT + '}', { uniforms: { uV: { value: new THREE.Vector3() } }, opts: { transparent: true, depthWrite: false } }));
    this.rain.frustumCulled = false; this.rain.visible = false; this.rain.renderOrder = 7; this.scene.add(this.rain);
  }
  update(dt, cam, focus, budget = 5) {
    U.uTime.value += dt; const s = U.uSun.value, u = this.sea.material.uniforms;
    this.sky.position.copy(cam.position); this.sea.position.set(cam.position.x, 0, cam.position.z);
    u.uSunC.value.copy(this.sun.color).multiplyScalar(this.sun.intensity); u.uAmb.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity); u.uWind.value = clamp(this.env.wind.length() / 9 - .2, 0, 1);
    this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(s, 90); this.sun.target.updateMatrixWorld();
    const left = this.updateTerrain(cam.position, budget); this.updateTrees(cam.position, 1);
    if (this.cloudDirty || this.frame % 24 === 0) { this.updateClouds(cam.position); this.cloudDirty = false; }
    this.balloons.forEach((b, i) => { b.position.y = b.userData.y + Math.sin(U.uTime.value * .12 + i) * 14; b.rotation.y += dt * .04; });
    if (this.frame % 6 === 0) { const c = this.lights.geometry.attributes.color, p = this.lights.geometry.attributes.position; for (const q of this.papi) { const x = p.getX(q.i), y = p.getY(q.i), z = p.getZ(q.i), an = Math.atan2(cam.position.y - y, Math.hypot(cam.position.x - x, cam.position.z - z)); an > q.ang ? c.setXYZ(q.i, 1, 1, 1) : c.setXYZ(q.i, 1, .06, .03); } c.needsUpdate = true; }
    let thunder = false; if (this.wx.rain) { this.nextFlash -= dt; if (this.nextFlash < 0) { this.nextFlash = 5 + Math.random() * 14; this.flash = 1; thunder = true; } } this.flash = Math.max(0, this.flash - dt * 3.2); U.uFlash.value = this.flash * (Math.sin(this.flash * 40) * .4 + .6);
    return { left, thunder };
  }
}
