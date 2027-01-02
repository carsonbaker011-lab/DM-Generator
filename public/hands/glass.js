// WebGL2 renderer: the camera picture, with thin 3D panes of glass in front of it.
// Each pane is a rounded polygon sheet with real thickness and polished round edges.
// It bends the picture behind it and mirrors a few virtual studio lights.
import { view, project, add, qrot, hull } from './math.js';

const RING = [-1, -0.9, -0.68, -0.36, 0, 0.36, 0.68, 0.9, 1].map((t) => t * Math.PI / 2);

// Rounded outline of a convex counter-clockwise polygon (also 1 or 2 points).
export function outline(pts, r, steps = 7) {
  const n = pts.length, out = [];
  const ang = pts.map((a, i) => { const b = pts[(i + 1) % n]; return Math.atan2(-(b.x - a.x), b.y - a.y); });
  for (let i = 0; i < n; i++) {
    const from = n > 1 ? ang[(i + n - 1) % n] : 0;
    let sweep = n > 1 ? ang[i] - from : Math.PI * 2;
    while (sweep < 0) sweep += Math.PI * 2;
    const s = n > 1 ? steps : steps * 4;
    for (let k = 0; k <= s; k++) {
      const a = from + sweep * k / s, nx = Math.cos(a), ny = Math.sin(a);
      out.push({ x: pts[i].x + nx * r, y: pts[i].y + ny * r, nx, ny });
    }
  }
  return out;
}

const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
uniform vec3 uPos; uniform vec4 uRot; uniform float uScale, uSize; uniform vec3 uView;
out vec3 P, N, F; out vec2 L;
vec3 rot(vec3 v){ vec3 t=2.*cross(uRot.xyz,v); return v+uRot.w*t+cross(uRot.xyz,t); }
void main(){
  P=rot(aP*uScale)+uPos; N=rot(aN); F=rot(vec3(0,0,1)); L=aP.xy/uSize;
  float w=(uView.z-P.z)/uView.z;
  gl_Position=vec4(P.xy*2./uView.xy, -P.z/uView.z*.5*w, w);
}`;

const ENV = `
// Studio: a big soft window, a strip light, a low fill and a dim room.
float box(vec2 p, vec2 c, vec2 s, float e){ vec2 q=abs(p-c)-s; return smoothstep(e,-e,max(q.x,q.y)); }
vec3 env(vec3 d){
  float f=max(d.z,0.);
  vec2 q=d.xy/(.35+abs(d.z));
  vec3 c=mix(vec3(.30,.32,.36),vec3(.78,.84,.90),smoothstep(-.7,.9,d.y));
  float pane=box(q,vec2(-.62,.66),vec2(.30,.34),.05);
  pane*=1.-.55*box(q,vec2(-.62,.66),vec2(.018,.5),.012);
  c+=f*(pane*vec3(6.2,6.0,5.7)+box(q,vec2(.72,.10),vec2(.07,.75),.05)*vec3(3.6,4.1,4.8)
    +box(q,vec2(.1,-.95),vec2(.6,.10),.10)*vec3(2.2,1.9,1.6));
  return c;
}`;

const FS = `#version 300 es
precision highp float;
in vec3 P, N, F; in vec2 L; out vec4 o;
uniform sampler2D uTex; uniform vec4 uMap; uniform vec3 uView;
uniform float uThick, uAlpha, uFlash, uGlow, uBead; uniform int uBack; uniform vec4 uRot;
${ENV}
vec3 rot(vec3 v){ vec3 t=2.*cross(uRot.xyz,v); return v+uRot.w*t+cross(uRot.xyz,t); }
vec3 tex(vec2 s){ return texture(uTex, s*uMap.xy+uMap.zw).rgb; }
void main(){
  float k=uView.z/(uView.z-P.z);
  vec2 s=vec2(uView.x*.5+P.x*k, uView.y*.5-P.y*k);
  vec3 V=normalize(vec3(0,0,uView.z)-P), n=normalize(N);
  float rim=uBead>.5 ? 0. : 1.-smoothstep(.55,.995,abs(dot(n,normalize(F))));
  if(uBack==1){
    // Far side seen through the glass: only its edge catches light.
    vec3 m=normalize(-n); float fr=pow(1.-clamp(dot(m,V),0.,1.),3.);
    vec3 c=env(reflect(-V,m))*(.05+.3*fr)*rim+rim*vec3(.06,.10,.10);
    o=vec4(c*uAlpha,0.); return;
  }
  // Real sheets are never perfectly flat; the slight bow makes reflections travel.
  vec3 b=normalize(n+rot(vec3(L*.085,0.))*(1.-rim)*(1.-uBead));
  float nv=clamp(dot(b,V),0.,1.);
  vec3 T=refract(-V,b,1./1.5)+V;
  float reach=uBead>.5 ? uThick*1.3 : mix(uThick*5.,uThick*6.,rim);
  vec2 off=vec2(T.x,-T.y)*reach;
  vec3 c=vec3(tex(s+off*.93).r, tex(s+off).g, tex(s+off*1.08).b);
  c*=mix(vec3(.97,.985,.985), vec3(.82,.95,.94), rim*.8);   // glass is greener through its edge
  float F0=.075+.925*pow(1.-nv,5.);
  vec3 R=reflect(-V,b);
  c=mix(c,env(R),clamp(F0*(1.+.35*rim),0.,1.));
  // Edge light: bright toward the window, softer on the far side, always legible.
  float lit=dot(n,normalize(vec3(-.55,.8,.25)));
  c+=rim*(.10+.75*pow(max(lit,0.),2.)+.35*pow(max(-lit,0.),3.));
  c+=smoothstep(.45,.05,nv)*rim*.45;
  // Broad sheen that slides across the face as the pane turns.
  float g=dot(L,normalize(vec2(1.,-.55)))+R.x*1.5-R.y*.9;
  c+=(1.-rim)*(1.-uBead)*(.035+.17*exp(-pow((g+.12)/.17,2.))+.09*exp(-pow((g-.28)/.06,2.)));
  c+=uBead*(.10+.55*pow(1.-nv,2.)+.5*pow(max(lit,0.),10.));
  vec3 iri=.5+.5*cos(6.283*(nv*1.6+L.x*.35+vec3(0,.33,.67)));
  c+=(iri-.5)*(.025+.13*rim);
  float sw=dot(L,normalize(vec2(1,.5)));
  c+=uFlash*(.55*exp(-pow((sw-(1.-uFlash)*2.6+1.1)/.13,2.))*(1.-uBead)+.35*rim);
  c+=uGlow*(vec3(1.,.95,.85)*(.25+.75*pow(1.-nv,1.2)));
  o=vec4(mix(tex(s),c,uAlpha),1.);
}`;

const VS_FLAT = `#version 300 es
layout(location=0) in vec2 a; uniform vec4 uBox; uniform vec3 uView; out vec2 p;
void main(){ p=mix(uBox.xy,uBox.zw,a); vec2 c=p/uView.xy*2.-1.; gl_Position=vec4(c.x,-c.y,0,1); }`;
const FS_IMG = `#version 300 es
precision highp float; in vec2 p; out vec4 o; uniform sampler2D uTex; uniform vec4 uMap;
void main(){ o=vec4(texture(uTex,p*uMap.xy+uMap.zw).rgb,1.); }`;
const FS_SHADOW = `#version 300 es
precision highp float; in vec2 p; out vec4 o; uniform vec2 uV[10]; uniform int uN; uniform float uR, uAlpha;
void main(){
  float d=1e9; bool inside=uN>2; float side=0.;
  for(int i=0;i<uN;i++){ vec2 A=uV[i],e=uV[(i+1)%uN]-A,w=p-A;
    d=min(d,length(w-e*clamp(dot(w,e)/max(dot(e,e),1e-4),0.,1.)));
    float c=e.x*w.y-e.y*w.x; if(i==0) side=c; if(c*side<0.) inside=false; }
  float q=(inside?-d:d)-uR;
  o=vec4(0,0,0,uAlpha*.20*smoothstep(20.,-14.,q));
}`;

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('webgl2');
  const program = (vs, fs) => {
    const pr = gl.createProgram(), u = {};
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(pr, s);
    }
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    for (let i = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i--;) {
      const n = gl.getActiveUniform(pr, i).name.replace('[0]', '');
      u[n] = gl.getUniformLocation(pr, n);
    }
    return { pr, u };
  };
  const texture = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.MIRRORED_REPEAT);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    return t;
  };
  const img = program(VS_FLAT, FS_IMG), shade = program(VS_FLAT, FS_SHADOW), glass = program(VS, FS);
  const srcTex = texture(), sceneTex = texture();

  const quadVao = gl.createVertexArray();
  gl.bindVertexArray(quadVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function newMesh() {
    const m = { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer(), count: 0, loop: 0 };
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    return m;
  }
  // Rings from the back face, over a polished bevel, to the front face; then two caps.
  // The bevel is wider than it is deep, so thin glass still has an edge that shows.
  function fill(m, pts, r, thick) {
    const loop = outline(pts, r), M = loop.length, e = Math.min(thick * 1.15, r), R = RING.length;
    const v = new Float32Array((M * R + 2) * 6);
    let i = 0, cx = 0, cy = 0;
    for (const p of pts) { cx += p.x / pts.length; cy += p.y / pts.length; }
    for (const a of RING) {
      const c = Math.cos(a), s = Math.sin(a), d = e * (c - 1);
      for (const q of loop) { v[i++] = q.x + q.nx * d; v[i++] = q.y + q.ny * d; v[i++] = s * thick / 2; v[i++] = q.nx * c; v[i++] = q.ny * c; v[i++] = s; }
    }
    v.set([cx, cy, -thick / 2, 0, 0, -1, cx, cy, thick / 2, 0, 0, 1], i);
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW);
    if (m.loop !== M) {
      const ix = [];
      for (let k = 0; k < M; k++) {
        const n = (k + 1) % M;
        for (let a = 0; a < R - 1; a++) ix.push(a * M + k, a * M + n, (a + 1) * M + k, (a + 1) * M + k, a * M + n, (a + 1) * M + n);
        ix.push(M * R, n, k, M * R + 1, (R - 1) * M + k, (R - 1) * M + n);
      }
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.DYNAMIC_DRAW);
      m.loop = M; m.count = ix.length;
    }
  }
  const sphere = newMesh();
  fill(sphere, [{ x: 0, y: 0 }], 1, 2);
  const meshes = new Map(); // pane key -> mesh

  let srcMap = [1, 1, 0, 0], sceneMap, dpr = 1;
  const verts = new Float32Array(20);

  function copy(x0 = 0, y0 = 0, x1 = view.W, y1 = view.H) {
    const a = Math.max(0, Math.floor(x0 * dpr)), b = Math.min(canvas.width, Math.ceil(x1 * dpr));
    const c = Math.max(0, Math.floor((view.H - y1) * dpr)), d = Math.min(canvas.height, Math.ceil((view.H - y0) * dpr));
    if (b <= a || d <= c) return;
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, a, c, a, c, b - a, d - c);
  }
  function body(s, mesh, size) {
    const u = glass.u;
    gl.bindVertexArray(mesh.vao);
    gl.uniform3fv(u.uPos, s.pos); gl.uniform4fv(u.uRot, s.rot || [0, 0, 0, 1]);
    gl.uniform1f(u.uScale, s.scale || 1); gl.uniform1f(u.uSize, size);
    gl.uniform1f(u.uThick, s.thick); gl.uniform1f(u.uAlpha, s.alpha ?? 1);
    gl.uniform1f(u.uFlash, s.flash || 0); gl.uniform1f(u.uGlow, s.glow || 0); gl.uniform1f(u.uBead, s.bead ? 1 : 0);
  }
  function useGlass() {
    gl.useProgram(glass.pr);
    gl.uniform3f(glass.u.uView, view.W, view.H, view.D);
    gl.uniform4fv(glass.u.uMap, sceneMap);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
  }

  function pane(s, layered) {
    let m = meshes.get(s.key);
    if (!m) meshes.set(s.key, m = newMesh());
    if (m.local !== s.local || m.r !== s.r) { fill(m, s.local, s.r, s.thick); m.local = s.local; m.r = s.r; }
    m.used = true;
    const flat = hull(s.local.map((q) => project(add(s.pos, qrot(s.rot, [q.x * (s.scale || 1), q.y * (s.scale || 1), 0])))));
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, size = 1;
    flat.forEach(({ x, y }, i) => { verts[i * 2] = x + 3; verts[i * 2 + 1] = y + 11; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    for (const q of s.local) size = Math.max(size, Math.hypot(q.x, q.y) + s.r);

    const pad = s.r + 36;
    gl.bindVertexArray(quadVao);
    gl.useProgram(shade.pr);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.uniform3f(shade.u.uView, view.W, view.H, view.D);
    gl.uniform4f(shade.u.uBox, x0 - pad, y0 - pad, x1 + pad, y1 + pad);
    gl.uniform2fv(shade.u.uV, verts); gl.uniform1i(shade.u.uN, flat.length);
    gl.uniform1f(shade.u.uR, s.r); gl.uniform1f(shade.u.uAlpha, s.alpha ?? 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    useGlass(); body(s, m, size);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT); gl.uniform1i(glass.u.uBack, 1);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
    // Re-read the screen so this pane bends everything already behind it.
    if (layered) copy(x0 - pad - 30, y0 - pad - 30, x1 + pad + 30, y1 + pad + 30);
    gl.cullFace(gl.BACK); gl.uniform1i(glass.u.uBack, 0);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.CULL_FACE);
  }

  return {
    resize(ratio) {
      dpr = ratio;
      canvas.width = Math.round(view.W * dpr); canvas.height = Math.round(view.H * dpr);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      sceneMap = [1 / view.W, -1 / view.H, 0, 1];
    },
    // fit: {s, ox, oy, w, h, mirror} places the source image on screen.
    upload(source, fit) {
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      const sx = 1 / (fit.w * fit.s), sy = 1 / (fit.h * fit.s);
      srcMap = fit.mirror ? [-sx, sy, 1 + fit.ox * sx, -fit.oy * sy] : [sx, sy, -fit.ox * sx, -fit.oy * sy];
    },
    // Panes: {key, local, r, thick, pos, rot, alpha, flash, scale}, back to front.
    // Beads: {pos, r, alpha, glow}. layered: panes also show the panes behind them.
    draw(panes, beads, layered = true) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(quadVao);
      gl.useProgram(img.pr);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.uniform4f(img.u.uBox, 0, 0, view.W, view.H);
      gl.uniform3f(img.u.uView, view.W, view.H, view.D);
      gl.uniform4fv(img.u.uMap, srcMap);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      copy();
      for (const m of meshes.values()) m.used = false;
      for (const s of panes) pane(s, layered);
      if (beads.length) {
        if (panes.length) copy();
        useGlass(); gl.uniform1i(glass.u.uBack, 0);
        gl.enable(gl.CULL_FACE);
        for (const b of beads) { body({ ...b, bead: true, scale: b.r, thick: b.r }, sphere, 1); gl.drawElements(gl.TRIANGLES, sphere.count, gl.UNSIGNED_SHORT, 0); }
        gl.disable(gl.CULL_FACE);
      }
      for (const [k, m] of meshes) if (!m.used) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); meshes.delete(k); }
    },
  };
}
