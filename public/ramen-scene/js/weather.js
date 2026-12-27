// Rain, eave drips, splashes, steam and cherry petals. All motion runs on the GPU.
import * as THREE from 'three';
import { rng, lerp, LIGHT_GLSL, lampUniforms, uni } from './util.js';
import { pondD, groundY, WATER_Y } from './garden.js';
import { roofY, ROOF } from './shop.js';

// Things that must not fall through the roof use this test.
const ROOF_GLSL = /* glsl */`
  bool underRoof(vec3 p){ if(p.x<${ROOF.x0.toFixed(2)}||p.x>${ROOF.x1.toFixed(2)}||abs(p.z)>${ROOF.z.toFixed(2)}) return false;
    float t=abs(p.z)/${ROOF.z.toFixed(2)}; return p.y < mix(${ROOF.ridge.toFixed(2)},${ROOF.eave.toFixed(2)},t)-.1; }`;

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); return g; };
const inst = (g, name, arr, n) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(arr), n));

export function buildWeather(solid, soft, Q, trees, stones, depthUniforms) {
  const r = rng(2024);
  const SOFT = /* glsl */`uniform sampler2D tDepth; uniform vec2 uNF, uRes;
    float sceneZ(){ float d=texture2D(tDepth,gl_FragCoord.xy/uRes).x; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }`;
  const sm = (o) => new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, ...o, uniforms: { ...lampUniforms(), ...depthUniforms, ...(o.uniforms || {}) } });

  // ---- rain streaks, wrapped in a box that follows the camera
  const rain = (() => {
    const g = quad(), a = []; for (let i = 0; i < Q.rain; i++) a.push(r(), r(), r(), r()); inst(g, 'aS', a, 4);
    const m = new THREE.Mesh(g, sm({
      uniforms: { uPix: { value: 0.001 } },
      vertexShader: LIGHT_GLSL + ROOF_GLSL + /* glsl */`attribute vec4 aS; uniform float uPix, uRain; varying vec3 vC; varying float vA, vD; varying vec2 vU;
        void main(){
          vec3 B=vec3(26.,13.,24.); float sp=mix(9.,12.5,aS.w); vec3 vel=normalize(vec3(.10*uWind,-1.,.03));
          float y=B.y-mod(aS.y*B.y+uTime*sp,B.y); float cyc=floor((aS.y*B.y+uTime*sp)/B.y);
          vec2 s=fract(aS.xz+cyc*vec2(.137,.291)); vec2 c=cameraPosition.xz+vec2(0.,-B.z*.5+1.);
          vec3 p=vec3(0.,y-.4,0.); p.xz=c+(fract(s-c/B.xz)-.5)*B.xz; p.xz+=vel.xz*(-y);
          vec3 V=cameraPosition-p; float d=length(V); vec3 side=normalize(cross(vel,V/d));
          float w=max(.0026,d*uPix*1.05), len=mix(.24,.5,aS.w);
          vec3 q=p+side*position.x*w-vel*position.y*len;
          vA=.0026/w*1.9+.26; vA*=smoothstep(.7,2.2,d)*smoothstep(24.,12.,d); vU=vec2(position.x+.5,position.y);
          if(underRoof(p)||p.y<0.) q=vec3(1e5);
          // each drop is a tiny lens: mostly sky, flaring when a lantern is near or behind it
          vec3 L=vec3(0.); for(int i=0;i<${10};i++){ vec3 l=uLP[i]-p; float r2=dot(l,l); float f=max(0.,dot(normalize(l),-V/d)); L+=uLC[i]*(.10+.5*f*f*f)/(r2+.5); }
          vC=vec3(.32,.30,.54)*.8+L*1.2; vec4 mv=viewMatrix*vec4(q,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: SOFT + /* glsl */`varying vec3 vC; varying float vA, vD; varying vec2 vU;
        void main(){ if(sceneZ()<vD) discard; float a=vA*sin(vU.x*3.1416)*smoothstep(0.,.15,vU.y)*smoothstep(1.,.35,vU.y)*.95; gl_FragColor=vec4(vC*a,a*.35); }`,
    })); m.frustumCulled = false; m.userData.full = Q.rain; soft.add(m); return m;
  })();

  // ---- water running off the eaves
  const drips = (() => {
    const g = quad(), a = []; for (let i = 0; i < Q.drips; i++) { const c = (Math.floor(r() * 32) + 0.79) / 32; a.push(lerp(ROOF.x0, ROOF.x1, c) + (r() - 0.5) * 0.03, r(), lerp(0.8, 1.3, r()), r()); } inst(g, 'aS', a, 4);
    const m = new THREE.Mesh(g, sm({
      uniforms: { uPix: rain.material.uniforms.uPix },
      vertexShader: LIGHT_GLSL + /* glsl */`attribute vec4 aS; uniform float uPix; varying vec3 vC; varying float vA, vD; varying vec2 vU;
        void main(){ float T=.8*aS.z, t=mod(uTime+aS.y*7.,T); float y=2.95-4.9*t*t; vec3 p=vec3(aS.x+.03*uWind*t,y,${(ROOF.z + 0.03).toFixed(2)}+.05*t);
          vec3 V=cameraPosition-p; float d=length(V); vec3 side=normalize(cross(vec3(0.,1.,0.),V)); float w=max(.007,d*uPix*1.3), len=.03+.22*t;
          vec3 q=p+side*position.x*w+vec3(0.,position.y*len,0.); if(y<.2) q=vec3(1e5); vU=vec2(position.x+.5,position.y); vA=.75;
          vec3 L=vec3(0.); for(int i=0;i<${10};i++){ vec3 l=uLP[i]-p; L+=uLC[i]/(dot(l,l)+.4); }
          vC=vec3(.2,.19,.36)+L*.34; vec4 mv=viewMatrix*vec4(q,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: SOFT + `varying vec3 vC; varying float vA, vD; varying vec2 vU; void main(){ if(sceneZ()<vD) discard; float a=vA*sin(vU.x*3.1416)*smoothstep(1.,.2,vU.y)*smoothstep(0.,.08,vU.y); gl_FragColor=vec4(vC*a,a*.4); }`,
    })); m.frustumCulled = false; m.userData.full = Q.drips; soft.add(m); return m;
  })();

  // ---- splashes: a little crown of droplets wherever rain can land
  const onStone = (x, z) => { for (const s of stones) if (Math.hypot(s.x - x, s.z - z) < s.R * 0.88) return s.y; return -1; };
  const splash = (() => {
    const g = quad(), a = [], b = [];
    while (a.length < Q.splash * 4) {
      const k = r(); let x, y, z;
      if (k < 0.36) { x = lerp(ROOF.x0, ROOF.x1, r()); z = r() * ROOF.z; y = roofY(x, z) + 0.06; }
      else if (k < 0.5) { x = lerp(ROOF.x0, ROOF.x1, r()); z = ROOF.z + 0.05 + (r() - 0.5) * 0.12; y = Math.max(0, groundY(x, z)); }
      else { x = lerp(-6, 6, r()); z = lerp(2.9, 12.8, r() ** 1.2); if (pondD(x, z) < 0) { const s = onStone(x, z); y = s > 0 ? s : WATER_Y; } else { if (r() > 0.25) continue; y = groundY(x, z); } }
      a.push(x, y, z, r()); b.push(lerp(0.6, 1.3, r()), r());
    }
    inst(g, 'aP', a, 4); inst(g, 'aR', b, 2);
    const m = new THREE.Mesh(g, sm({
      vertexShader: LIGHT_GLSL + /* glsl */`attribute vec4 aP; attribute vec2 aR; varying vec2 vU; varying vec3 vC; varying float vT, vD, vS;
        void main(){ float P=.55+aR.y*.6, tt=uTime/P+aP.w*9.; float c=floor(tt); vT=fract(tt)*P/.32; vS=fract(sin(c*12.9+aP.w*78.)*437.5);
          vec3 p=aP.xyz; p.xz+=(vec2(vS,fract(vS*7.3))-.5)*.35*step(aP.y,1.);
          vec3 V=normalize(cameraPosition-p); vec3 side=normalize(vec3(V.z,0.,-V.x)); float s=.115*aR.x;
          vec3 q=p+side*position.x*s*1.5+vec3(0.,1.,0.)*position.y*s; if(vT>1.) q=vec3(1e5); vU=vec2(position.x*1.5,position.y);
          vec3 L=vec3(0.); for(int i=0;i<${10};i++){ vec3 l=uLP[i]-p; L+=uLC[i]/(dot(l,l)+.5); }
          vC=vec3(.26,.24,.46)+L*.5; vec4 mv=viewMatrix*vec4(q,1.); vD=-mv.z-.12; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: SOFT + /* glsl */`varying vec2 vU; varying vec3 vC; varying float vT, vD, vS;
        void main(){ if(sceneZ()<vD) discard; float a=0.; for(int i=0;i<7;i++){ float f=float(i), h=fract(sin(f*17.3+vS*91.)*713.7), g=fract(h*13.7); float vx=(f/6.-.5)*1.5+(h-.5)*.3, vy=1.6+g*1.4; vec2 p=vec2(vx*vT*.85,vy*vT*(1.-vT)); a+=smoothstep(.055,.015,length(vU-p)*(1.+vT*.5)); }
          a+=.55*smoothstep(.09,.0,abs(length(vU*vec2(1.,3.4))-vT*.62))*(1.-vT)*step(vU.y,.22); a=min(a,1.)*(1.-vT*vT)*.6; gl_FragColor=vec4(vC*a,a*.4); }`,
    })); m.frustumCulled = false; m.userData.full = Q.splash; soft.add(m); return m;
  })();

  // ---- steam from the chimney and the ramen pots
  {
    const g = quad(), a = [], b = []; const src = [[1.35, 5.2, -0.85, 1, 18], [-0.2, 1.42, -0.3, 0.32, 5], [0.55, 1.42, -0.3, 0.32, 5], [-2.1, 1.29, 1.86, 0.13, 3], [-1.08, 1.29, 1.9, 0.13, 3], [0.02, 1.29, 1.86, 0.13, 3], [0.88, 1.29, 1.88, 0.13, 3]];
    for (const [x, y, z, s, n] of src) for (let i = 0; i < n; i++) { a.push(x, y, z, s); b.push(i / n, r()); }
    inst(g, 'aP', a, 4); inst(g, 'aR', b, 2);
    const m = new THREE.Mesh(g, sm({
      vertexShader: LIGHT_GLSL + /* glsl */`attribute vec4 aP; attribute vec2 aR; varying vec2 vU; varying vec3 vC; varying float vA, vD, vS;
        void main(){ float t=fract(uTime*(aP.w>.9?.085:.24)+aR.x); float s=aP.w; vec3 p=aP.xyz+vec3((.5*t*t+.12*sin(t*7.+aR.y*6.))*s*uWind,t*2.7*s,.1*sin(t*5.+aR.y*9.)*s);
          float R=mix(.22,1.25,sqrt(t))*s; vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          vec3 q=p+(right*position.x+up*(position.y-.5))*R*1.5; vU=vec2(position.x,position.y-.5)*2.; vS=aR.y*30.+t*1.4; vA=smoothstep(0.,.12,t)*pow(1.-t,1.4)*(s>.9?.5:.34);
          vec3 L=vec3(0.); for(int i=0;i<${10};i++){ vec3 l=uLP[i]-p; L+=uLC[i]/(dot(l,l)+.8); }
          vC=vec3(.2,.17,.34)*.8+L*.26; if(s<.9) vC+=vec3(.5,.3,.14); vec4 mv=viewMatrix*vec4(q,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: SOFT + /* glsl */`varying vec2 vU; varying vec3 vC; varying float vA, vD, vS;
        float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float n=n2(vU*2.+vS)*.6+n2(vU*4.5-vS*1.7)*.4; float a=vA*smoothstep(1.,.1,length(vU))*smoothstep(.25,.75,n)*clamp((sceneZ()-vD)*3.,0.,1.); gl_FragColor=vec4(vC*a,a); }`,
    })); m.frustumCulled = false; m.renderOrder = -1; soft.add(m);
  }

  // ---- petals: a real curved, notched petal shape
  const petalGeo = () => {
    const g = new THREE.InstancedBufferGeometry(), P = [], I = [], prof = [[0, 0.06], [0.3, 0.34], [0.62, 0.46], [0.88, 0.32], [1.0, 0.12]];
    for (const [t, w] of prof) for (const s of [-1, 0, 1]) P.push(s * w, 0.2 * (t - 0.5) ** 2 + 0.28 * w * Math.abs(s) * 0.6, t - 0.5 - (t === 1 && s === 0 ? 0.1 : 0));
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
  };
  const petalFrag = LIGHT_GLSL + `varying vec3 vC; varying float vD; void main(){ gl_FragColor=vec4(applyFog(vC,vD),1.); }`;
  const shade = /* glsl */`vec3 petal(vec3 p, vec3 n, float k, float v){ vec3 c=mix(vec3(.93,.52,.66),vec3(.98,.8,.86),k)*mix(1.,.8,v); return c*(lampLight(p,n,.6,.8)*1.1+skyLight(n)*1.9+uMoonCol*.5*(dot(n,uMoonDir)*.5+.5)); }`;

  const falling = (() => {
    const g = petalGeo(), a = [], b = []; for (let i = 0; i < Q.petals; i++) { a.push(r(), r(), r(), r()); b.push(r(), r(), r(), r()); } inst(g, 'aS', a, 4); inst(g, 'aR', b, 4);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: lampUniforms(),
      vertexShader: LIGHT_GLSL + ROOF_GLSL + shade + /* glsl */`attribute vec4 aS, aR; varying vec3 vC; varying float vD;
        mat3 rot(vec3 a, float t){ float c=cos(t), s=sin(t), o=1.-c; return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.x*a.z-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.x*a.z+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c); }
        void main(){ vec3 B=vec3(20.,7.6,18.); float sp=mix(.55,1.05,aS.w), h=aS.y*B.y+uTime*sp, y=B.y-mod(h,B.y), cyc=floor(h/B.y);
          vec2 s=fract(aS.xz+cyc*vec2(.37,.71)); float ph=aR.x*6.28;
          vec3 p=vec3(s.x*B.x-10.5,y,s.y*B.z-4.5);
          p.x+=.55*sin(uTime*.9*aR.y+ph+y*1.1)+(B.y-y)*.22*uWind-.8; p.z+=.45*cos(uTime*.8*aR.z+ph+y*.9);
          mat3 R=rot(normalize(aR.xyz-.5+vec3(.01)),uTime*mix(1.2,3.4,aR.w)+ph); vec3 q=R*position, n=R*vec3(0.,1.,0.);
          float sc=mix(.036,.06,aR.w); vec3 w=p+q*sc; if(underRoof(p)||y<.02) w=vec3(1e5);
          vC=petal(p,n,position.z+.5,aR.z); vec4 mv=viewMatrix*vec4(w,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`, fragmentShader: petalFrag }));
    m.frustumCulled = false; solid.add(m); return m;
  })();

  // petals that have already landed: on stones, roof tiles, soil, and rafts drifting on the pond
  {
    const g = petalGeo(), a = [], b = []; let guard = 0;
    while (a.length < Q.settled * 4 && guard++ < Q.settled * 20) {
      const k = r(); let x, y, z, fl = 0;
      if (k < 0.1) { x = lerp(ROOF.x0, ROOF.x1, r()); z = (r() ** 0.7) * ROOF.z; y = roofY(x, z) + 0.075; }
      else { x = lerp(-7, 7, r()); z = lerp(2.75, 12.9, r()); const d = pondD(x, z); if (d < 0) { const s = onStone(x, z); if (s > 0) y = s + 0.012; else { if (r() > (d > -0.5 ? 0.9 : 0.33)) continue; y = WATER_Y + 0.006; fl = 1; } } else { if (r() > 0.5) continue; y = groundY(x, z) + 0.012; } }
      a.push(x, y, z, r() * 6.28); b.push(r(), fl, lerp(0.03, 0.05, r()), r());
    }
    inst(g, 'aP', a, 4); inst(g, 'aR', b, 4);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: lampUniforms(),
      vertexShader: LIGHT_GLSL + shade + /* glsl */`attribute vec4 aP, aR; varying vec3 vC; varying float vD;
        void main(){ float an=aP.w+aR.y*.25*sin(uTime*.4+aP.w*3.); float c=cos(an), s=sin(an); vec3 q=position; q.xz=mat2(c,-s,s,c)*q.xz; q.y=q.y*(.35+.4*aR.x)-.02;
          vec3 p=aP.xyz; p.xz+=aR.y*.05*vec2(sin(uTime*.35+aP.w*5.),cos(uTime*.3+aP.z*2.)); vec3 w=p+q*aR.z; vec3 n=normalize(vec3((aR.x-.5)*.5,1.,(aR.w-.5)*.5));
          vC=petal(p,n,position.z+.5,aR.w)*.8; vec4 mv=viewMatrix*vec4(w,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`, fragmentShader: petalFrag }));
    m.frustumCulled = false; solid.add(m);
  }

  const setRain = v => { uni.uRain.value = v; for (const m of [rain, drips, splash]) m.geometry.instanceCount = Math.round(m.userData.full * (m === rain ? v * v * 0.8 + v * 0.2 : v)); };
  return { rain, setRain, falling };
}
