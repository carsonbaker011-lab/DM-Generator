'use strict';
// The background takes its light from the cover of the current song: soft folds of silk, dark in between.
// Colours are mixed in Oklab, where equal steps look equal, so blends stay clean instead of going grey or muddy.

const GLOW_SHADER = `precision highp float;
uniform vec2 size, main_, accent;
vec3 rgb(vec3 c) {
  vec3 t = vec3(c.x + .3963377774 * c.y + .2158037573 * c.z, c.x - .1055613458 * c.y - .0638541728 * c.z, c.x - .0894841775 * c.y - 1.291485548 * c.z);
  t *= t * t;
  return vec3(4.0767416621 * t.x - 3.3077115913 * t.y + .2309699292 * t.z, -1.2684380046 * t.x + 2.6097574011 * t.y - .3413193965 * t.z, -.0041960863 * t.x - .7034186147 * t.y + 1.707614701 * t.z);
}
vec3 encode(vec3 v) { v = max(v, 0.); return mix(12.92 * v, 1.055 * pow(v, vec3(1. / 2.4)) - .055, step(.0031308, v)); }
float noise(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Eases a colour into what the screen can show, so there is never a hard ring where it runs out.
vec3 fit(vec3 c) {
  float k = length(c.yz);
  if (k < .0001) return c;
  vec2 d = c.yz / k;
  float a = 0., b = 1.;
  for (int i = 0; i < 14; i++) {
    float m = (a + b) * .5;
    vec3 v = rgb(vec3(c.x, d * .32 * m));
    if (min(v.r, min(v.g, v.b)) < 0. || max(v.r, max(v.g, v.b)) > 1.) b = m; else a = m;
  }
  float top = max(a * .32, .0001);
  return vec3(c.x, d * top * (1. - exp(-k / top * 1.35)));
}
// Mixes two colours without passing through grey.
vec2 blend(vec2 a, vec2 b, float t) {
  vec2 m = mix(a, b, t);
  float k = length(m), want = mix(length(a), length(b), t);
  return m * mix(want * .8, k, smoothstep(0., 1., k / max(want, .0001))) / max(k, .012);
}
// One fold of cloth: light rises quickly on one side and falls away slowly on the other.
float fold(float x, float rise, float fall) { return (1. - exp(-rise * x)) * exp(-fall * x) * (1. - x * x * x) * 1.75; }
void main() {
  vec2 u = gl_FragCoord.xy / size; u.y = 1. - u.y;
  vec2 p = u * size / min(size.x, size.y), q = p;
  q.x += .26 * sin(q.y * 1.7 + .4) + .05 * sin(q.y * 4.1);
  q.y += .2 * sin(q.x * 2.3 + 1.1);
  float f = q.x * .95 + q.y * .62;
  float light = fold(fract(f * 1.15 + .12), 7., 2.3) * .82 + fold(fract(f * 1.9 - q.x * .35 + .55), 9., 3.2) * .3;
  light *= mix(.55, 1., smoothstep(-.2, .7, sin(p.y * 1.9 + p.x * 1.3 + .3) * .5 + .5));
  vec3 c = vec3(.1 + .36 * light, blend(main_, accent, smoothstep(.3, 1.7, p.y * .8 + p.x * .35)) * (.4 + .9 * smoothstep(0., .8, light)));
  c.x = min(c.x * (1. - .36 * dot(u - .5, u - .5)), .5);
  vec3 o = encode(rgb(fit(c)));
  // Film grain, which also hides the steps between dark shades.
  gl_FragColor = vec4(o + (noise(gl_FragCoord.xy) + noise(gl_FragCoord.xy + 71.7) - 1.) * 2.4 / 255., 1.);
}`;

const glow = {
  url: null, on: true, canvas: null, gl: null, uniform: null,
  made: new Map(), // cover address and size -> { image, tint }, for the last few songs

  /** Follows a song's cover. No cover, or one that can't be read, gives the normal background. */
  async follow(images) {
    const list = images || [], pick = this.on && ([...list].reverse().find(i => (i.width || 640) >= 64) || list[0]), url = pick ? pick.url : '';
    if (url === this.url) return;
    this.url = url;
    let look = null;
    try { if (url) look = await this.make(url); } catch (e) { /* no graphics support or no connection */ }
    if (url === this.url) this.show(look);
  },
  show(look) {
    const s = document.documentElement.style, set = { '--bg': look && 'url(' + look.image + ')', '--select': look && look.tint, '--tint': look && look.tint };
    for (const k in set) { if (set[k]) s.setProperty(k, set[k]); else s.removeProperty(k); }
    document.body.classList.toggle('tinted', !!look);
  },
  /** The picture depends on the screen's shape, so turning the phone needs a new one. */
  redraw() { const u = this.url; if (!u) return; this.url = null; this.follow([{ url: u }]); },

  async make(url) {
    const scale = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale), key = url + w + 'x' + h;
    if (this.made.has(key)) return this.made.get(key);
    const colours = palette(await loadImage(url, true));
    const blob = await this.paint(colours, w, h), image = URL.createObjectURL(blob);
    await loadImage(image); // ready before it is shown, so the change can fade
    const look = { image, tint: css(.42, colours.main, .8) };
    this.made.set(key, look);
    if (this.made.size > 5) { const [old, l] = this.made.entries().next().value; this.made.delete(old); setTimeout(() => URL.revokeObjectURL(l.image), 3000); }
    return look;
  },
  start() {
    if (this.gl && !this.gl.isContextLost()) return this.gl;
    this.canvas = document.createElement('canvas');
    const g = this.gl = this.canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!g) throw Error('No WebGL');
    const p = g.createProgram();
    for (const [type, text] of [[g.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'], [g.FRAGMENT_SHADER, GLOW_SHADER]]) {
      const s = g.createShader(type);
      g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s);
    }
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) { this.gl = null; throw Error('Shader failed'); }
    g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const at = g.getAttribLocation(p, 'a');
    g.enableVertexAttribArray(at);
    g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
    this.uniform = n => g.getUniformLocation(p, n);
    return g;
  },
  paint(c, w, h) {
    const g = this.start();
    this.canvas.width = w; this.canvas.height = h;
    g.viewport(0, 0, w, h);
    g.uniform2f(this.uniform('size'), w, h); g.uniform2f(this.uniform('main_'), ...c.main); g.uniform2f(this.uniform('accent'), ...c.accent);
    g.drawArrays(g.TRIANGLES, 0, 3);
    return new Promise((ok, no) => this.canvas.toBlob(b => b ? ok(b) : no(Error('No picture')), 'image/png'));
  },
};
const loadImage = (url, shared) => new Promise((ok, no) => {
  const i = new Image();
  if (shared) i.crossOrigin = 'anonymous';
  i.onload = () => ok(i); i.onerror = () => no(Error('No image'));
  i.src = url;
});

// ---------- colours from a cover ----------
function toLab(r, g, b) {
  [r, g, b] = [r, g, b].map(c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function css(L, [a, b], k) {
  const l = (L + .3963377774 * a * k + .2158037573 * b * k) ** 3, m = (L - .1055613458 * a * k - .0638541728 * b * k) ** 3, s = (L - .0894841775 * a * k - 1.291485548 * b * k) ** 3;
  return 'rgb(' + [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]
    .map(x => { x = Math.min(1, Math.max(0, x)); return Math.round(255 * (x <= .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055)); }).join() + ')';
}
/** The two colours that say most about a cover: strong and common ones win, and the second must differ from the first. */
function palette(img) {
  const N = 48, c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, N, N);
  const d = x.getImageData(0, 0, N, N).data, px = [];
  for (let i = 0; i < d.length; i += 4) px.push(toLab(d[i], d[i + 1], d[i + 2]));
  const gap = (p, q) => (p[0] - q[0]) ** 2 * .6 + (p[1] - q[1]) ** 2 * 3 + (p[2] - q[2]) ** 2 * 3;
  let groups = [px[0]], share;
  while (groups.length < 7) groups.push(px.reduce((best, p) => { const e = Math.min(...groups.map(q => gap(p, q))); return e > best[0] ? [e, p] : best; }, [-1])[1]);
  for (let round = 0; round < 8; round++) {
    const sum = groups.map(() => [0, 0, 0, 0]);
    for (const p of px) {
      let near = 0, least = 9;
      groups.forEach((q, i) => { const e = gap(p, q); if (e < least) { least = e; near = i; } });
      const t = sum[near]; t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; t[3]++;
    }
    groups = sum.map((t, i) => t[3] ? [t[0] / t[3], t[1] / t[3], t[2] / t[3]] : groups[i]);
    share = sum.map(t => t[3] / px.length);
  }
  const strength = q => Math.hypot(q[1], q[2]), apart = (p, q) => Math.hypot(p[1] - q[1], p[2] - q[2]);
  const score = groups.map((q, i) => share[i] ** .5 * (strength(q) + .004) * (.35 + q[0]));
  const first = groups[score.indexOf(Math.max(...score))];
  if (strength(first) < .035) return { main: [-.004, -.012], accent: [.004, .006] }; // black and white: silver
  const rank = groups.map((q, i) => score[i] ** .5 * apart(q, first));
  let second = groups[rank.indexOf(Math.max(...rank))];
  const main = rich(first, .11, .17);
  if (strength(second) < .04 || apart(second, first) < .05) {
    const hue = Math.atan2(main[1], main[0]) - .6, k = Math.hypot(...main);
    second = [0, Math.cos(hue) * k, Math.sin(hue) * k];
  }
  return { main, accent: rich(second, .1, .165) };
}
/** Keeps a colour's hue but gives it a steady strength. Dark yellow looks like mud, so yellows lean towards ember. */
function rich([, a, b], low, high) {
  const k = Math.min(high, Math.max(low, Math.hypot(a, b)));
  let hue = Math.atan2(b, a) * 180 / Math.PI;
  if (hue > 36 && hue < 118) hue = 36 + (hue - 36) * .14;
  return [k * Math.cos(hue * Math.PI / 180), k * Math.sin(hue * Math.PI / 180)];
}
let turning, drawnWidth = innerWidth;
window.addEventListener('resize', () => {
  clearTimeout(turning);
  if (innerWidth === drawnWidth) return; // the keyboard only changes the height
  turning = setTimeout(() => { drawnWidth = innerWidth; glow.redraw(); }, 250);
});
