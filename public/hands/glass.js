// WebGL2 renderer: a camera (or canvas) image, with rounded convex polygons of
// glass that refract whatever is behind them. All positions are CSS pixels, y down.

export const MAX_V = 10;

const VS = `#version 300 es
in vec2 a; uniform vec4 uBox; uniform vec2 uRes; out vec2 p;
void main(){ p = mix(uBox.xy, uBox.zw, a); vec2 c = p/uRes*2.-1.; gl_Position = vec4(c.x,-c.y,0,1); }`;

const FS_IMG = `#version 300 es
precision highp float;
in vec2 p; out vec4 o; uniform sampler2D uTex; uniform vec4 uMap;
void main(){ o = vec4(texture(uTex, p*uMap.xy+uMap.zw).rgb,1.); }`;

const FS_GLASS = `#version 300 es
precision highp float;
in vec2 p; out vec4 o;
uniform sampler2D uTex; uniform vec4 uMap;
uniform vec2 uV[${MAX_V}]; uniform int uN;
uniform vec2 uC; uniform float uR, uBand, uAlpha, uWob, uTime, uFlash;
vec3 tex(vec2 q){ return texture(uTex, q*uMap.xy+uMap.zw).rgb; }
void main(){
  // Exact distance to the polygon. The surface normal points away from the nearest
  // edge, blended between edges so that corners bend light without a crease.
  float best=1e9; vec2 sum=vec2(0); float ws=0.; bool inside = uN>2;
  for(int i=0;i<uN;i++){
    vec2 A=uV[i], B=uV[(i+1)%uN], e=B-A, w=p-A;
    vec2 q=w-e*clamp(dot(w,e)/max(dot(e,e),1e-4),0.,1.);
    float l=length(q), k=pow(l*.1+.1,-6.);
    best=min(best,l); sum+=k*q/max(l,1e-3); ws+=k;
    if(e.x*w.y-e.y*w.x<0.) inside=false;
  }
  float len=best;
  vec2 n = sum/ws;
  if(inside) n=-n;
  float d=(inside?-len:len)-uR;
  vec2 rc=p-uC; float ang=atan(rc.y,rc.x);
  d += uWob*sin(ang*3.+uTime*22.)*smoothstep(0.,30.,length(rc));

  float aa=.75;
  float mask=smoothstep(aa,-aa,d);
  float shadow=.34*exp(-max(d-0.,0.)*.11)*(1.-mask);
  // soften shadow so that it sits below the shape
  shadow*=.55+.45*n.y;
  if(mask<=0.){ o=vec4(0,0,0,shadow*uAlpha); return; }

  float t=clamp(-d/uBand,0.,1.);       // 0 at the rim, 1 on the flat top
  float slope=pow(1.-t,2.4);           // dome profile
  vec2 bend=-n*slope*uBand*1.25 - rc*.05;
  vec3 c;
  c.r=tex(p+bend*.90).r; c.g=tex(p+bend).g; c.b=tex(p+bend*1.12).b;
  // a little frost so that the glass has body
  c=mix(c,(tex(p+bend+vec2(3,1))+tex(p+bend+vec2(-1,3))+tex(p+bend+vec2(-3,-1))+tex(p+bend+vec2(1,-3)))*.25,.5*t);
  c=mix(c,vec3(1),.07+.05*t);

  vec2 L=normalize(vec2(-.55,-.83));
  float nl=dot(n,L);
  float rim=smoothstep(2.6,.4,-d);
  float glow=pow(1.-t,3.);
  c*=1.-.28*glow*max(-nl,0.);                              // shaded side
  c+=glow*.30*max(nl,0.);                                  // lit side
  c+=rim*(.18+.85*pow(max(nl,0.),1.5)+.5*pow(max(-nl,0.),3.)); // bright edge
  float spec=exp(-pow((t-.34)/.10,2.))*pow(max(nl,0.),7.);
  c+=spec*.55;                                             // inner highlight
  vec3 iri=.5+.5*cos(6.283*(ang*.32+t*.9+vec3(0,.33,.67)));
  c+=(iri-.4)*glow*.16;                                    // faint rainbow at the rim
  float sweep=dot(rc,normalize(vec2(1,.6)));
  c+=uFlash*.6*exp(-pow((sweep-(1.-uFlash)*420.+160.)/38.,2.)) + uFlash*rim*.5;
  float a=mask+shadow*(1.-mask);
  o=vec4(c*mask,a)*uAlpha;
}`;

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('webgl2');

  const program = (fs) => {
    const pr = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(pr, s);
    }
    gl.bindAttribLocation(pr, 0, 'a');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const u = {};
    for (const n of ['uBox','uRes','uTex','uMap','uV','uN','uC','uR','uBand','uAlpha','uWob','uTime','uFlash'])
      u[n] = gl.getUniformLocation(pr, n);
    return { pr, u };
  };
  const texture = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.MIRRORED_REPEAT);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    return t;
  };

  const img = program(FS_IMG), glass = program(FS_GLASS);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0,1,0,0,1,1,1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const srcTex = texture(), sceneTex = texture(), fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);

  let W = 1, H = 1, srcMap = [1, 1, 0, 0];
  const verts = new Float32Array(MAX_V * 2);

  function image(tex, map) {
    gl.disable(gl.BLEND);
    gl.useProgram(img.pr);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform4f(img.u.uBox, 0, 0, W, H);
    gl.uniform2f(img.u.uRes, W, H);
    gl.uniform4fv(img.u.uMap, map);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function shapes(list, tex, map, time) {
    if (!list.length) return;
    const u = glass.u;
    gl.enable(gl.BLEND);
    gl.useProgram(glass.pr);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform2f(u.uRes, W, H);
    gl.uniform4fv(u.uMap, map);
    gl.uniform1f(u.uTime, time);
    for (const s of list) {
      const n = Math.min(s.pts.length, MAX_V);
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, cx = 0, cy = 0;
      for (let i = 0; i < n; i++) {
        const { x, y } = s.pts[i];
        verts[i*2] = x; verts[i*2+1] = y; cx += x / n; cy += y / n;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      // Distance from the centre to the closest edge limits how deep the bevel can go.
      let inner = n > 2 ? 1e9 : 0;
      for (let i = 0; n > 2 && i < n; i++) {
        const a = s.pts[i], b = s.pts[(i+1) % n], ex = b.x-a.x, ey = b.y-a.y;
        inner = Math.min(inner, Math.abs(ex*(cy-a.y) - ey*(cx-a.x)) / (Math.hypot(ex, ey) || 1));
      }
      const m = s.r + 36;
      gl.uniform4f(u.uBox, x0-m, y0-m, x1+m, y1+m);
      gl.uniform2fv(u.uV, verts);
      gl.uniform1i(u.uN, n);
      gl.uniform2f(u.uC, cx, cy);
      gl.uniform1f(u.uR, s.r);
      gl.uniform1f(u.uBand, s.r + Math.min(s.r * .8, inner));
      gl.uniform1f(u.uAlpha, s.alpha ?? 1);
      gl.uniform1f(u.uWob, s.wob || 0);
      gl.uniform1f(u.uFlash, s.flash || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  return {
    resize(w, h, dpr) {
      W = w; H = h;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    },
    // fit: {s, ox, oy, w, h, mirror} places the source image on screen.
    upload(source, fit) {
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      const sx = 1 / (fit.w * fit.s), sy = 1 / (fit.h * fit.s);
      srcMap = fit.mirror ? [-sx, sy, 1 + fit.ox * sx, -fit.oy * sy] : [sx, sy, -fit.ox * sx, -fit.oy * sy];
    },
    // `solid` shapes refract the image; `live` shapes also refract the solid ones.
    draw(solid, live, time) {
      const sceneMap = [1 / W, -1 / H, 0, 1];
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      image(srcTex, srcMap);
      shapes(solid, srcTex, srcMap, time);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      image(sceneTex, sceneMap);
      shapes(live, sceneTex, sceneMap, time);
    },
  };
}
