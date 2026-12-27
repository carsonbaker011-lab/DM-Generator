// Frame pipeline:
//  1 mirrored view for reflections     2 the solid scene (HDR + depth)
//  3 half-size: ambient occlusion + light shafts, then a depth-aware blur
//  4 composite: refractive water, caustics, wet stone, occlusion, mist
//  5 rain and steam                    6 bloom        7 lens and film finish
import * as THREE from 'three';
import { LIGHT_GLSL, lampUniforms, uni } from './util.js';

const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const COMMON = /* glsl */`varying vec2 vUv; uniform sampler2D tCol, tDepth; uniform mat4 uInvVP; uniform vec2 uRes, uNF;
  vec3 world(vec2 uv, float d){ vec4 p=uInvVP*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
  float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }`;

export class Pipeline {
  constructor(renderer, Q) {
    this.r = renderer; this.Q = Q;
    const H = THREE.HalfFloatType, rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: H, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.main = rt({ depthBuffer: true, samples: Q.msaa, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter;
    this.refl = rt({ depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.half = rt(); this.half2 = rt(); this.comp = rt();
    this.down = Array.from({ length: Q.bloom }, () => rt()); this.up = Array.from({ length: Q.bloom - 1 }, () => rt());
    this.vcam = new THREE.PerspectiveCamera(); this.mirrorVP = new THREE.Matrix4();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad);
    const u = v => ({ value: v });
    this.depthUniforms = { tDepth: u(this.main.depthTexture), uNF: u(new THREE.Vector2()), uRes: u(new THREE.Vector2()) };
    this.shared = { ...lampUniforms(), tCol: u(this.main.texture), tDepth: this.depthUniforms.tDepth, uNF: this.depthUniforms.uNF, uRes: this.depthUniforms.uRes, uInvVP: u(new THREE.Matrix4()), uCam: u(new THREE.Vector3()) };
    const sm = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });

    // ------------------------------------------------ occlusion + shafts
    this.mAO = sm(LIGHT_GLSL + COMMON + /* glsl */`
      #include <packing>
      uniform vec3 uCam; uniform sampler2D tMoon; uniform mat4 uMoonM; uniform float uHasMoon; uniform vec2 uHalf; uniform mat4 uVP;
      void main(){
        float d=texture2D(tDepth,vUv).x; vec3 P=world(vUv,d); float dist=length(P-uCam); vec3 rd=(P-uCam)/dist;
        float ns=ign(gl_FragCoord.xy);
        float ao=1.;
        if(d<.99999 && dist<34.){
          vec2 px=1./uHalf; // the flatter side of each pixel pair gives clean normals at edges
          vec3 r=world(vUv+vec2(px.x,0.),texture2D(tDepth,vUv+vec2(px.x,0.)).x)-P, l=P-world(vUv-vec2(px.x,0.),texture2D(tDepth,vUv-vec2(px.x,0.)).x);
          vec3 t=world(vUv+vec2(0.,px.y),texture2D(tDepth,vUv+vec2(0.,px.y)).x)-P, b=P-world(vUv-vec2(0.,px.y),texture2D(tDepth,vUv-vec2(0.,px.y)).x);
          vec3 N=normalize(cross(dot(r,r)<dot(l,l)?r:l, dot(t,t)<dot(b,b)?t:b));
          float occ=0., R=.55, sr=R/dist*uVP[1][1]*0.0+R/dist*1.6; vec2 asp=vec2(uRes.y/uRes.x,1.);
          for(int i=0;i<${Q.ao};i++){ float f=(float(i)+ns)/${Q.ao}., a=float(i)*2.39996+ns*6.283; vec2 uv=vUv+vec2(cos(a),sin(a))*sr*f*asp;
            vec3 v=world(uv,texture2D(tDepth,uv).x)-P; float vv=dot(v,v); occ+=max(0.,dot(v,N)-.012*dist*.2)/(vv+.012)*smoothstep(R*R*2.,0.,vv); }
          ao=clamp(1.-occ*R*1.7/${Q.ao}.,0.,1.); ao=mix(ao,1.,smoothstep(18.,34.,dist));
        }
        // march through the damp air: the moon's shadow map cuts it into beams
        float far=min(dist,30.), st=far/${Q.march}.; vec3 acc=vec3(0.); float ph=pow(max(0.,dot(rd,uMoonDir)*.5+.5),4.);
        for(int i=0;i<${Q.march};i++){
          float t=(float(i)+ns)*st; vec3 p=uCam+rd*t;
          float mist=.35+1.5*exp(-max(0.,p.y)*1.15)*smoothstep(.3,.72,vn(p.xz*.32+vec2(uTime*.05,p.y*.6))*.65+vn(p.xz*.9-uTime*.04)*.35);
          float vis=1.; if(uHasMoon>.5){ vec4 s=uMoonM*vec4(p,1.); vec3 c=s.xyz/s.w; if(all(greaterThan(c.xy,vec2(0.)))&&all(lessThan(c.xy,vec2(1.)))) vis=step(c.z-.004,unpackRGBAToDepth(texture2D(tMoon,c.xy))); }
          acc+=mist*(uMoonCol*vis*(.1+3.2*ph)*.021+uSkyCol*.006)*st*smoothstep(1.,5.,t);
        }
        gl_FragColor=vec4(acc,ao);
      }`, { ...this.shared, tMoon: u(null), uMoonM: u(new THREE.Matrix4()), uHasMoon: u(0), uHalf: u(new THREE.Vector2()), uVP: u(new THREE.Matrix4()) });

    this.mBlur = sm(COMMON + /* glsl */`uniform sampler2D tIn; uniform vec2 uDir;
      float lz(vec2 uv){ float d=texture2D(tDepth,uv).x; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
      void main(){ float z=lz(vUv), w=0.; vec4 s=vec4(0.); for(int i=-4;i<=4;i++){ vec2 uv=vUv+uDir*float(i); float k=exp(-float(i*i)*.1)*exp(-abs(lz(uv)-z)*6./(1.+z*.12)); s+=texture2D(tIn,uv)*k; w+=k; } gl_FragColor=s/w; }`,
      { ...this.shared, tIn: u(null), uDir: u(new THREE.Vector2()) });

    // ------------------------------------------------ water + everything together
    this.mComp = sm(LIGHT_GLSL + COMMON + /* glsl */`
      uniform vec3 uCam; uniform sampler2D tAO, tRefl; uniform mat4 uMirror; uniform float uRain;
      // rings from raindrops: each cell of a grid fires one drop, over and over
      vec2 rings(vec2 p, float cell, float t0){ vec2 q=p/cell, id=floor(q), f=fract(q)-.5; vec2 g=vec2(0.);
        float h=h21(id+t0*7.), T=mix(.75,1.3,h), k=(uTime+h*9.+t0)/T, a=fract(k); vec2 c=(vec2(h21(id+floor(k)*3.1),h21(id.yx+floor(k)*5.7+2.))-.5)*.5;
        if(h21(id+floor(k)*1.7+9.)>uRain*.95) return g;
        vec2 v=f-c; float l=length(v), r=a*.42, x=(l-r)*cell; float env=(1.-a)*(1.-a)*exp(-x*x*2600.)*smoothstep(.5,.38,max(abs(f.x),abs(f.y)));
        return v/max(l,1e-3)*sin(x*150.)*env; }
      vec2 waves(vec2 p){ vec2 g=vec2(0.); float a=.013; vec2 q=p; for(int i=0;i<3;i++){ float e=.06; float n=vn(q*1.7+uTime*vec2(.22,.16)); g+=a*vec2(vn(q*1.7+vec2(e,0.)+uTime*vec2(.22,.16))-n,vn(q*1.7+vec2(0.,e)+uTime*vec2(.22,.16))-n)/e; q=mat2(.8,.6,-.6,.8)*q*2.1; a*=.62; } return g; }
      float caustic(vec2 p){ p=mod(p*2.6,6.28319)-250.; vec2 i=p; float c=1., t=uTime*.55; for(int n=0;n<4;n++){ float k=t*(1.-3.5/float(n+1)); i=p+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x)); c+=1./length(vec2(p.x/(sin(i.x+k)/.0065),p.y/(cos(i.y+k)/.0065))); } c/=4.; c=1.17-pow(c,1.4); return pow(abs(c),8.); }
      vec3 mirror(vec3 P, vec2 off, float blur, float stretch){ vec4 q=uMirror*vec4(P,1.); vec2 uv=q.xy/q.w*.5+.5; uv+=off; vec3 s=vec3(0.); float w=0.;
        for(int i=-2;i<=2;i++){ float k=1.-abs(float(i))*.28; s+=min(textureLod(tRefl,uv+vec2(0.,float(i)*stretch),blur).rgb,vec3(6.))*k; w+=k; } return s/w; }
      void main(){
        float d=texture2D(tDepth,vUv).x; vec3 P=world(vUv,d); vec3 toP=P-uCam; float dist=length(toP); vec3 rd=toP/dist;
        vec4 av=texture2D(tAO,vUv); vec3 col=texture2D(tCol,vUv).rgb; float lum=max(col.r,max(col.g,col.b));
        float ao=mix(av.a,1.,smoothstep(.5,2.5,lum)); float shown=dist;
        if(rd.y<-1e-4 && P.y<-.0008 && dist<60.){
          // ---- the view ray meets the pond surface before it meets anything solid
          float tw=-uCam.y/rd.y; vec3 S=uCam+rd*tw; float thick=dist-tw; shown=tw;
          float fade=exp(-tw*.045); vec2 g=waves(S.xz)*(.55+.45*uRain);
          g+=(rings(S.xz,.42,0.)+rings(S.xz+.17,.31,3.)*.8+rings(S.xz*mat2(.8,.6,-.6,.8)+4.4,.62,8.))*.55*exp(-tw*.05);
          vec3 N=normalize(vec3(-g.x,1.,-g.y));
          // refraction: bend the lookup, but never let something above the water leak in
          vec2 off=g*vec2(1.,-1.)*min(thick,1.2)*1.5/(1.+tw*.25); vec2 uv2=clamp(vUv+off,.001,.999); vec3 P2=world(uv2,texture2D(tDepth,uv2).x); if(P2.y>-.002){ uv2=vUv; P2=P; }
          vec3 under=texture2D(tCol,uv2).rgb*texture2D(tAO,uv2).a; float th=max(0.,length(P2-uCam)-tw*1.0);
          float depth=-P2.y; vec3 lamps=lampLight(vec3(P2.x,.25,P2.z),vec3(0.,1.,0.),.4,0.);
          float ca=caustic(P2.xz+N.xz*.4)*smoothstep(.02,.22,depth);
          under*=1.+ca*2.6; under+=under*0.+ca*lamps*vec3(.10,.085,.05)*1.1;
          vec3 absorb=exp(-(th*.55+depth*.6)*vec3(1.25,.72,.62)); vec3 body=(vec3(.010,.022,.034)+lamps*vec3(.012,.016,.012))*(1.-absorb);
          under=under*absorb*1.25+body;
          float c=max(0.,dot(-rd,N)); float F=.021+.979*pow(1.-c,5.);
          vec3 ref=mirror(S,g*vec2(.55,.9)*(.35+.65*fade),0.6,.006); 
          col=mix(under,ref*1.08,clamp(F*1.12,0.,1.));
          // tiny sparkles where a ring edge catches a lamp
          col+=lampLight(S,N,0.,0.)*pow(clamp(length(g)*3.2,0.,1.),3.)*.10;
          col=mix(texture2D(tCol,vUv).rgb*ao,col,smoothstep(0.,.035,thick)); ao=1.;
        } else if(P.y<.17 && P.y>-.001 && dist<26. && P.z>1.6){
          // ---- wet stone and mud: the same mirror, broken up by the surface
          vec3 N=normalize(cross(dFdx(P),dFdy(P))); float up=smoothstep(.86,.985,abs(N.y)); float pud=smoothstep(.34,.62,vn(P.xz*1.9)*.6+vn(P.xz*6.)*.4)*smoothstep(.17,.09,P.y);
          vec2 g=(vec2(vn(P.xz*22.),vn(P.xz*22.+7.))-.5)*.02+(rings(P.xz,.21,1.)+rings(P.xz+.1,.17,4.))*.03*pud; float F=.035+.9*pow(1.-max(0.,-rd.y),5.);
          col*=mix(1.,.72,pud*up); col+=mirror(vec3(P.x,0.,P.z),g,mix(2.6,1.,pud),.012)*F*up*mix(.28,1.,pud)*ao;
        }
        // bounce colour in the creases instead of plain black
        col*=mix(vec3(ao),vec3(1.),vec3(.10,.04,.06)*(1.-ao));
        // halo round every lamp: exact integral of light scattered along the view ray
        vec3 halo=vec3(0.); for(int i=0;i<${10};i++){ vec3 q=uCam-uLP[i]; float b=dot(q,rd), c=dot(q,q)+.10, s=inversesqrt(max(c-b*b,1e-3)); halo+=uLC[i]*s*(atan((shown+b)*s)-atan(b*s)); }
        col+=halo*.0020*(.7+.5*vn(vUv*vec2(5.,3.)+uTime*.05)); col+=av.rgb;
        gl_FragColor=vec4(min(col,vec3(60.)),1.);
      }`, { ...this.shared, tAO: u(null), tRefl: u(this.refl.texture), uMirror: u(this.mirrorVP) });

    // ------------------------------------------------ bloom
    this.mDown = sm(/* glsl */`varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uFirst;
      vec3 s(vec2 o){ vec3 c=texture2D(tIn,vUv+o*uPx).rgb; return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.35):c; }
      void main(){ vec3 c=s(vec2(0.))*.125; c+=(s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125; c+=(s(vec2(0,-2))+s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,2)))*.0625; c+=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;
        if(uFirst>.5) c/=max(.2,1.-max(c.r,max(c.g,c.b))*.35); gl_FragColor=vec4(c,1.); }`, { tIn: u(null), uPx: u(new THREE.Vector2()), uFirst: u(0) });
    this.mUp = sm(/* glsl */`varying vec2 vUv; uniform sampler2D tIn, tBase; uniform vec2 uPx; uniform float uK;
      void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c+=texture2D(tIn,vUv+vec2(x,y)*uPx).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(mix(texture2D(tBase,vUv).rgb,c/16.,uK),1.); }`, { tIn: u(null), tBase: u(null), uPx: u(new THREE.Vector2()), uK: u(0.6) });

    // ------------------------------------------------ film finish
    this.mFinal = sm(COMMON + /* glsl */`uniform sampler2D tIn, tBloom, tSoft; uniform float uTime, uExp, uFocus; uniform vec2 uOut;
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      void main(){
        vec2 c=vUv-.5; float r2=dot(c,c); vec2 ca=c*r2*.0055; // colour fringing only out at the corners
        vec3 col=vec3(texture2D(tIn,vUv+ca).r,texture2D(tIn,vUv).g,texture2D(tIn,vUv-ca).b);
        float d=texture2D(tDepth,vUv).x, z=uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));
        float coc=clamp(max((uFocus*.36-z)/(uFocus*.3),(z-uFocus*1.7)/(uFocus*3.)),0.,.8);
        col=mix(col,texture2D(tSoft,vUv).rgb,coc);
        col+=texture2D(tBloom,vUv).rgb*vec3(.21,.16,.15);
        col*=1.-r2*vec3(1.05,1.0,.85); col*=uExp; col=aces(col);
        // grade: violet shadows, amber highlights, gentle S-curve
        float l=dot(col,vec3(.2126,.7152,.0722)); col+=vec3(.0012,.0,.0055)*(1.-smoothstep(0.,.3,l)); col*=mix(vec3(.98,.98,1.05),vec3(1.03,1.,.95),smoothstep(.1,.7,l)); col=mix(vec3(l),col,1.10);
        col=pow(max(col,0.),vec3(1./2.2));
        float g=h21(gl_FragCoord.xy+fract(uTime)*91.7)-.5; col+=g*.028*(1.-l*.7);
        gl_FragColor=vec4(col,1.); }`, { ...this.shared, tIn: u(this.comp.texture), tBloom: u(null), tSoft: u(null), uTime: uni.uTime, uExp: u(1), uFocus: u(13), uOut: u(new THREE.Vector2()) });
  }
  setSize(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h;
    this.main.setSize(w, h); this.comp.setSize(w, h);
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1); this.half.setSize(hw, hh); this.half2.setSize(hw, hh);
    this.refl.setSize(Math.round(w * this.Q.refl), Math.round(h * this.Q.refl));
    this.down.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.up.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.cam); }
  mirrorCamera(cam) {
    const v = this.vcam, p = cam.position; v.copy(cam, false);
    // reflect the camera in y = 0
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    v.position.set(p.x, -p.y, p.z); v.up.set(up.x, -up.y, up.z).negate(); v.up.set(-up.x * 0, 1, 0);
    v.lookAt(p.x + dir.x, -p.y - dir.y, p.z + dir.z); v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix);
    // looking straight along the mirrored axis keeps the horizon level, so x is preserved
    this.mirrorVP.multiplyMatrices(v.projectionMatrix, v.matrixWorldInverse);
    // oblique near plane = the water surface, so nothing below it shows in the reflection
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.004).applyMatrix4(v.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = v.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert(); return v;
  }
  render(scene, soft, cam, moon, hooks) {
    const r = this.r, S = this.shared; r.autoClear = true;
    cam.updateMatrixWorld(); S.uCam.value.copy(cam.position); S.uNF.value.set(cam.near, cam.far); S.uRes.value.set(this.w, this.h);
    const VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); S.uInvVP.value.copy(VP).invert();
    hooks.beforeMirror(); r.setRenderTarget(this.refl); r.render(scene, this.mirrorCamera(cam)); hooks.afterMirror();
    r.setRenderTarget(this.main); r.render(scene, cam);
    const a = this.mAO.uniforms; if (moon.shadow.map) { a.tMoon.value = moon.shadow.map.texture; a.uMoonM.value.copy(moon.shadow.matrix); a.uHasMoon.value = 1; }
    a.uHalf.value.set(this.half.width, this.half.height); a.uVP.value.copy(VP); this.pass(this.mAO, this.half);
    const b = this.mBlur.uniforms; b.tIn.value = this.half.texture; b.uDir.value.set(1 / this.half.width, 0); this.pass(this.mBlur, this.half2);
    b.tIn.value = this.half2.texture; b.uDir.value.set(0, 1 / this.half.height); this.pass(this.mBlur, this.half);
    this.mComp.uniforms.tAO.value = this.half.texture; this.pass(this.mComp, this.comp);
    r.autoClear = false; r.setRenderTarget(this.comp); r.render(soft, cam); r.autoClear = true;
    const dn = this.mDown.uniforms; let src = this.comp;
    this.down.forEach((t, i) => { dn.tIn.value = src.texture; dn.uPx.value.set(1 / src.width, 1 / src.height); dn.uFirst.value = i ? 0 : 1; this.pass(this.mDown, t); src = t; });
    const up = this.mUp.uniforms;
    for (let i = this.up.length - 1; i >= 0; i--) { up.tIn.value = src.texture; up.uPx.value.set(1 / src.width, 1 / src.height); up.tBase.value = this.down[i].texture; this.pass(this.mUp, this.up[i]); src = this.up[i]; }
    const f = this.mFinal.uniforms; f.tBloom.value = src.texture; f.tSoft.value = this.down[0].texture; this.pass(this.mFinal, null);
  }
}
