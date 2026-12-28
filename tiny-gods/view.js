{ // The picture, the controls and the book. Reads S, never changes it except through T (the powers).
const $=i=>document.getElementById(i),cv=$('map'),c=cv.getContext('2d'),P=8,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const mk=(w,h)=>{const k=document.createElement('canvas');k.width=w;k.height=h;return[k,k.getContext('2d')]};
const [ground,gc]=mk(W*P,H*P),[terr,tc]=mk(W*P,H*P);
const hash=(x,y)=>{let h=(x*374761393+y*668265263)|0;h=(h^(h>>>13))*1274126177|0;return((h^(h>>>16))>>>0)/4294967296};
const BAY=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v=>v/16-.47);
const hex=s=>[parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)];
const SEAC=['#8fe0cd','#4fc0ba','#2ba0a8','#1c8296','#156a84','#115670','#0d4560'].map(hex),SAND=hex('#f1d79a'),GR=['#d8bf6a','#a9bf58','#7db454','#559f4d','#3f8a4c'].map(hex),HILL=['#a39a5e','#7f9157'].map(hex),ROCK=['#8b7f86','#a89ca0'].map(hex),SNOW=hex('#f6f3ff'),ASH=hex('#4d3b48'),ASH2=hex('#6e5662');
const det=new Float32Array(256*256);{const n=noise();for(let y=0;y<256;y++)for(let x=0;x<256;x++)det[y*256+x]=n(x/4,y/4)*.6+n(x/2,y/2)*.4-.5}
function elev(px,py){const x=px/P-.5,y=py/P-.5,a=clamp(Math.floor(x),0,W-2),b=clamp(Math.floor(y),0,H-2),u=clamp(x-a,0,1),v=clamp(y-b,0,1),i=b*W+a;return(E[i]*(1-u)+E[i+1]*u)*(1-v)+(E[i+W]*(1-u)+E[i+W+1]*u)*v+det[(py&255)*256+(px&255)]*.022}
function paint(x0,y0,x1,y1){x0=clamp(x0,0,W);y0=clamp(y0,0,H);x1=clamp(x1,0,W);y1=clamp(y1,0,H);const w=(x1-x0)*P,h=(y1-y0)*P;if(w<1||h<1)return;
  const im=gc.createImageData(w,h),d=im.data,ev=new Float32Array((w+2)*(h+2));for(let y=0;y<h+2;y++)for(let x=0;x<w+2;x++)ev[y*(w+2)+x]=elev(x0*P+x-1,y0*P+y-1);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const X=x0*P+x,Y=y0*P+y,q=(y+1)*(w+2)+x+1,e=ev[q],b=BAY[(Y&3)*4+(X&3)],i=(Y/P|0)*W+(X/P|0);let k,s=0;
    if(e<SEA){const z=(SEA-e)*24+b*.9;k=SEAC[clamp(Math.floor(z<.35?0:z+.6),0,6)]}
    else{s=(ev[q-w-3]-ev[q+w+3])*-9;s=Math.round(clamp(s*3+b,-2,2))*.075;
      if(e<SEA+.014)k=SAND;else if(e>.84+b*.03)k=SNOW;else if(e>.73+b*.04)k=ROCK[b>0?1:0];else if(e>.61+b*.05)k=HILL[M[i]>.45+b*.3?1:0];else k=GR[clamp(Math.floor(clamp(M[i]+G[i]*.18,0,1)*5+b*1.1),0,4)]}
    const jx=det[((Y+90)&255)*256+(X&255)]*22,jy=det[(Y&255)*256+((X+130)&255)]*22,sc=SC[at((X+jx)/P,(Y+jy)/P)];if(e>=SEA&&sc>.12&&sc+b*.6>.42){k=e>.7?ASH2:ASH;s*=2.6}const o=(y*w+x)*4;d[o]=k[0]*(1+s);d[o+1]=k[1]*(1+s);d[o+2]=k[2]*(1+s*.8);d[o+3]=255}
  gc.putImageData(im,x0*P,y0*P);gc.save();gc.beginPath();gc.rect(x0*P,y0*P,w,h);gc.clip();
  for(let y=Math.max(0,y0-1);y<Math.min(H,y1+2);y++)for(let x=Math.max(0,x0-1);x<Math.min(W,x1+1);x++){const i=y*W+x,X=x*P,Y=y*P;
    if(WR[i]>6&&E[i]>=SEA){gc.fillStyle='#dcb878';gc.fillRect(X+2,Y+3,4,3);for(const[a,b]of[[1,0],[0,1],[1,1],[-1,1]]){const j=i+a+b*W;if(WR[j]>6&&E[j]>=SEA)for(let k=1;k<P;k++)gc.fillRect(X+3+a*k,Y+3+b*k,3,3)}}
    if(O[i]===2){const v=hash(x,y),A=v<.4?['#e9c64c','#c99a34']:v<.75?['#8cc24a','#5f9a3c']:['#c77b46','#a45d38'];gc.fillStyle=A[0];gc.fillRect(X,Y,P,P);gc.fillStyle=A[1];for(let k=0;k<4;k++)v<.55?gc.fillRect(X,Y+k*2,P,1):gc.fillRect(X+k*2,Y,1,P)}
    if(F[i]){const n=F[i];for(let k=0;k<n;k++){const a=hash(x*3+k,y*7),b=hash(x*5,y*3+k);tree(X+a*5|0,Y+1+b*5|0,E[i]>.57||M[i]>.8?1:0,b)}}}
  gc.restore()}
function tree(x,y,pine,v){gc.fillStyle='#1d3b3a55';gc.fillRect(x,y+1,6,2);if(pine){gc.fillStyle='#1f5a4a';gc.fillRect(x+2,y-6,1,2);gc.fillRect(x+1,y-4,3,2);gc.fillRect(x,y-2,5,3);gc.fillStyle='#37805a';gc.fillRect(x+1,y-4,1,1);gc.fillRect(x,y-2,2,1)}
  else{gc.fillStyle='#5b3a2c';gc.fillRect(x+2,y,1,2);gc.fillStyle=v<.12?'#c9643a':'#2f7445';gc.fillRect(x,y-4,5,4);gc.fillRect(x+1,y-5,3,6);gc.fillStyle=v<.12?'#f09a4e':'#5fa953';gc.fillRect(x+1,y-4,2,2)}}
V.paint=(x,y,r)=>paint(x-r,y-r,x+r+1,y+r+1);
function borders(){tc.clearRect(0,0,W*P,H*P);const own=i=>{const t=S.towns[OW[i]];return t?t.r:0};for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x,o=own(i);if(!o||!S.realms[o])continue;tc.fillStyle=S.realms[o].col;tc.globalAlpha=.13;tc.fillRect(x*P,y*P,P,P);tc.globalAlpha=.85;if(own(i-1)!==o)tc.fillRect(x*P,y*P,1,P);if(own(i+1)!==o)tc.fillRect(x*P+P-1,y*P,1,P);if(own(i-W)!==o)tc.fillRect(x*P,y*P,P,1);if(own(i+W)!==o)tc.fillRect(x*P,y*P+P-1,P,1)}tc.globalAlpha=1}
// buildings, one small drawing per kind, age and realm colour
const cache={};
function hut(b,col){const l=b.k?b.l:b.l,key=b.k+'_'+(b.k===4?0:l)+'_'+b.v+col;if(cache[key])return cache[key];const[k,g]=mk(20,30),f=(q,x,y,w,h)=>{g.fillStyle=q;g.fillRect(x,30-y-h,w,h)};
  f('#1a203a55',4,0,14,2);
  if(b.k===1){f('#f3e9df',4,0,12,6);f('#cdbccb',12,0,4,6);for(let i=0;i<6;i++)f(col,3+i,6+i,14-i*2,1);f('#ffcf3a',9,12,2,4);f('#ffcf3a',8,14,4,1);f('#4b2b4a',9,0,2,4)}
  else if(b.k===2){f('#b9aebb',3,0,14,8);f('#8f8296',13,0,4,8);f('#c9bfca',2,8,5,5);f('#c9bfca',13,8,5,5);for(const x of[2,5,13,16])f('#c9bfca',x,13,2,2);f('#3d2440',8,0,4,5);f('#5b4a3a',10,8,1,13);f(col,11,16,6,4)}
  else if(b.k===4){f('#e8dff0',6,0,8,5);f('#f7f1ff',7,5,6,8);f('#d3c5e0',11,5,2,8);f('#e8dff0',8,13,4,8);f(col,7,21,6,2);f('#ffcf3a',9,23,2,5);f('#3d2440',9,0,2,3)}
  else if(l===0){f('#c79a5c',6,0,8,3);f('#e3bd72',5,3,10,2);f('#d0a35a',6,5,8,1);f('#e3bd72',7,6,6,1);f('#4b2f2a',9,0,2,3)}
  else if(l<3){f('#8a5a3c',5,0,10,4);f('#6d432f',12,0,3,4);f(col,4,4,12,2);f(col,5,6,10,1);f(col,7,7,6,1);f('#00000033',11,4,5,3);f('#35201f',7,0,2,3)}
  else if(l<5){const h=5+b.v;f('#e9dcc9',5,0,10,h);f('#c4b3ab',12,0,3,h);f(col,4,h,12,2);f(col,5,h+2,10,2);f(col,7,h+4,6,1);f('#00000033',11,h,5,4);f('#4b2f3a',9,0,2,3);f('#5b6f8f',6,h-3,2,2)}
  else if(l<7){const h=8+b.v*2;f('#b8604a',5,0,10,h);f('#8f4540',12,0,3,h);f(col,4,h,12,2);f('#6b3a3c',12,h+2,2,4);for(let y=2;y<h-1;y+=3){f('#f0d9a0',6,y,2,2);f('#f0d9a0',9,y,2,2)}}
  else{const h=10+b.v*5;f('#7fa0b8',5,0,10,h);f('#587a96',12,0,3,h);f(col,5,h,10,1);for(let y=2;y<h-1;y+=3)for(let x=6;x<12;x+=2)f('#e8f6ff',x,y,1,2)}
  return cache[key]=k}
let glow;{const[k,g]=mk(32,32),q=g.createRadialGradient(16,16,0,16,16,16);q.addColorStop(0,'#ffd98acc');q.addColorStop(.35,'#ffb35255');q.addColorStop(1,'#ff9a3000');g.fillStyle=q;g.fillRect(0,0,32,32);glow=k}
let cloud;{const[k,g]=mk(180,80);for(let i=0;i<16;i++){const x=30+i*8,y=40+Math.sin(i*2.3)*13,r=18+(i*7%11),q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'#fff6');q.addColorStop(1,'#fff0');g.fillStyle=q;g.fillRect(0,0,180,80)}cloud=k}
// camera
const cam={x:W*P/2,y:H*P/2,z:1,tx:null};let vw=1,vh=1,dpr=1;
const minZ=()=>Math.max(vw/(W*P),vh/(H*P));
function keep(){cam.z=clamp(cam.z,minZ(),9);const a=vw/2/cam.z,b=vh/2/cam.z;cam.x=clamp(cam.x,a,W*P-a);cam.y=clamp(cam.y,b,H*P-b)}
function size(){const r=$('stage').getBoundingClientRect();vw=r.width||1;vh=r.height||1;dpr=Math.min(devicePixelRatio||1,2);cv.width=vw*dpr;cv.height=vh*dpr;keep()}
const ro=new ResizeObserver(size);ro.observe($('stage'));
const toW=(sx,sy)=>[(cam.x+(sx-vw/2)/cam.z)/P,(cam.y+(sy-vh/2)/cam.z)/P];
const fly=(x,y,z)=>{cam.tx=x*P;cam.ty=y*P;cam.tz=z||Math.max(cam.z,3)};
// effects
let fx=[],shake=0,flash=0,follow=0;const bits=(n,f)=>{for(let i=0;i<n&&fx.length<1500;i++)fx.push(f(i))};
V.fx=(k,x,y,d)=>{x*=P;y*=P;if(quiet)return;
  if(k==='hit')bits(3,()=>({x,y,vx:rnd()*50-25,vy:-rnd()*40,g:120,l:.3,c:pick(['#fff','#ffcf3a','#e2394b']),s:1}));
  else if(k==='soul'){if(speed<9||rnd()<.3)bits(1,()=>({x,y:y-4,vx:rnd()*4-2,vy:-14,g:0,l:1.3,c:'#fff',s:1.6}))}
  else if(k==='heart'){if(speed<9)bits(1,()=>({x,y:y-6,vx:0,vy:-8,g:0,l:.9,c:'#ff7fae',s:1.6}))}
  else if(k==='fire')bits(speed<9?3:1,()=>({x:x+rnd()*6-3,y:y-rnd()*4,vx:rnd()*6-1,vy:-16-rnd()*22,g:-8,l:.5+rnd()*.7,c:pick(['#ffe27a','#ff9a30','#ff5a2a','#5a4456']),s:1+rnd()*2}));
  else if(k==='blast'){flash=.7;fx.push({ring:1,x,y,l:.9,m:.9,R:90});bits(170,()=>{const a=rnd()*6.28,v=30+rnd()*170;return{x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.7-60,g:160,l:.6+rnd()*1.2,c:pick(['#fff3b0','#ffb13a','#ff5a2a','#3a2c38','#6b5560']),s:1+rnd()*3}})}
  else if(k==='bolt'){flash=.45;const p=[[x,y]];let a=x;for(let i=1;i<14;i++){a+=rnd()*22-11;p.push([a,y-i*22])}fx.push({bolt:p,l:.35,m:.35,x,y});bits(24,()=>({x,y,vx:rnd()*100-50,vy:-rnd()*90,g:200,l:.5,c:'#fff7c0',s:1.5}))}
  else if(k==='miasma')bits(90,()=>{const a=rnd()*6.28,r=rnd()*30;return{x:x+Math.cos(a)*r,y:y+Math.sin(a)*r*.7,vx:rnd()*8-4,vy:-rnd()*9,g:0,l:1+rnd()*1.6,c:pick(['#b7e04b','#7f9a2f','#d7f27a']),s:2+rnd()*2}});
  else if(k==='rain')bits(130,()=>({x:x+rnd()*90-45,y:y+rnd()*70-80,vx:-14,vy:150,g:0,l:.25+rnd()*.45,c:'#d8f6ff',s:1,h:5}));
  else if(k==='holy')bits(70,()=>{const a=rnd()*6.28,r=8+rnd()*34;return{x:x+Math.cos(a)*r,y:y+Math.sin(a)*r*.6,vx:0,vy:-12-rnd()*26,g:0,l:.8+rnd()*1.1,c:pick(['#fff','#ffcf3a','#fff0b0']),s:1+rnd()*1.5}});
  else if(k==='flood')fx.push({sea:d,x,y,l:2.6,m:2.6})};
V.shake=n=>{if(!calm&&!quiet)shake=n};
let hintT=0;V.pulse=s=>{$('hint').textContent=s;$('hint').hidden=false;hintT=performance.now()+3200};
// sound, all made on the spot
let ac=null,mute=false,quiet=true;function snd(k){if(mute||quiet||!ac)return;const t=ac.currentTime,out=ac.createGain();out.connect(ac.destination);
  const nz=(dur,f0,f1,g,ty='lowpass')=>{const b=ac.createBuffer(1,ac.sampleRate*dur,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=rnd()*2-1;const s=ac.createBufferSource(),f=ac.createBiquadFilter(),v=ac.createGain();s.buffer=b;f.type=ty;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+dur);v.gain.setValueAtTime(g,t);v.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f).connect(v).connect(out);s.start(t)};
  const tn=(f,at,dur,g,ty='sine',f2)=>{const o=ac.createOscillator(),v=ac.createGain();o.type=ty;o.frequency.setValueAtTime(f,t+at);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+at+dur);v.gain.setValueAtTime(.0001,t+at);v.gain.linearRampToValueAtTime(g,t+at+dur*.12);v.gain.exponentialRampToValueAtTime(.001,t+at+dur);o.connect(v).connect(out);o.start(t+at);o.stop(t+at+dur)};
  if(k==='boom'){nz(2.2,900,50,.8);tn(90,0,1.6,.6,'sine',28)}else if(k==='crack'){nz(.18,6000,1500,.5,'highpass');nz(1.6,600,60,.5)}else if(k==='rain')nz(.8,5000,2500,.06,'highpass');else if(k==='wash')nz(2.6,300,1400,.4);
  else if(k==='low'){tn(82,0,1.8,.2,'sawtooth',61);tn(87,0,1.8,.14,'sawtooth',64)}else if(k==='choir')[262,330,392,523].forEach((f,i)=>tn(f,i*.09,1.8,.08,'triangle'));else if(k==='horn'){tn(147,0,.7,.07,'sawtooth');tn(220,.35,1,.07,'sawtooth')}else if(k==='fallstar')tn(1400,0,1.1,.1,'sine',160)}
V.sound=k=>{if(k==='horn'&&speed>3)return;snd(k)};
// frame
let speed=1,acc=0,last=0,clock=20,busy=false;const items=[];
function draw(dt,now){const z=cam.z*dpr;let ox=0,oy=0;if(shake>.2){ox=(rnd()-.5)*shake;oy=(rnd()-.5)*shake;shake*=Math.pow(.02,dt)}
  c.setTransform(1,0,0,1,0,0);c.imageSmoothingEnabled=false;const L=vw*dpr/2-cam.x*z+ox*dpr,U=vh*dpr/2-cam.y*z+oy*dpr;c.setTransform(z,0,0,z,L,U);
  const[x0,y0]=toW(0,0),[x1,y1]=toW(vw,vh);c.fillStyle='#0d4560';c.fillRect(x0*P-20,y0*P-20,(x1-x0)*P+40,(y1-y0)*P+40);c.drawImage(ground,0,0);c.drawImage(terr,0,0);
  c.fillStyle='#e6fff6';for(let k=0;k<420;k++){const x=hash(k,1)*W,y=hash(k,2)*H;if(x<x0||x>x1||y<y0||y>y1)continue;const s=Math.sin(now*.0011+k*1.7);if(s>.45&&E[at(x,y)]<SEA-.02){c.globalAlpha=(s-.45)*.9;c.fillRect(x*P|0,y*P|0,3+k%4,1)}}c.globalAlpha=1;
  for(const k in S.lava){const i=+k,x=i%W,y=i/W|0;c.fillStyle=S.lava[k]>16?(hash(i,now/160|0)<.4?'#ffd34d':'#ff7a22'):'#b8321f';c.fillRect(x*P,y*P,P,P);c.fillStyle='#ff4a1c';c.fillRect(x*P+(hash(i,3)*5|0),y*P+(hash(i,4)*5|0),3,2)}
  items.length=0;for(const t of towns()){const r=S.realms[t.r],col=r?r.col:'#999';if(t.x<x0-12||t.x>x1+12||t.y<y0-12||t.y>y1+12)continue;for(const b of t.b)items.push({y:b.y+.95,bl:b,col})}
  for(const p of S.people)if(p.x>x0-1&&p.x<x1+1&&p.y>y0-1&&p.y<y1+2)items.push(p);items.sort((a,b)=>a.y-b.y);
  for(const q of items){if(q.bl){const b=q.bl,g=clamp((S.tick-b.g)/25,.15,1),k=hut(b,q.col);const h=Math.ceil(26*g);c.drawImage(k,0,30-h,20,h,b.x*P-6,b.y*P+9-h,20,h);continue}
    const p=q,t=S.towns[p.t],r=t&&S.realms[t.r],x=p.x*P,y=p.y*P,i=at(p.x,p.y),mv=p.pa||p.w<=0,bob=mv&&Math.sin(now*.02+p.i)>0?.7:0,kid=age(p)<13;
    if(p.pa&&!land(i)){c.fillStyle='#6d3f2a';c.fillRect(x-4,y,8,2);c.fillRect(x-3,y+2,6,1);c.fillStyle='#fff6e4';c.fillRect(x-1,y-7,4,5);c.fillStyle=r?r.col:'#999';c.fillRect(x-1,y-5,4,1);c.fillStyle='#e6fff6';c.fillRect(x-5,y+3,3,1);continue}
    c.fillStyle='#1a203a44';c.fillRect(x-1.5,y,4,1);const Y=y-bob;c.fillStyle=p.sk?'#b7e04b':p.r===3||p.r===5?'#fff':r?r.col:'#bbb';c.fillRect(x-1,Y-(kid?2:3),2.4,kid?2:3);c.fillStyle=p.sk?'#8fae3a':['#f6cfa6','#c98d62','#8a5a40','#e6b184'][p.i&3];c.fillRect(x-.8,Y-(kid?3.6:5),2,2);
    if(p.r===1){c.fillStyle='#e9eef5';c.fillRect(x+1.8,Y-7,.8,7);c.fillStyle='#55586b';c.fillRect(x-1,Y-5.6,2.4,1)}else if(p.r===2){c.fillStyle='#7a4a2c';c.fillRect(x-2.6,Y-3.6,1.8,2.4)}else if(p.r===5){c.fillStyle='#ffcf3a';c.fillRect(x-1.6,Y-7,3.6,.9)}else if(p.r===4){c.fillStyle='#e3bd72';c.fillRect(x-2.4,Y-4.4,1.6,1.6)}
    if(r&&r.ru===p.i){c.fillStyle='#ffcf3a';c.fillRect(x-1.2,Y-6.2,2.8,1.1);c.fillRect(x-1.2,Y-7,.7,1);c.fillRect(x+.9,Y-7,.7,1)}
    if(p.i===follow){c.strokeStyle='#ffcf3a';c.lineWidth=.8;c.beginPath();c.ellipse(x,y,5,2.6,0,0,7);c.stroke()}}
  // night
  const day=Math.sin(clock/110*6.283),nt=clamp(-day*1.5-.25,0,1);if(nt>0){c.fillStyle=`rgba(18,12,62,${nt*.52})`;c.fillRect(x0*P-20,y0*P-20,(x1-x0)*P+40,(y1-y0)*P+40);c.globalCompositeOperation='lighter';c.globalAlpha=nt;
    for(const q of items)if(q.bl){const b=q.bl,s=(b.k?30:18)+b.l*1.6,fl=1+Math.sin(now*.004+b.x*7)*.06;c.drawImage(glow,b.x*P+4-s/2*fl,b.y*P+3-s/2*fl,s*fl,s*fl)}c.globalAlpha=1;c.globalCompositeOperation='source-over'}
  // sky and effects
  if(cam.z<4)for(let k=0;k<6;k++){const x=((hash(k,9)*W*P+now*.006*(1+k%3*.4))%(W*P+400))-200,y=hash(k,8)*H*P;c.globalAlpha=.8*clamp((4-cam.z)/2,0,1);c.imageSmoothingEnabled=true;c.drawImage(cloud,x,y,260,110)}c.globalAlpha=1;c.imageSmoothingEnabled=false;
  for(const q of S.queue)if(q.k==='meteor'){const u=clamp((performance.now()-(q.st||now))/1100,0,1),X=q.x*P+(1-u)*260,Y=q.y*P-(1-u)*420;c.globalAlpha=.3*u;c.fillStyle='#1a0722';c.beginPath();c.ellipse(q.x*P,q.y*P,32*u,18*u,0,0,7);c.fill();c.globalAlpha=1;for(let k=9;k>=0;k--){c.fillStyle=['#fff3b0','#ffcf3a','#ff9a30','#ff5a2a'][Math.min(3,k/2.4|0)];c.globalAlpha=1-k*.09;const s=13-k;c.fillRect(X+k*8-s/2,Y-k*13-s/2,s,s)}c.globalAlpha=1;c.fillStyle='#4a2f3a';c.fillRect(X-5,Y-5,10,10)}
  fx=fx.filter(f=>(f.l-=dt)>0);for(const f of fx){
    if(f.ring){const u=1-f.l/f.m;c.strokeStyle='#fff3b0';c.globalAlpha=1-u;c.lineWidth=6*(1-u)+1;c.beginPath();c.ellipse(f.x,f.y,f.R*u,f.R*u*.65,0,0,7);c.stroke()}
    else if(f.bolt){c.strokeStyle='#fffbe0';c.globalAlpha=f.l/f.m;c.lineWidth=2.4;c.beginPath();f.bolt.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.stroke()}
    else if(f.sea){const u=1-f.l/f.m;c.globalAlpha=.8*Math.min(1,f.l);for(const i of f.sea){const x=i%W,y=i/W|0,d=Math.hypot(x*P-f.x,y*P-f.y)/110;if(d<u*3){c.fillStyle=Math.abs(d-u*3)<.2?'#e6fff6':(x+y+(now/200|0))%5?'#2ba0a8':'#4fc0ba';c.fillRect(x*P,y*P,P,P)}}}
    else{f.vy+=f.g*dt;f.x+=f.vx*dt;f.y+=f.vy*dt;c.globalAlpha=clamp(f.l*2,0,1);c.fillStyle=f.c;c.fillRect(f.x-f.s/2,f.y-f.s/2,f.s,f.h||f.s)}}c.globalAlpha=1;
  // names, in screen space
  c.setTransform(dpr,0,0,dpr,0,0);const used=[];const ts=towns().filter(t=>t.x>x0&&t.x<x1&&t.y>y0&&t.y<y1+3).sort((a,b)=>b.pop-a.pop);
  for(const t of ts){const r=S.realms[t.r];if(!r)continue;const main=r.cap===t.i,s=clamp(13+t.pop*.09+(main?3:0)+cam.z,14,24);c.font=`600 ${s}px Grenze,Georgia,serif`;const w=c.measureText(t.n).width+(main?14:0),x=(t.x*P-cam.x)*cam.z+vw/2+ox,y=(t.y*P-cam.y)*cam.z+vh/2+oy-22-Math.sqrt(t.pop)*cam.z*1.6;
    if(used.some(u=>Math.abs(u[0]-x)<(u[2]+w)/2+6&&Math.abs(u[1]-y)<s+3))continue;used.push([x,y,w]);c.textAlign='left';c.textBaseline='middle';const X=x-w/2;c.lineJoin='round';c.lineWidth=5;c.strokeStyle='#2b1036';c.strokeText(t.n,X+(main?14:0),y);if(main){c.fillStyle='#2b1036';c.fillRect(X-2,y-8,13,16);c.fillStyle=r.col;c.fillRect(X,y-6,9,12)}c.fillStyle='#fdeaf2';c.fillText(t.n,X+(main?14:0),y)}
  if(flash>0){c.fillStyle=`rgba(255,246,214,${calm?flash*.3:flash})`;c.fillRect(0,0,vw,vh);flash-=dt*2}
  if(tool!=='watch'&&mouse){const rad={rain:5.4,meteor:4.3,volcano:6,flood:13,plague:4,raise:3.6,sink:3.6}[tool]||2;c.strokeStyle='#ffcf3a';c.lineWidth=2;c.setLineDash([6,5]);c.beginPath();c.ellipse(mouse[0],mouse[1],rad*P*cam.z,rad*P*cam.z,0,0,7);c.stroke();c.setLineDash([])}}
let ui=0,saveT=0,terrT=0;
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.06,(now-last)/1000||0);last=now;if(busy||!S)return;
  if(!$('speak').open){acc+=dt*25*speed;const t0=performance.now();while(acc>=1){step();acc--;if(performance.now()-t0>13){acc=0;break}}if(speed)clock+=dt}
  if(S.queue.length&&!speed)for(const q of S.queue.slice())if(performance.now()-(q.st||0)>1100){S.queue.splice(S.queue.indexOf(q),1);T[q.k](q.x,q.y)}
  if(S.terr===2&&now>terrT){borders();S.terr=0;terrT=now+500}
  if(follow){const p=S.people.find(p=>p.i===follow);if(p){cam.x+=(p.x*P-cam.x)*Math.min(1,dt*4);cam.y+=(p.y*P-cam.y)*Math.min(1,dt*4)}}
  if(cam.tx!==null){const u=Math.min(1,dt*(calm?60:4));cam.x+=(cam.tx-cam.x)*u;cam.y+=(cam.ty-cam.y)*u;cam.z+=(cam.tz-cam.z)*u;if(Math.abs(cam.tx-cam.x)+Math.abs(cam.ty-cam.y)<2&&Math.abs(cam.tz-cam.z)<.03)cam.tx=null}
  const kx=(keys.ArrowRight||0)-(keys.ArrowLeft||0),ky=(keys.ArrowDown||0)-(keys.ArrowUp||0);if(kx||ky){cam.x+=kx*500*dt/cam.z;cam.y+=ky*500*dt/cam.z;cam.tx=null;follow=0}
  keep();draw(dt,now);if(now>ui){ui=now+400;hud();card();if(dirty||tab!=='book')side()}if(hintT&&now>hintT){hintT=0;hint()}if(now>saveT){saveT=now+20000;store()}}
// words around the map
const esc=s=>String(s).replace(/[&<>"']/g,m=>'&#'+m.charCodeAt(0)+';');let dirty=true;V.logged=()=>{dirty=true};
function hud(){$('year').textContent='Year '+year();$('pop').textContent=`${plural(S.people.length,'soul')} in ${plural(towns().length,'town')}`;const f=faiths().sort((a,b)=>b.pop-a.pop)[0],m=S.love+S.fear<3?'and are not sure about you':S.fear>S.love*1.6?'and hide when it thunders':S.love>S.fear*1.6?'and leave you bread':'and never know what to expect';
  $('god').textContent=f?`They call you ${f.god}, ${m}`:S.acts.length?'They suspect something':'No one knows you exist yet';
  const e=S.log[S.log.length-1];if(e)$('open').firstChild.textContent=e.s}
let sel=null;const JOB=['','Soldier','Trader','Missionary','Settler','Prophet'],HOME=['huts of straw','timber houses','timber halls','stone houses','stone streets','brick rows','brick and smoke','glass towers'];
function quip(p,t){const h=p.i%4,g=deity(t),a=age(p);if(p.sk)return['Is it warm in here?','It’s only a cough.','Don’t come closer.','I can hear bees.'][h];if(p.r===1)return['They said it would be over by harvest.','My boots are someone else’s.','I have never seen the other side up close.','I’d rather be fishing.'][h];if(p.r===5)return'I only said what I was told to say.';if(p.r===4)return'It has to be better than the last place.';if(p.r===2)return'Three spoons for a goat. That’s fair.';
  if(a<13)return['I’m going to be a boat.','There’s a face in the clouds.','I found a bone!','Why do we die?'][h];if(t.un>35)return'Somebody ought to do something about the king.';if(t.pop>t.cap*1.2)return'Is there any bread left?';if(g&&p.f===t.f)return S.fear>S.love?`If I am very quiet, ${g} won’t notice me.`:`${cap(g)} was kind this year.`;if(a>55)return'It was all fields when I was young.';return['The barley looks good.','I had that dream again.','My neighbour’s goat knows something.','Do you ever feel watched?'][h]}
function card(){const k=$('card');if(!sel){k.hidden=true;return}let h='';if(sel.p){const p=S.people.find(p=>p.i===sel.p);if(!p){h=`<h2>${esc(sel.n)}</h2><p>Died in year ${sel.end=sel.end||year()}.</p><q>The world went on without a pause.</q>`;follow=0}else{const t=town(p.t),r=t&&realm(t.r),ru=r&&r.ru===p.i,f=faith(p.f),kids=S.people.filter(q=>q.par===p.n&&q.b>p.b&&q.t===p.t).length;sel.n=p.n;
      h=`<h2>${esc(ru?titled(r,p):p.n)}</h2><p>${ru?`Ruler of ${esc(r.name)}, thought ${r.trait}`:JOB[p.r]||(age(p)<13?'Child':'Farmer')}, aged ${Math.floor(age(p))}, of ${t?esc(t.n):'nowhere'}. ${p.par?'Child of '+esc(p.par)+'. ':''}${kids?plural(kids,'living child','living children')+'. ':''}${f?'Prays to '+esc(f.god)+'.':'Prays to nobody.'}${p.sk?' Sick.':''}</p>${t?`<q>${esc(quip(p,t))}</q>`:''}<button class="go" id="fol">${follow===p.i?'Stop following':'Follow this life'}</button>`}}
  else{const t=town(sel.t);if(!t){h=`<h2>${esc(sel.n)}</h2><p>Only foundations now.</p>`}else{const r=realm(t.r),f=faith(t.f);sel.n=t.n;h=`<h2>${esc(t.n)}</h2><p>${plural(t.pop,'soul')} in ${HOME[r?r.tier:0]}. Founded in year ${t.born}, now part of ${r?esc(r.name):'no realm'}${r&&r.cap===t.i?', and its capital':''}.</p><p>${f?'Mostly prays to '+esc(f.god)+'.':'No temple, no god.'} ${t.un>35?'The mood is ugly.':t.pop>t.cap*1.2?'There is not enough bread.':'The mood is calm.'}</p>`}}
  h+='<button class="x" id="cx" aria-label="Close">×</button>';if(k.dataset.h!==h){k.innerHTML=k.dataset.h=h}k.hidden=false}
$('card').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='cx'){sel=null;follow=0}else{follow=follow?0:sel.p;if(follow){cam.z=Math.max(cam.z,4.5);cam.tx=null}}card()};
let tab='book';const TABS=[['book','History'],['realms','Realms'],['faiths','Faiths']];
$('tabs').innerHTML=TABS.map(([k,n])=>`<button role="tab" data-k="${k}">${n}</button>`).join('');$('tabs').onclick=e=>{const b=e.target.closest('button');if(b){tab=b.dataset.k;$('body').scrollTop=0;side()}};
const roman=n=>{let s='';for(const[v,r]of[[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(n>=v){s+=r;n-=v}return s};
let html='';function side(){dirty=false;for(const b of $('tabs').children)b.setAttribute('aria-selected',b.dataset.k===tab);$('sub').textContent=S.tier<2?'As remembered by grandmothers':S.tier<5?'As copied out by tired monks':'As printed, with corrections';let h='';
  if(tab==='book'){const es=S.log.slice(-240),n=S.chap.length;let ch=null;for(let k=es.length-1;k>=0;k--){const e=es[k],q=Math.floor((e.y-1)/50);if(q!==ch){ch=q;const d=S.chap[q];h+=`<h2>${d?esc(d.n):'The present age'}<small>Chapter ${roman(q+1)}, years ${q*50+1} to ${d?q*50+50:'now'}</small></h2>`}h+=`<button class="e${e.w>2?' big':''}${e.k==='you'?' you':''}" data-i="${S.log.indexOf(e)}"><b>${e.y}</b><span>${esc(e.s)}</span></button>`}}
  else if(tab==='realms'){const a=realms().sort((x,y)=>y.pop-x.pop),m=a[0]?a[0].pop:1;h=a.map(r=>{const w=S.wars.filter(w=>w.a===r.i||w.b===r.i).map(w=>realm(w.a===r.i?w.b:w.a)).filter(Boolean).map(o=>esc(o.name)),n=towns().filter(t=>t.r===r.i).length;return`<div class="r"><h3><i class="f" style="background:${r.col}"></i>${esc(r.name)}</h3><p>${esc(rulerName(r))}, thought ${r.trait}. ${plural(r.pop,'soul')} in ${plural(n,'town')}. Knows ${TIERS[r.tier]}.</p>${w.length?`<p class="say">At war with ${list(w)}</p>`:''}<div class="bar"><u style="width:${r.pop/m*100}%;background:${r.col}"></u></div></div>`}).join('')||'<p>There are no realms left. Drop a new people somewhere.</p>'}
  else{const a=faiths().sort((x,y)=>y.pop-x.pop),m=S.people.length||1;h=a.map(f=>`<div class="r"><h3>${esc(cap(f.name))}</h3><p>Prays to ${esc(f.god)}. Begun by ${esc(f.by)} in year ${f.born}${f.from&&faith(f.from)?', breaking from '+esc(faith(f.from).name):''}. ${plural(f.pop,'believer')}.</p><p class="say">“${esc(f.words)}”</p><div class="bar"><u style="width:${f.pop/m*100}%;background:${f.col}"></u></div></div>`).join('')||'<p>Nobody believes in anything yet. Do something they will talk about, send a prophet, or speak to them.</p>'}
  if(h!==html){html=h;$('body').innerHTML=h}}
$('body').onclick=e=>{const b=e.target.closest('.e');if(!b)return;const q=S.log[b.dataset.i];if(q&&typeof q.x==='number'){follow=0;fly(q.x,q.y2??0,3);$('side').classList.remove('on')}};
$('open').onclick=e=>{e.stopPropagation();$('side').classList.add('on')};
$('copy').onclick=async e=>{const t=S.log.map(e=>`Year ${e.y}. ${e.s}`).join('\n'),b=e.currentTarget;try{await navigator.clipboard.writeText(t);b.textContent='Copied'}catch{b.textContent='Copy blocked'}setTimeout(()=>b.textContent='Copy the book',1500)};
$('snd').onclick=e=>{mute=!mute;e.currentTarget.textContent=mute?'Sound off':'Sound on'};
let sure=0;$('fresh').onclick=e=>{const b=e.currentTarget;if(!sure){sure=setTimeout(()=>{sure=0;b.textContent='New world';b.className=''},2600);b.textContent='End this one?';b.className='hot';return}clearTimeout(sure);sure=0;b.textContent='New world';b.className='';$('side').classList.remove('on');born()};
// powers
const I=(d)=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`,p=(d,f)=>`<path d="${d}" fill="${f}"/>`;
const TOOLS=[['watch','Watch',p('M1 12Q12 1 23 12 12 23 1 12Z','#fff')+'<circle cx="12" cy="12" r="5" fill="#3d7be0"/><circle cx="12" cy="12" r="2.2" fill="#1a0722"/>',''],
['rain','Bless',p('M6 12a5 5 0 0 1 1-9 6 6 0 0 1 11 2 4 4 0 0 1 0 7Z','#fff')+p('M7 14l-2 6h2l2-6zM12 14l-2 7h2l2-7zM17 14l-2 6h2l2-6z','#6fd3f2'),'Drag warm rain over the land. It feeds, heals and puts out fires.'],
['prophet','Prophet','<ellipse cx="12" cy="3.6" rx="5" ry="1.7" fill="none" stroke="#ff9a30" stroke-width="1.8"/><circle cx="12" cy="9" r="3.2" fill="#e6b184"/>'+p('M12 12q6 0 7 11H5q1-11 7-11Z','#fff')+p('M11 12h2v11h-2z','#e2394b'),'Tap a town. Someone there will start preaching.'],
['speak','Speak',p('M2 4h20v12H12l-6 6v-6H2Z','#fff')+p('M6 8h12v1.8H6zM6 11.6h8v1.8H6z','#9b48c9'),'Tap a town, then tell them what to believe.'],
['people','People','<circle cx="8" cy="7" r="3" fill="#c98d62"/><circle cx="16" cy="7" r="3" fill="#f6cfa6"/>'+p('M3 21q0-10 5-10t5 10Z','#17a58c')+p('M11 21q0-10 5-10t5 10Z','#f06fa8'),'Tap empty land to set down a new people.'],
['raise','Raise',p('M1 21 9 7l4 6 3-4 7 12Z','#6fb552')+p('M9 7l3 5-3 2-3-1.6Z','#fff')+p('M18 1l4 5h-2.6v3h-2.8V6H14Z','#ff9a30'),'Drag to pull land up out of the sea.'],
['sink','Sink',p('M0 13q3-3 6 0t6 0 6 0 6 0v9H0Z','#2ba0a8')+p('M12 11 8 6h2.6V1h2.8v5H16Z','#ff9a30'),'Drag to push land under the sea.'],
['bolt','Bolt',p('M14 1 4 14h6l-3 9L20 9h-7Z','#ff9a30')+p('M14 1 7 12h4Z','#fff3b0'),'Tap somebody. Be sure.'],
['meteor','Meteor',p('M22 1 9 9l6 6Z','#ff9a30')+p('M23 6 12 12l4 5Z','#ff5a2a')+'<circle cx="9" cy="15" r="7" fill="#8b6a78"/><circle cx="7" cy="13" r="1.8" fill="#5a4456"/><circle cx="11" cy="17" r="1.4" fill="#5a4456"/>','Tap to drop a star.'],
['plague','Plague','<circle cx="12" cy="12" r="6.5" fill="#9ccf3a"/>'+p('M11 1h2v5h-2zM11 18h2v5h-2zM1 11h5v2H1zM18 11h5v2h-5zM4 5l1.4-1.4L9 7 7.6 8.4zM15 17l1.4-1.4L20 19l-1.4 1.4z','#9ccf3a')+'<circle cx="10" cy="10.6" r="1.5" fill="#456a12"/><circle cx="14" cy="13.6" r="1.8" fill="#456a12"/>','Tap people. Traders will carry it further.'],
['volcano','Volcano',p('M1 22 8 9h8l7 13Z','#8b6a78')+p('M8 9h8l-2 4 1 6-3-4-2 3-1-5Z','#ff5a2a')+p('M10 7 9 1l3 3 3-3-1 6Z','#ff9a30'),'Tap to open the ground.'],
['flood','Flood',p('M1 22V12Q3 2 13 2q8 0 9 7-4-4-8-1-3 4 9 5v9Z','#2ba0a8')+p('M1 12Q3 2 13 2q8 0 9 7-7-6-13-2-4 2-8 5Z','#e6fff6'),'Tap low land near the coast.'],
['discord','Discord',p('M3 2l12 13-2 2L1 5V2ZM21 2 9 15l2 2L23 5V2Z','#dfe6f0')+p('M3 15l6 6-2 2-6-6ZM21 15l-6 6 2 2 6-6Z','#e2394b'),'Tap a town and whisper something about the neighbours.']];
let tool='watch',mouse=null;$('dock').innerHTML=TOOLS.map(t=>`<button data-k="${t[0]}">${I(t[2])}${t[1]}</button>`).join('');
function hint(){const t=TOOLS.find(t=>t[0]===tool);$('hint').textContent=t[3];$('hint').hidden=!t[3]}
function choose(k){tool=k;for(const b of $('dock').children)b.setAttribute('aria-pressed',b.dataset.k===k);cv.classList.toggle('cast',k!=='watch');hintT=0;hint()}
$('dock').onclick=e=>{const b=e.target.closest('button');if(b)choose(b.dataset.k===tool?'watch':b.dataset.k)};
const SP=[[0,'Pause'],[1,'1×'],[3,'3×'],[10,'10×']];$('time').innerHTML=SP.map(([v,n])=>`<button data-v="${v}">${n==='Pause'?'<svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true"><path fill="currentColor" d="M1 0h4v16H1zM9 0h4v16H9z"/></svg>':n}</button>`).join('')+'<button id="skip">Skip a century</button>';$('time').firstChild.setAttribute('aria-label','Pause');
function setSpeed(v){speed=v;acc=0;for(const b of $('time').children)if(b.dataset.v)b.setAttribute('aria-pressed',+b.dataset.v===v)}
$('time').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='skip')run(100,'A hundred years go by without you.');else setSpeed(+b.dataset.v)};
let wantT=null;function cast(x,y,drag){if(x<0||y<0||x>=W||y>=H)return;
  if(tool==='meteor'){if(S.queue.length>12)return;S.queue.push({k:'meteor',x,y,t:S.tick+28*Math.max(1,speed),st:performance.now()});snd('fallstar');return}
  if(tool==='speak'){count();const t=near(x,y,16);if(!t){V.pulse('Nobody lives close enough to hear. Tap near a town.');return}wantT=[t.x,t.y];$('who').textContent=`The people of ${t.n} have gone quiet. They will build a religion on whatever you say, and get it slightly wrong later.`;$('words').value='';$('speak').showModal();return}
  T[tool](x,y,drag);if(S.terr===1&&tool!=='raise'&&tool!=='sink')territory();dirty=true}
$('hush').onclick=()=>$('speak').close();$('say').onclick=e=>{e.preventDefault();const w=$('words').value;$('speak').close();if(w.trim()&&wantT){T.speak(wantT[0],wantT[1],w);choose('watch')}};
function look(sx,sy){const[x,y]=toW(sx,sy);let b=null,bd=Math.max(.7,14/cam.z/P);for(const p of S.people){const d=d2(p.x,p.y-.3,x,y);if(d<bd){bd=d;b=p}}follow=0;if(b)sel={p:b.i,n:b.n};else{const t=near(x,y,5+20/cam.z/P);sel=t?{t:t.i,n:t.n}:null}card()}
const pts=new Map();let moved=0,pinch=0,lastC=0;const brush=()=>tool==='rain'||tool==='raise'||tool==='sink';
cv.oncontextmenu=e=>e.preventDefault();
cv.onpointerdown=e=>{if(!ac){try{ac=new(window.AudioContext||window.webkitAudioContext)()}catch{}}else if(ac.state==='suspended')ac.resume();cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.offsetX,e.offsetY,e.button]);moved=0;pinch=0;$('side').classList.remove('on');mouse=[e.offsetX,e.offsetY];if(pts.size===2)moved=99};
cv.onpointermove=e=>{const o=pts.get(e.pointerId);mouse=[e.offsetX,e.offsetY];if(!o)return;const dx=e.offsetX-o[0],dy=e.offsetY-o[1];moved+=Math.abs(dx)+Math.abs(dy);o[0]=e.offsetX;o[1]=e.offsetY;
  if(pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom((a[0]+b[0])/2,(a[1]+b[1])/2,d/pinch);pinch=d;cam.x-=dx/2/cam.z;cam.y-=dy/2/cam.z;keep();return}
  if(brush()&&o[2]!==2){const n=performance.now();if(moved>5&&n-lastC>90){lastC=n;const[x,y]=toW(e.offsetX,e.offsetY);cast(x,y,true)}return}
  if(moved>5){cam.x-=dx/cam.z;cam.y-=dy/cam.z;cam.tx=null;follow=0;keep()}};
cv.onpointerup=e=>{const o=pts.get(e.pointerId);pts.delete(e.pointerId);if(o&&moved<=5&&o[2]!==2){if(tool==='watch')look(e.offsetX,e.offsetY);else{const[x,y]=toW(e.offsetX,e.offsetY);cast(x,y)}}if(e.pointerType!=='mouse')mouse=null};
cv.onpointercancel=e=>pts.delete(e.pointerId);cv.onpointerleave=()=>{mouse=null};
function zoom(sx,sy,f){const[x,y]=toW(sx,sy);cam.z=clamp(cam.z*f,minZ(),9);cam.x=x*P-(sx-vw/2)/cam.z;cam.y=y*P-(sy-vh/2)/cam.z;cam.tx=null;keep()}
cv.addEventListener('wheel',e=>{e.preventDefault();zoom(e.offsetX,e.offsetY,Math.exp(-clamp(e.deltaY,-120,120)*.0022))},{passive:false});
const keys={};addEventListener('keydown',e=>{if($('speak').open||e.target.tagName==='INPUT')return;if(e.key.startsWith('Arrow')&&!$('side').contains(e.target)){keys[e.key]=1;e.preventDefault()}else if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();setSpeed(speed?0:1)}else if(e.key==='Escape'){choose('watch');sel=null;follow=0;card();$('side').classList.remove('on')}else if(e.key==='+'||e.key==='=')zoom(vw/2,vh/2,1.25);else if(e.key==='-')zoom(vw/2,vh/2,.8)});addEventListener('keyup',e=>{delete keys[e.key]});
// time passing, saving, beginning
function run(years,msg,done){busy=true;quiet=true;$('veil').hidden=false;$('vs').textContent=msg;const end=S.tick+years*YT;(function go(){const t0=performance.now();while(S.tick<end&&performance.now()-t0<28)step();$('vy').textContent='Year '+year();if(S.tick<end)return setTimeout(go,0);
  busy=false;quiet=false;S.queue.length=0;count();territory();borders();dirty=true;S.terr=0;$('veil').hidden=true;hud();side();card();if(done)done()})()}
const KEY='tiny-gods-1';function store(){if(busy||!S)return;try{localStorage.setItem(KEY,JSON.stringify(save()))}catch{}}
addEventListener('visibilitychange',()=>{if(document.hidden)store()});
function open1(){paint(0,0,W,H);borders();S.terr=0;const b=towns().sort((a,b)=>b.pop-a.pop)[0];if(b){cam.z=Math.max(minZ()*1.5,1.7);cam.x=b.x*P;cam.y=b.y*P;keep()}dirty=true;hud();side()}
function born(){sel=null;follow=0;fx=[];genesis();paint(0,0,W,H);choose('watch');run(70,'The first families are finding their way ashore.',()=>{open1();store();V.pulse('Tap anyone to meet them. Then pick a power.')})}
let begun=false;function start(d){if(begun)return;begun=true;setSpeed(1);choose('watch');let o=d&&d.grid?d:null;if(!o)try{o=JSON.parse(localStorage.getItem(KEY))}catch{}
  let ok=false;try{ok=load(o)}catch{ok=false}if(ok){S.queue=[];quiet=false;$('veil').hidden=true;open1()}else born();requestAnimationFrame(frame)}
const hot=window.claude&&window.claude.hot;if(hot&&hot.snapshot)hot.snapshot(()=>S&&!busy?save():{});if(hot&&hot.ready){hot.ready(start);setTimeout(()=>start({}),2500)}else start(hot&&hot.data||{});
window.tinyGods={get S(){return S},T,run,cam,fly,choose,setSpeed};
}
