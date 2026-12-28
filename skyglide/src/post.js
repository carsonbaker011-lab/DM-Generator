import * as THREE from 'three';
import { COMMON } from './shaders.js';
const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.Camera();
// See-through effects (smoke, trails, propeller blur, nav lights) are drawn after the water, testing against the scene depth by hand.
const FX = { fxD: { value: null }, fxP: { value: new THREE.Vector2() } };
export function fx(mat) { mat.depthTest = false; mat.depthWrite = false; mat.onBeforeCompile = s => { Object.assign(s.uniforms, FX); s.fragmentShader = s.fragmentShader.replace(/void main\(\)\s*\{/, 'uniform highp sampler2D fxD; uniform vec2 fxP; void main(){ if(texture2D(fxD,gl_FragCoord.xy*fxP).r<gl_FragCoord.z) discard;'); }; return mat; }
export const fxLayer = o => { o.traverse(c => c.layers.set(1)); return o; };
export function pass(r, mat, target) { quad.material = mat; r.setRenderTarget(target); r.render(qs, qc); }
const fsm = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false });

// Fullscreen composite: sky, refractive water with caustics and screen-space reflections, mist and aerial haze.
const COMPOSITE = COMMON + /* glsl */`
varying vec2 vUv; uniform sampler2D tCol,tWaterN,tNoise; uniform highp sampler2D tDepth; uniform mat4 invVP, VP; uniform vec3 cam; uniform vec2 px;
uniform vec3 absorb, scatter, fogSun; uniform float fogD, fogH, mist, mistTop, waveAmp, foamK, deepK, near, far, causticK;
vec3 worldAt(vec2 uv,float d){ vec4 p=invVP*vec4(uv*2.-1.,d*2.-1.,1.); return p.xyz/p.w; }
float caustic(vec2 p){ float t=uTime*.045; vec2 a=texture2D(tWaterN,p*.085+vec2(t,t*.6)).xy,b=texture2D(tWaterN,p*.11-vec2(t*.8,t*.3)+a*.12).xy; float c=1.-abs(a.x+b.y-1.)*3.2; return pow(clamp(c,0.,1.),5.); }
vec3 waves(vec2 p,float dist){
  float t=uTime; vec3 n=vec3(0.); float k1=1./(1.+dist*.012),k2=1./(1.+dist*.0022);
  n.xy+=(texture2D(tWaterN,p*.045+vec2(t*.011,t*.017)).xy-.5)*k1; n.xy+=(texture2D(tWaterN,p*.12-vec2(t*.021,t*.012)).xy-.5)*k1*.8;
  n.xy+=(texture2D(tWaterN,p*.0095+vec2(-t*.0035,t*.004)).xy-.5)*k2*1.1; n.xy+=(texture2D(tWaterN,p*.0021+vec2(t*.0006,-t*.0009)).xy-.5)*.55;
  return normalize(vec3(n.x*waveAmp,1.,n.y*waveAmp)); }
vec3 sky(vec3 d){
  vec3 c=skyTex(d,0.); float s=dot(d,sunDir); if(night<.5) c=c/(1.+.10*max(c.r,c.b));
  if(night<.5){ c+=sunCol*(smoothstep(.99993,.99997,s)*60.+pow(max(s,0.),900.)*1.6); }
  else {
    float hz=smoothstep(.02,.35,d.y); vec3 g=floor(d*210.),f=fract(d*210.)-.5; float h=h13(g); c+=vec3(.75,.85,1.)*smoothstep(.12,.0,length(f))*step(.9965,h)*hz*(.35+.6*fract(h*917.))*(.75+.25*sin(uTime*3.+h*900.));
    float m=smoothstep(.99982,.99986,s); vec3 q=normalize(cross(sunDir,vec3(0,1,0))),w=cross(q,sunDir); vec2 mp=vec2(dot(d,q),dot(d,w))*34.; float cr=texture2D(tNoise,mp*.35+.3).g; c=mix(c,vec3(1.5,1.42,1.25)*(.55+.75*cr),m); c+=vec3(.25,.30,.42)*(pow(max(s,0.),420.)*.9+pow(max(s,0.),30.)*.10);
  } return c; }
vec3 haze(vec3 rd){ vec3 d=normalize(vec3(rd.x,max(rd.y,.025),rd.z)); vec3 h=skyTex(d,5.); h=h/(1.+.35*max(h.r,h.b)); return h+fogSun*pow(max(dot(rd,sunDir),0.),8.); }
vec3 applyFog(vec3 c,vec3 ro,vec3 rd,float dist){
  float t=min(dist,60000.); float b=fogH; float ry=abs(rd.y)<1e-4?1e-4:rd.y; float od=fogD*exp(-ro.y*b)*(1.-exp(clamp(-t*ry*b,-40.,20.)))/(ry*b); 
  if(mist>0.&&dist<30000.){ vec3 P=ro+rd*dist; float n=texture2D(tNoise,P.xz*.00035+vec2(uTime*.0009,0.)).r*.65+texture2D(tNoise,P.xz*.0017-vec2(uTime*.002,0.)).r*.35; float lay=exp(-max(P.y,0.)/mistTop)*smoothstep(.30,.75,n); od+=mist*lay*min(dist,2600.)*smoothstep(40.,500.,dist)/(1.+max(ro.y-mistTop,0.)*.0022); }
  float f=1.-exp(-max(od,0.)); return mix(c,haze(rd),clamp(f,0.,1.)); }
vec4 ssr(vec3 P,vec3 R,float dist){
  float st=.8+dist*.018, t=st; for(int i=0;i<SSR_STEPS;i++){ vec3 q=P+R*t; vec4 c=VP*vec4(q,1.); if(c.w<=0.) break; vec3 n=c.xyz/c.w; vec2 uv=n.xy*.5+.5; if(uv.x<0.||uv.x>1.||uv.y>1.||uv.y<0.) break;
    float d=texture2D(tDepth,uv).r; if(d<1.){ vec3 w=worldAt(uv,d); float a=length(w-cam),b=length(q-cam); if(b>a&&b-a<st*2.6+2.&&w.y>-.05){ vec2 e=smoothstep(vec2(0.),vec2(.12),uv)*smoothstep(vec2(1.),vec2(.88),uv); return vec4(texture2D(tCol,uv).rgb,e.x*e.y); } }
    t+=st; st*=1.32; } return vec4(0.); }
void main(){
  float d=texture2D(tDepth,vUv).r; vec3 P=worldAt(vUv,d); vec3 rd=normalize(worldAt(vUv,.5)-cam); bool isSky=d>=1.; float dist=isSky?1e6:length(P-cam); vec3 col;
  float tw=rd.y<-1e-5?cam.y/-rd.y:1e9;
  if(tw<dist){
    vec3 W=cam+rd*tw; vec3 n=waves(W.xz,tw); float vis=clamp((dist-tw)*-rd.y,0.,60.);
    vec2 off=n.xz*vec2(1.,-1.)*min(vis,3.)*.11/(1.+tw*.045); vec2 u2=vUv+off; float d2=texture2D(tDepth,u2).r; float ds2=d2>=1.?1e6:length(worldAt(u2,d2)-cam); if(ds2<tw+.02){u2=vUv;ds2=dist;d2=d;}
    vec3 under; float L; if(d2>=1.||tw>14000.){ under=vec3(0.); L=400.; } else { under=texture2D(tCol,u2).rgb; L=ds2-tw; vec3 B=cam+rd*ds2; float dep=max(-B.y,0.); under*=1.+causticK*caustic(B.xz+sunDir.xz*dep)*exp(-dep*.16)*smoothstep(0.,.5,dep)/(1.+tw*.004); }
    float dv=min(L,(ds2>=1e5?400.:(ds2-tw)))*mix(1.,-rd.y,.35); vec3 T=exp(-absorb*dv*deepK); vec3 lit=scatter*(sunCol*max(sunDir.y,.0)*.5+ambUp); col=under*T+lit*(1.-T);
    vec3 R=reflect(rd,n); R.y=abs(R.y)+.004; float F=.02+.98*pow(1.-max(dot(-rd,n),0.),5.); F=mix(F,min(F,.62),smoothstep(300.,4000.,tw));
    vec3 rf=skyTex(normalize(R),clamp(1.+tw*.0009,0.,4.)); 
    #if SSR_STEPS>0
    vec4 s=ssr(W+vec3(0.,.02,0.),normalize(mix(R,reflect(rd,vec3(0.,1.,0.)),.55)),tw); rf=mix(rf,s.rgb,s.a);
    #endif
    float ro=mix(260.,60.,smoothstep(30.,3000.,tw)); vec3 H=normalize(sunDir-rd); float sp=pow(max(dot(n,H),0.),ro*4.)*ro*.055; col=mix(col,rf,F)+sunCol*sp*(night>.5?.5:1.)*smoothstep(-.02,.1,sunDir.y);
    // shoreline and reef foam
    float vd=vis*1.; if(foamK>0.&&d2<1.){ float nn=texture2D(tNoise,W.xz*.031+vec2(uTime*.006,-uTime*.004)).g, n2=texture2D(tNoise,W.xz*.13-vec2(uTime*.01,0.)).b; float sw=.5+.5*sin(vd*2.4+uTime*.9+nn*5.); float fo=smoothstep(1.25,.0,vd)*smoothstep(.50,.78,nn*.55+n2*.45+sw*.22+.22*smoothstep(.5,.0,vd)); col=mix(col,(sunCol*max(sunDir.y,.15)+ambUp)*.72,clamp(fo*foamK,0.,.92)/(1.+tw*.0002)); col=mix(col,isSky?col:texture2D(tCol,vUv).rgb,smoothstep(.10,.0,vd)*.8); }
    else if(d2<1.) col=mix(col,texture2D(tCol,vUv).rgb,smoothstep(.16,.0,vd));
    dist=tw; isSky=false;
  } else if(isSky) col=sky(rd); else col=texture2D(tCol,vUv).rgb;
  if(!isSky) col=applyFog(col,cam,rd,dist); else if(rd.y<.25) col=mix(col,haze(rd),(1.-smoothstep(-.01,.10,rd.y))*.55);
  gl_FragColor=vec4(min(col,vec3(60.)),1.);
}`;
const AO = COMMON + /* glsl */`varying vec2 vUv; uniform highp sampler2D tDepth; uniform mat4 invVP; uniform vec3 cam; uniform vec2 px; uniform float proj;
vec3 W(vec2 u){vec4 p=invVP*vec4(u*2.-1.,texture2D(tDepth,u).r*2.-1.,1.);return p.xyz/p.w;}
void main(){ float d=texture2D(tDepth,vUv).r; if(d>=1.){gl_FragColor=vec4(1.);return;} vec3 P=W(vUv); float z=length(P-cam); if(z>420.){gl_FragColor=vec4(1.);return;}
 vec3 a=W(vUv+vec2(px.x,0.))-P,b=P-W(vUv-vec2(px.x,0.)),c=W(vUv+vec2(0.,px.y))-P,e=P-W(vUv-vec2(0.,px.y)); vec3 N=normalize(cross(dot(a,a)<dot(b,b)?a:b,dot(c,c)<dot(e,e)?c:e));
 float r=1.7+z*.012, R=min(r*proj/z,.12), o=0., j=dither(gl_FragCoord.xy)*6.2831; for(int i=0;i<10;i++){ float f=(float(i)+.5)/10.; float g=j+float(i)*2.399963; vec3 v=W(vUv+vec2(cos(g)*px.x/px.y,sin(g))*R*f)-P; float l=dot(v,v); o+=max(dot(v,N)/sqrt(l+1e-4)-.12,0.)*smoothstep(r*r*2.5,0.,l); }
 gl_FragColor=vec4(vec3(mix(clamp(1.-o*.21,.25,1.),1.,smoothstep(250.,420.,z))),1.); }`;
const FINAL = COMMON + /* glsl */`varying vec2 vUv; uniform sampler2D tCol,tBloom,tRays; uniform vec2 px; uniform vec3 lift,gain,raysCol; uniform float exposure,bloomK,sat,fade,contrast;
vec3 agx(vec3 v){ const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); v=m*v; v=clamp(log2(max(v,1e-10)),-12.47393,4.026069); v=(v+12.47393)/16.5; vec3 x2=v*v,x4=x2*x2; return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; }
vec3 agxi(vec3 v){ const mat3 m=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return m*v; }
void main(){ vec2 c=vUv-.5; float r2=dot(c,c); vec2 ca=c*r2*.006; vec3 col=vec3(texture2D(tCol,vUv-ca).r,texture2D(tCol,vUv).g,texture2D(tCol,vUv+ca).b);
 // light sharpening keeps dynamic resolution crisp
 vec3 bl=(texture2D(tCol,vUv+vec2(px.x,0.)).rgb+texture2D(tCol,vUv-vec2(px.x,0.)).rgb+texture2D(tCol,vUv+vec2(0.,px.y)).rgb+texture2D(tCol,vUv-vec2(0.,px.y)).rgb)*.25; vec3 sh=col-bl; col+=clamp(sh*.35,-.25*col-.01,.25*col+.01);
 col=mix(col,texture2D(tBloom,vUv).rgb,bloomK); col+=texture2D(tRays,vUv).rgb*raysCol; col*=exposure*(1.-r2*.75); 
 col=agx(col); vec3 lw=vec3(.2126,.7152,.0722); col=pow(max(col,0.),vec3(contrast)); col=col*gain+lift*(1.-col); float l=dot(col,lw); col=l+sat*(col-l); col=clamp(agxi(col),0.,1.);
 col+=(h12(gl_FragCoord.xy+fract(uTime)*vec2(91.,47.))-.5)*.018; gl_FragColor=vec4(col*fade,1.); }`;
const DOWN = `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){vec3 c=texture2D(t,vUv+o*px).rgb; return first>.5?c/(1.+.12*max(c.r,max(c.g,c.b))):c;}
void main(){ vec3 c=s(vec2(0.))*.125+(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.125+(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625+(s(vec2(-2.,-2.))+s(vec2(2.,-2.))+s(vec2(-2.,2.))+s(vec2(2.,2.)))*.03125; gl_FragColor=vec4(c,1.); }`;
const UP = `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*2.; c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(c/16.,k); }`;
// volumetric sunbeams: sky light smeared away from the sun, blocked by trees, roofs and mountains
const RAYS = `varying vec2 vUv; uniform sampler2D tCol; uniform highp sampler2D tDepth; uniform vec2 sun; uniform float aspect; float dz(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){ vec2 dl=(sun-vUv)/36.*.92; vec2 u=vUv+dl*dz(gl_FragCoord.xy); vec3 a=vec3(0.); float w=1.; for(int i=0;i<36;i++){ if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ float s=step(1.,texture2D(tDepth,u).r); vec2 q=(u-sun)*vec2(aspect,1.); a+=min(texture2D(tCol,u).rgb,vec3(6.))*s*w*exp(-dot(q,q)*7.);} w*=.965; u+=dl; } vec2 q=(vUv-sun)*vec2(aspect,1.); gl_FragColor=vec4(a/36.*exp(-dot(q,q)*1.1),1.); }`;

export class Post {
  constructor(r, shared, quality) {
    this.r = r; this.S = shared; const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.q = quality; const depth = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.scene = rt({ depthBuffer: true, depthTexture: depth, samples: quality.msaa }); this.comp = rt(); this.rays = rt(); this.ao = rt({ type: THREE.UnsignedByteType }); this.pre = rt();
    this.mips = Array.from({ length: 6 }, () => rt());
    const u = v => ({ value: v }), sh = shared;
    this.U = { ...sh, tCol: u(this.scene.texture), tDepth: u(depth), invVP: u(new THREE.Matrix4()), VP: u(new THREE.Matrix4()), cam: u(new THREE.Vector3()), px: u(new THREE.Vector2()), absorb: u(new THREE.Vector3()), scatter: u(new THREE.Vector3()), fogSun: u(new THREE.Vector3()),
      fogD: u(0), fogH: u(0), mist: u(0), mistTop: u(30), waveAmp: u(.3), foamK: u(0), deepK: u(1), near: u(1), far: u(1), causticK: u(1) };
    this.mComp = fsm(COMPOSITE, this.U, { SSR_STEPS: quality.ssr });
    this.mAO = fsm(AO, { ...sh, tDepth: this.U.tDepth, invVP: this.U.invVP, cam: this.U.cam, px: u(new THREE.Vector2()), proj: u(1) });
    this.mMul = fsm(`varying vec2 vUv; uniform sampler2D a,b; uniform vec2 px; void main(){ float o=0.; for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++) o+=texture2D(b,vUv+(vec2(x,y)-.5)*px).r; gl_FragColor=vec4(texture2D(a,vUv).rgb*(o/16.),1.); }`, { a: u(this.scene.texture), b: u(this.ao.texture), px: u(new THREE.Vector2()) });
    this.mDown = fsm(DOWN, { t: u(null), px: u(new THREE.Vector2()), first: u(0) });
    this.mUp = fsm(UP, { t: u(null), px: u(new THREE.Vector2()), k: u(.5) }); this.mUp.transparent = true;
    this.mRays = fsm(RAYS, { tCol: u(this.comp.texture), tDepth: u(depth), sun: u(new THREE.Vector2()), aspect: u(1) });
    this.F = { ...sh, tCol: u(this.comp.texture), tBloom: u(this.mips[0].texture), tRays: u(this.rays.texture), px: u(new THREE.Vector2()), lift: u(new THREE.Vector3()), gain: u(new THREE.Vector3(1, 1, 1)), raysCol: u(new THREE.Vector3()), exposure: u(1), bloomK: u(.06), sat: u(1.1), fade: u(1), contrast: u(1.05) };
    this.mFinal = fsm(FINAL, this.F);
  }
  size(w, h) {
    this.w = w; this.h = h; this.scene.setSize(w, h); this.comp.setSize(w, h); this.pre.setSize(w, h); this.rays.setSize(w >> 2, h >> 2); this.ao.setSize(w >> 1, h >> 1);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    this.U.px.value.set(1 / w, 1 / h); this.F.px.value.set(1 / w, 1 / h); this.mAO.uniforms.px.value.set(1 / w, 1 / h); this.mMul.uniforms.px.value.set(2 / w, 2 / h);
  }
  render(scene, cam, look) {
    const { r, U } = this; r.info.reset(); r.setRenderTarget(this.scene); r.clear(); r.render(scene, cam);
    U.VP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.invVP.value.copy(U.VP.value).invert(); cam.getWorldPosition(U.cam.value);
    const auto = r.autoClear; r.autoClear = false; r.info.autoReset = false; U.tCol.value = this.scene.texture;
    if (this.q.ao) { this.mAO.uniforms.proj.value = cam.projectionMatrix.elements[5] * .5; pass(r, this.mAO, this.ao); pass(r, this.mMul, this.pre); U.tCol.value = this.pre.texture; }
    pass(r, this.mComp, this.comp); FX.fxD.value = this.U.tDepth.value; FX.fxP.value.copy(U.px.value); const ac = r.autoClear, sa = r.shadowMap.autoUpdate, lm = cam.layers.mask; r.autoClear = r.shadowMap.autoUpdate = false; cam.layers.set(1); r.setRenderTarget(this.comp); r.render(scene, cam); cam.layers.mask = lm; r.autoClear = ac; r.shadowMap.autoUpdate = sa;
    let src = this.comp; for (let i = 0; i < this.mips.length; i++) { this.mDown.uniforms.t.value = src.texture; this.mDown.uniforms.px.value.set(1 / src.width, 1 / src.height); this.mDown.uniforms.first.value = i ? 0 : 1; pass(r, this.mDown, this.mips[i]); src = this.mips[i]; }
    for (let i = this.mips.length - 1; i > 0; i--) { this.mUp.uniforms.t.value = this.mips[i].texture; this.mUp.uniforms.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.mUp.uniforms.k.value = .55; pass(r, this.mUp, this.mips[i - 1]); }
    const s = this.S.sunDir.value.clone().multiplyScalar(5000).add(U.cam.value).applyMatrix4(U.VP.value), f = new THREE.Vector3(); cam.getWorldDirection(f); const face = Math.max(0, f.dot(this.S.sunDir.value));
    const vis = face * THREE.MathUtils.smoothstep(1.7 - Math.max(Math.abs(s.x), Math.abs(s.y)), 0, .7) * look.rays;
    if (vis > .001) { this.mRays.uniforms.sun.value.set(s.x * .5 + .5, s.y * .5 + .5); this.mRays.uniforms.aspect.value = this.w / this.h; pass(r, this.mRays, this.rays); }
    this.F.raysCol.value.setScalar(vis);
    pass(r, this.mFinal, null); r.autoClear = auto;
  }
  dispose() { [this.scene, this.comp, this.rays, this.ao, this.pre, ...this.mips].forEach(x => x.dispose()); }
}
