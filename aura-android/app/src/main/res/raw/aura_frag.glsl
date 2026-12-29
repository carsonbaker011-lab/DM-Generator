precision highp float;
uniform vec2 r;
uniform float t;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float b(vec2 p){return n(p)*.62+n(p*1.9+7.)*.27+n(p*3.7+3.)*.11;}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*r)/min(r.x,r.y)*1.05;
  // Every drift is a bounded sine, so coordinates stay small and precise all night.
  vec2 d1=vec2(sin(t*.043),cos(t*.037))*1.3+4.;
  vec2 d2=vec2(cos(t*.031),sin(t*.049))*1.3+9.;
  vec2 q=vec2(b(p+d1),b(p+d2));
  float a=b(p*.9+q*1.7+d2*.6);
  float g=b(p*.75-q*1.5+d1*.8+3.);
  vec3 c=mix(vec3(.055,.066,.075),vec3(.150,.176,.196),smoothstep(.25,.68,a));
  float m=smoothstep(.55,.86,g);
  c=mix(c,vec3(.030,.330,.405),m*.85);
  c=mix(c,vec3(.075,.640,.755),smoothstep(.70,.96,g*.72+q.y*.34)*.60);
  c+=(h(fract(gl_FragCoord.xy*.0137)*37.)-.5)*.022;
  gl_FragColor=vec4(c,1.);
}
