precision highp float;
// tex: r = letter shape, g = the same softened (the glass thickness), b = softened widely (the glow)
uniform sampler2D tex;
uniform sampler2D bg;
uniform vec2 screen;   // px
uniform vec2 px;       // one dp, in tex coordinates
uniform float dp;      // px per dp
uniform float alpha;
uniform float active_;
uniform vec2 fade;     // top and bottom of the lyrics area, px from the top
uniform float t;
varying vec2 uv;
void main(){
  // A slow jiggle, strongest on the current line. Works in dp so it looks the same on every screen.
  vec2 d=uv/px;
  vec2 q=uv+px*vec2(sin(d.y*.075+t*1.7)+.5*sin(d.x*.05-t*1.1),cos(d.x*.060+t*1.4))*mix(.25,.85,active_);
  vec4 s=texture2D(tex,q);
  // Average two spacings so 8-bit steps don't show up as ridges.
  vec2 e=px*1.1,f=px*2.2;
  vec2 g=vec2(texture2D(tex,q-vec2(e.x,0.)).g-texture2D(tex,q+vec2(e.x,0.)).g+texture2D(tex,q-vec2(f.x,0.)).g-texture2D(tex,q+vec2(f.x,0.)).g,
              texture2D(tex,q-vec2(0.,e.y)).g-texture2D(tex,q+vec2(0.,e.y)).g+texture2D(tex,q-vec2(0.,f.y)).g-texture2D(tex,q+vec2(0.,f.y)).g);
  vec3 n=normalize(vec3(g*1.5,1.));                       // x right, y down, facing out of the jelly
  vec2 at=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y);
  // Bend the background through the curve, splitting colors slightly like a real lens.
  vec2 bend=-n.xy*60.*dp;
  vec2 a0=(at+bend*.92)/screen,a1=(at+bend)/screen,a2=(at+bend*1.08)/screen;
  vec3 back=vec3(texture2D(bg,vec2(a0.x,1.-a0.y)).r,texture2D(bg,vec2(a1.x,1.-a1.y)).g,texture2D(bg,vec2(a2.x,1.-a2.y)).b);
  float ang=.45*sin(t*.35);
  vec2 l=vec2(-sin(.55+ang),-cos(.55+ang));               // light drifting around the top
  float lit=dot(n.xy,l);
  float deep=smoothstep(.48,.98,s.g);                     // 0 at the outline, 1 in the thick middle
  float rim=1.-smoothstep(.46,.66,s.g);
  // Gel: dense teal just inside the edge, glowing brighter where it is thickest and on the far side from the light.
  vec3 gel=mix(vec3(.01,.36,.52),vec3(.10,.80,.95),deep);
  gel+=vec3(.12,.34,.30)*smoothstep(.05,.75,-lit);
  gel*=1.-.34*smoothstep(.1,.8,lit)*deep;
  vec3 body=mix(back*1.9+vec3(.03,.16,.20),gel,mix(.40,.72,active_))+back*.55*active_;
  // Gloss: a soft wide sheen on the shoulder, a tight wet highlight, and a thin glass rim.
  float sheen=smoothstep(.10,.62,lit)*(1.-rim)*.30;
  float wet=smoothstep(.52,.74,lit)*smoothstep(.46,.60,s.g)*.85;
  float edge=rim*(.22+.50*smoothstep(.0,.8,lit)+.42*smoothstep(.2,.85,-lit));
  vec3 c=body+vec3(.85,.99,1.)*(sheen+wet+edge)*mix(.45,1.,active_);
  float fill=s.r*mix(.78,.97,active_);
  float glow=s.b*(1.-s.r);
  vec3 halo=vec3(.03,.50,.66)*glow*.50*active_;
  float shade=glow*mix(.20,.30,active_);
  float y=at.y;
  float k=alpha*smoothstep(fade.x,fade.x+70.*dp,y)*(1.-smoothstep(fade.y-70.*dp,fade.y,y));
  gl_FragColor=vec4((min(c,1.)*fill+halo)*k,(fill+shade*(1.-fill))*k); // premultiplied
}
