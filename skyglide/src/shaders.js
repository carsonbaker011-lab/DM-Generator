// GLSL shared by every material. sunDir points toward the sun or moon.
export const COMMON = /* glsl */`
uniform sampler2D tSky; uniform vec3 sunDir, sunCol, ambUp, ambDn; uniform float uTime, night;
vec3 skyTex(vec3 d, float lod){
  float u=.5+atan(d.x,-d.z)*.15915494, v=acos(clamp(d.y,-.09,1.))*.31830989/.5333;
  vec3 c=textureLod(tSky,vec2(u,1.-min(v,.985)),lod).rgb; return c*c*mix(16.,.58,step(.5,night));
}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h13(vec3 q){q=fract(q*.1031);q+=dot(q,q.zyx+31.32);return fract((q.x+q.y)*q.z);}
float dither(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
// leaves: wrapped sun + light shining through the canopy + hemispheric sky light
vec3 leafLight(vec3 alb, vec3 N, vec3 V, float ao, float sh, float tr){
  float nl=dot(N,sunDir); float w=max(0.,(nl+.35)/1.35); w*=w; float back=pow(max(dot(-V,sunDir),0.),3.)*(.35+.65*max(-nl,0.)) + max(-nl,0.)*.25;
  vec3 amb=mix(ambDn,ambUp,N.y*.5+.5)*ao; return alb*(sunCol*sh*(w*(.35+.65*ao)+tr*back*ao)+amb);
}`;
