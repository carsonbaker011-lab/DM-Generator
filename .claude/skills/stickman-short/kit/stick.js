// Hand-drawn stickman engine. Everything is drawn with canvas code, deterministic for a given time.
const WD=!!window.WIDE,W=WD?1920:1080,H=WD?1080:1920,ST=WD?0:380,SH=WD?1080:1160,G=930;           // WIDE long videos: whole 1920x1080 frame, same ground. Shorts stage: 1080x1160 starting at y=380; ground line y=930 inside it
const INK='#141414',OR='#F08A1D',cv=document.getElementById('c');cv.width=W;cv.height=H;const c=cv.getContext('2d');
let T=0,boil=0,seed=0,MIR=1;
const hash=(a,b,d=0)=>{let h=Math.imul(a+11,374761393)^Math.imul(b+7,668265263)^Math.imul(d+3,1274126177);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,k)=>a+(b-a)*k;
const E={out:x=>1-(1-cl(x))**3,io:x=>{x=cl(x);return x*x*(3-2*x)},in:x=>cl(x)**3,back:x=>{x=cl(x)-1;return 1+2.3*x**3+1.3*x*x}};
const pop=(t,t0,d=.28)=>t<t0?0:E.back((t-t0)/d), ramp=(t,a,b,e='io')=>E[e]((t-a)/(b-a));
const jit=(i,amp)=>(hash(seed,i,boil)-.5)*2*amp;
// --- ink ---
function path(p,close,amp){const q=p.map((v,i)=>[v[0]+jit(i*2,amp),v[1]+jit(i*2+1,amp)]);c.beginPath();const n=q.length;
  if(close){let a=q[n-1],b=q[0];c.moveTo((a[0]+b[0])/2,(a[1]+b[1])/2);for(let i=0;i<n;i++){a=q[i];b=q[(i+1)%n];c.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}c.closePath()}
  else{c.moveTo(...q[0]);for(let i=1;i<n-1;i++){const a=q[i],b=q[i+1],l=i==n-2;c.quadraticCurveTo(a[0],a[1],l?b[0]:(a[0]+b[0])/2,l?b[1]:(a[1]+b[1])/2)}if(n==2)c.lineTo(...q[1])}}
function ink(p,o={}){seed++;path(p,o.close,o.amp??1.6);if(o.fill){c.fillStyle=o.fill;c.fill()}
  if(o.col!==null){c.strokeStyle=o.col||INK;c.lineWidth=o.w||7;c.lineCap=c.lineJoin='round';c.stroke()}}
const sub=(a,b,n)=>Array.from({length:n+1},(_,i)=>[mix(a[0],b[0],i/n),mix(a[1],b[1],i/n)]);
const line=(x,y,x2,y2,o)=>ink(sub([x,y],[x2,y2],Math.max(2,Math.ceil(Math.hypot(x2-x,y2-y)/90))),o);
function poly(p,o={}){ // straight-sided shape, corners slightly overshot like a real pen
  seed++;c.beginPath();p.forEach((v,i)=>c[i?'lineTo':'moveTo'](v[0]+jit(i*2,1.5),v[1]+jit(i*2+1,1.5)));c.closePath();if(o.fill){c.fillStyle=o.fill;c.fill()}
  if(o.col!==null)p.forEach((v,i)=>{const n=p[(i+1)%p.length];line(v[0],v[1],n[0],n[1],{w:o.w||7,col:o.col,amp:1.4})})}
const rect=(x,y,w,h,o)=>poly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],o);
const oval=(x,y,rx,ry=rx,o={})=>ink(Array.from({length:14},(_,i)=>{const a=i/14*6.2832+.3;return[x+Math.cos(a)*rx*1.025,y+Math.sin(a)*ry*1.025]}),{close:true,...o});
const at=(x,y,r,s,f)=>{c.save();c.translate(x,y);c.rotate(r||0);if(Array.isArray(s))c.scale(...s);else c.scale(s||1e-4,s||1e-4);f();c.restore()};
function text(s,x,y,size,o={}){c.save();c.translate(x,y);c.rotate(o.rot||0);const k=o.k??1;c.scale((k||1e-4)*MIR,k||1e-4);c.font=`${o.font=='sans'?'900 ':''}${size}px ${o.font=='sans'?'Nunito':'Hand'}`;c.textAlign=o.align||'center';c.textBaseline='middle';
  if(o.stroke){c.strokeStyle=o.stroke;c.lineWidth=o.sw||16;c.lineJoin='round';c.strokeText(s,0,0)}c.fillStyle=o.col||INK;c.fillText(s,0,0);c.restore()}
const shadow=(x,y,rx,a=.16)=>{c.fillStyle=`rgba(0,0,0,${a})`;c.beginPath();c.ellipse(x,y,rx,rx*.12,0,0,7);c.fill()};
function burst(x,y,r,n,k,col=INK,w=6){if(k<=0||k>=1)return;for(let i=0;i<n;i++){const a=i/n*6.283+hash(i,5)*.4,r1=r*mix(.5,1.15,E.out(k)),r2=r*mix(.8,1.3,E.out(k));line(x+Math.cos(a)*r1,y+Math.sin(a)*r1,x+Math.cos(a)*r2,y+Math.sin(a)*r2,{w:w*(1-k*.6),col})}}
function poof(x,y,r,k,col='#fff'){if(k<=0||k>=1)return;for(let i=0;i<9;i++){const a=i/9*6.283,d=r*E.out(k);oval(x+Math.cos(a)*d*(.6+hash(i,2)*.5),y+Math.sin(a)*d*(.6+hash(i,3)*.5),r*.42*(1-k)**.7+1,undefined,{fill:col,w:5*(1-k)+1})}}
// --- the character ---
// pose: lh/rh hands, lf/rf feet (relative to ground centre, y up is negative), hip, lean, tilt
const POSE={
 stand:{lh:[-105,-215],rh:[105,-215],lf:[-48,0],rf:[48,0],hip:0,lean:0,tilt:0},
 think:{lh:[-92,-215],rh:[46,-338],lf:[-48,0],rf:[48,0],hip:0,lean:4,tilt:.07},
 shrug:{lh:[-175,-330],rh:[175,-330],lf:[-48,0],rf:[48,0],hip:0,lean:0,tilt:-.08},
 cheer:{lh:[-215,-470],rh:[215,-470],lf:[-70,0],rf:[70,0],hip:0,lean:0,tilt:0},
 give:{lh:[-85,-215],rh:[190,-318],lf:[-55,0],rf:[60,0],hip:0,lean:16,tilt:.04},
 knock:{lh:[-85,-215],rh:[165,-400],lf:[-55,0],rf:[55,0],hip:0,lean:10,tilt:.03},
 hold:{lh:[-88,-262],rh:[88,-262],lf:[-52,0],rf:[52,0],hip:0,lean:0,tilt:0},
 hips:{lh:[-62,-205],rh:[62,-205],lf:[-70,0],rf:[70,0],hip:0,lean:0,tilt:0},
 scared:{lh:[-122,-440],rh:[122,-440],lf:[-34,0],rf:[34,0],hip:14,lean:-6,tilt:-.03},
 point:{lh:[-90,-215],rh:[205,-380],lf:[-52,0],rf:[52,0],hip:0,lean:6,tilt:.03}};
const blend=(a,b,k)=>{const o={};for(const q in a)o[q]=Array.isArray(a[q])?[mix(a[q][0],b[q][0],k),mix(a[q][1],b[q][1],k)]:mix(a[q],b[q],k);return o};
// track(t,[[0,'stand'],[1.2,'cheer']]) springs from pose to pose
function track(t,ks,d=.3){let p={...POSE[ks[0][1]]||ks[0][1]};for(const[k,n]of ks.slice(1))if(t>k)p=blend(p,typeof n=='string'?POSE[n]:n,E.back((t-k)/d));return p}
function limb(a,b,L1,L2,dir,w){let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;const m=Math.min(d,(L1+L2)*.995);b=[a[0]+dx/d*m,a[1]+dy/d*m];const x=(L1*L1-L2*L2+m*m)/(2*m),h=Math.sqrt(Math.max(0,L1*L1-x*x))*dir;
  const j=[a[0]+dx/d*x-dy/d*h,a[1]+dy/d*x+dx/d*h];ink([a,[mix(a[0],j[0],.6),mix(a[1],j[1],.6)],j,[mix(j[0],b[0],.4),mix(j[1],b[1],.4)],b],{w,amp:1.3,col:limb.col});return b}
function face(f={},t=0,id=1){const[lx,ly]=f.look||[8,0],b=f.brow||[0,0,0,0],e=f.eye||'dot',bl=e=='dot'&&((t*1+id*.77)%2.9)<.11; // brow:[Llift,Ltilt,Rlift,Rtilt]
  for(const s of[-1,1]){const x=s*37+lx*1.7,y=-8+ly*1.4,i=s<0?0:2;
    if(e=='shades')continue; if(e=='happy'){ink([[x-17,y+6],[x,y-12],[x+17,y+6]],{w:7});continue}
    if(bl||e=='closed')line(x-13,y,x+13,y,{w:6}); else if(e=='wide'){oval(x,y,21,25,{fill:'#fff',w:5});c.fillStyle=INK;c.beginPath();c.arc(x+lx*.5,y+ly*.5,7,0,7);c.fill()}
    else{c.fillStyle=INK;c.beginPath();c.ellipse(x,y,8.5,13,0,0,7);c.fill()}
    const by=y-38-b[i],tl=-b[i+1]*s;line(x-20,by-tl,x+20,by+tl,{w:7})}
  if(e=='shades'){const y=-10;for(const s of[-1,1])poly([[s*8+lx,y-18],[s*70+lx,y-18],[s*62+lx,y+20],[s*16+lx,y+20]],{fill:INK,w:5});line(-70+lx,y-16,70+lx,y-16,{w:9})}
  const mx=lx*1.7,my=48+ly;switch(f.mouth||'flat'){
   case'flat':line(mx-22,my,mx+22,my-3,{w:6});break; case'frown':ink([[mx-26,my+10],[mx,my-6],[mx+26,my+8]],{w:6});break;
   case'smile':ink([[mx-32,my-8],[mx,my+16],[mx+34,my-10]],{w:6});break; case'smirk':ink([[mx-24,my+4],[mx+8,my+6],[mx+34,my-14]],{w:6});break;
   case'grin':ink([[mx-40,my-14],[mx,my-10],[mx+40,my-14],[mx+26,my+22],[mx,my+30],[mx-26,my+22]],{w:6,close:true,fill:'#fff',amp:1});break;
   case'o':oval(mx,my+4,13,17,{fill:INK,w:4});break; case'grit':rect(mx-28,my-10,56,22,{fill:'#fff',w:5});for(const q of[-10,9])line(mx+q,my-9,mx+q,my+11,{w:4});break;
   case'talk':oval(mx,my+2,18,4+13*Math.abs(Math.sin(t*17)),{fill:INK,w:4})}}
function man(o){const t=T,id=o.id||1,s=o.s||1,p=typeof(o.pose||'stand')=='string'?POSE[o.pose||'stand']:o.pose,br=Math.sin(t*3.1+id*2)*3,f=o.flip?-1:1;let hands;
  if(o.shadow!==false)shadow(o.x,(o.gy??o.y)+6,105*s);
  c.save();c.translate(o.x,o.y);c.rotate(o.rot||0);c.scale(s*f,s);limb.col=INK;
  const hip=[0,-180+p.hip],neck=[p.lean,-352+p.hip+br],sh=[p.lean*.9,neck[1]+26];
  const lf=limb(hip,[p.lf[0],p.lf[1]-8],92,92,1,9),rf=limb(hip,[p.rf[0],p.rf[1]-8],92,92,-1,9);
  for(const[q,d]of[[lf,-1],[rf,1]]){if(o.boots){at(q[0],q[1],0,[d*1.35,1.35],()=>{ink([[-20,-58],[0,-60],[20,-58],[20,-22],[44,-12],[52,6],[44,14],[0,15],[-22,14],[-22,-20]],{close:true,fill:o.boots,w:6,amp:1});line(-20,10,48,10,{w:8});ink([[-18,-58],[-14,-84],[10,-84],[16,-58]],{w:6})});}else oval(q[0]+d*9,q[1]+2,21,11,{fill:'#fff',w:6,amp:1})}
  ink([hip,[mix(hip[0],neck[0],.5)-4,mix(hip[1],neck[1],.5)],neck],{w:10});
  if(o.old)ink([[neck[0]-58,neck[1]+36],[neck[0]+58,neck[1]+36],[72,hip[1]+72],[0,hip[1]+82],[-72,hip[1]+72]],{close:true,fill:'#7A5BB5',w:7});
  const bend=p.bend||[1,-1],q1=[p.lh[0],p.lh[1]+br],q2=[p.rh[0],p.rh[1]+br];
  const lh=limb(sh,q1,98,98,bend[0],9),behind=o.front!=='rh';const rh=limb(sh,q2,98,98,bend[1],9);hands=[lh,rh];
  // head
  c.save();c.translate(neck[0]+p.lean*.4,neck[1]-100);c.rotate(p.tilt+Math.sin(t*2.2+id)*.012);
  if(o.old)for(const d of[-1,1])ink([[d*92,30],[d*150,40],[d*122,8],[d*168,-8],[d*126,-26],[d*150,-62],[d*98,-56]],{close:true,fill:'#C9CCD1',w:6});
  seed++;oval(0,0,108,108,{fill:'#fff',w:9});c.save();c.beginPath();c.arc(0,0,103,0,7);c.clip();c.fillStyle='rgba(0,0,0,.07)';c.beginPath();c.arc(0,0,125,0,7);c.arc(16,-20,116,0,7,true);c.fill();c.restore();
  if(o.old){for(const y of[-62,-76])ink([[-22,y],[0,y-5],[24,y]],{w:4});
    ink([[-84,42],[-62,34],[-30,30],[0,36],[30,30],[62,34],[84,42],[74,98],[44,112],[34,148],[6,126],[-18,156],[-36,114],[-72,100]],{close:true,fill:'#C9CCD1',w:6})}
  else{ink([[-14,-106],[-4,-134],[14,-128]],{w:6});ink([[4,-107],[22,-130],[34,-120]],{w:6})}
  if(o.old){const m=o.face?.mouth;c.save();c.translate(0,14);face({...o.face},t,id);c.restore()}else face(o.face,t,id);
  if(o.hat)o.hat();if(o.sweat)for(let i=0;i<3;i++){const k=(t*1.1+i/3)%1;c.globalAlpha=1-k;ink([[118+i*9,-60+k*90-14],[126+i*9,-60+k*90+4],[118+i*9,-60+k*90+10],[110+i*9,-60+k*90+4]],{close:true,fill:'#7CC7F2',w:4});c.globalAlpha=1}
  c.restore();if(o.held){MIR=f;o.held(lh,rh);MIR=1}
  for(const h of hands)oval(h[0],h[1],19,17,{fill:'#fff',w:6,amp:1});c.restore();
  return hands.map(h=>[o.x+h[0]*s*f,o.y+h[1]*s])}
// --- props ---
function book(x,y,s,rot=0,o={}){at(x,y,rot,s,()=>{poly([[-88,-118],[96,-118],[108,-104],[108,126],[-76,126],[-88,112]],{fill:'#fff',w:6});for(let i=1;i<3;i++)line(100+i*2,-100,100+i*2,118,{w:2});
  rect(-92,-122,184,236,{fill:o.col||OR,w:8});c.fillStyle='rgba(0,0,0,.16)';c.fillRect(-88,-118,26,228);line(-60,-118,-60,110,{w:4});
  if(o.title!==0){text(o.title||'?',18,o.by?-38:-6,(o.title||'?').length>1?46:150,{col:'#fff'})}if(o.by)text(o.by,18,72,o.bys||30,{col:'#fff'})})}
function openBook(x,y,s,rot,lines=1){at(x,y,rot,s,()=>{poly([[-150,-92],[150,-92],[150,96],[-150,96]],{fill:OR,w:7});for(const d of[-1,1]){ink([[0,-84],[d*70,-100],[d*138,-84],[d*138,82],[d*70,68],[0,84]],{close:true,fill:'#fff',w:6,amp:1});for(let i=0;i<6*lines;i++)line(d*24,-58+i*21,d*(118-hash(i,d+4)*40),-60+i*21,{w:4,col:'#777'})}line(0,-86,0,86,{w:6})})}
function door(x,y,s,o={}){const w=250,h=520,col=o.col||'#2E9E8F',k=o.open||0;at(x,y,0,s,()=>{rect(-w/2-18,-h-18,w+36,h+18,{fill:'#F6F1E7',w:8});rect(-w/2,-h,w,h,{fill:o.inside||'#20203A',w:7});if(o.behind){c.save();c.beginPath();c.rect(-w/2,-h,w,h);c.clip();o.behind();c.restore()}
  if(k<.98){const e=mix(w/2,-w/2-60,k),sk=k*46;poly([[-w/2,-h],[mix(w/2,-w/2+30,k),-h-sk*0+k*0-sk],[mix(w/2,-w/2+30,k),sk*.6],[-w/2,0]],{fill:col,w:7});if(k<.5){rect(-w/2+36,-h+44,(w-72)*(1-k),180,{w:5,col:'rgba(0,0,0,.45)'});rect(-w/2+36,-h+264,(w-72)*(1-k),200,{w:5,col:'rgba(0,0,0,.45)'})}oval(mix(w/2-26,-w/2+20,k),-h/2+12,12,12,{fill:'#F7D154',w:5})}})
  if(o.ground!==0)line(x-w*s*.95,y+2,x+w*s*.95,y+2,{w:7})}
function arrow(p,o={}){ink(p,{w:o.w||12,col:o.col});const[a,b]=[p[p.length-2],p[p.length-1]],r=Math.atan2(b[1]-a[1],b[0]-a[0]),l=o.l||38;for(const d of[-.55,.55])line(b[0],b[1],b[0]-Math.cos(r+d)*l,b[1]-Math.sin(r+d)*l,{w:o.w||12,col:o.col})}
function cross(x,y,r,k,col='#E23B2E'){if(k<=0)return;line(x-r,y-r,x-r+2*r*cl(k*2),y-r+2*r*cl(k*2),{w:22,col});if(k>.5)line(x+r,y-r,x+r-2*r*cl(k*2-1),y-r+2*r*cl(k*2-1),{w:22,col})}
const check=(x,y,s,k)=>k>0&&at(x,y,0,s*k,()=>{oval(0,0,42,42,{fill:'#37B24D',w:7});ink([[-18,0],[-5,16],[20,-15]],{w:10,col:'#fff'})});
// --- film ---
const SC=[],CUES=[];let WORDS=[],TITLE=['',''],DUR=0,CAP=[];
const w=i=>WORDS[i].s, cue=(t,s,v=1)=>CUES.push({t:+t.toFixed(3),s,v});
const scene=(t,bg,draw,o={})=>SC.push({t,bg,draw,...o});
function captions(){let cur=[],len=0;const flush=()=>{if(cur.length)CAP.push(cur);cur=[];len=0};WORDS.forEach((x,i)=>{if(len+x.w.length>16&&cur.length)flush();cur.push({...x,i});len+=x.w.length+1;if(/[.,!?]["”]?$|\.\.\.$/.test(x.w))flush()});flush()}
function drawAt(t){T=t;boil=Math.floor(t*8)%4;seed=0;c.setTransform(1,0,0,1,0,0);c.fillStyle='#000';c.fillRect(0,0,W,H);
  let i=0;while(i+1<SC.length&&SC[i+1].t<=t)i++;const s=SC[i],l=t-s.t,end=SC[i+1]?.t??DUR,cam=s.cam?s.cam(t):{};
  c.save();c.beginPath();c.rect(0,ST,W,SH);c.clip();c.translate(0,ST);c.fillStyle=typeof s.bg=='function'?s.bg(t):s.bg;c.fillRect(0,0,W,SH);
  const z=(cam.z||1)*(1+(s.punch??.07)*(1-E.out(l/.22)))*(1+.02*(l/(end-s.t))),fx=cam.x??W/2,fy=cam.y??SH/2;c.translate(W/2+(cam.dx||0),SH/2+(cam.dy||0));c.scale(z,z);c.rotate(cam.r||0);c.translate(-fx,-fy);s.draw(t,l,end);c.restore();
  // title bar
  if(!WD){c.font='900 64px Nunito';c.textBaseline='alphabetic';c.textAlign='left';const a=TITLE[0]+' ',wa=c.measureText(a).width,wt=wa+c.measureText(TITLE[1]).width,k=Math.min(1,1000/wt);c.save();c.translate(540-wt*k/2,ST-28);c.scale(k,k);c.fillStyle='#F07E26';c.fillText(a,0,0);c.fillStyle='#fff';c.fillText(TITLE[1],wa,0);c.restore()}
  // captions
  const g=CAP.findLast(g=>g[0].s<=t);if(g&&t<g[g.length-1].e+.35){c.font='900 82px Nunito';const sp=c.measureText(' ').width,ws=g.map(x=>c.measureText(x.w).width),tot=ws.reduce((a,b)=>a+b,0)+sp*(g.length-1),kk=Math.min(1,960/tot)*mix(.86,1,E.back((t-g[0].s)/.14))*(WD?.78:1);c.save();c.translate(W/2,WD?1012:ST+1068);c.scale(kk,kk);c.textBaseline='middle';let x=-tot/2;g.forEach((q,j)=>{const on=t>=q.s&&(j==g.length-1||t<g[j+1].s);c.lineJoin='round';c.lineWidth=20;c.strokeStyle='#000';c.strokeText(q.w,x,0);c.fillStyle=on?'#FFE135':'#fff';c.fillText(q.w,x,0);x+=ws[j]+sp});c.restore()}}
