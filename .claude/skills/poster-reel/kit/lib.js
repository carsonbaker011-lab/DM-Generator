// Shortcuts on top of engine.js. Scenes start on a spoken phrase, headline words find their own place in the voiceover,
// images pan inside their own pixels so an edge can never show, and sound cues are collected as scenes are built.
// A project sets  const DUR=..,ACCENT='#..';  then calls S(...) once per scene and go() at the end.
const INK='#0c0c0c',CUES=[],ROWS=[];let _cur=0,_last=null,_n=0;
const norm=w=>w.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const cue=(at,file,db,pitch)=>CUES.push(pitch?{at:+at.toFixed(3),file,db,pitch}:{at:+at.toFixed(3),file,db});
function find(ph,from=0){const q=ph.split(' ').map(norm);for(let i=from;i<WORDS.length;i++)if(q.every((x,j)=>WORDS[i+j]&&norm(WORDS[i+j].text)===x))return i;throw Error('phrase not found: '+ph)}
const when=(ph,from=_cur)=>WORDS[find(ph,from)].start;           // time a phrase is spoken, looking forward from the current scene

// S('spoken phrase' | 0, cut type, background, build(root, scene) -> draw(t))
function S(ph,type,bg,build){const i=ph?find(ph,_cur):0,t=i?Math.max(0,WORDS[i].start-.1):0;_cur=i;
  if(_last){_last.t1=t;cut(t,type,type==='fade'?.3:.42);type==='none'?cue(t,'Low_Impact_01',-15,_n++%2?1.1:0):type==='fade'?cue(t-.12,'swish whoosh',-18):cue(t-.16,'Whoosh_01',-15)}else cue(0,'Low_Impact_01',-12);
  let own=0;const s=scene(t,99,bg,(r,s)=>{s.w=i;if(!/^(paper|black)$/.test(bg)){r.className='';r.style.background=bg}_last=s;return build(r,s)});return s}

// T(scene, x, y, [[size, weight, 'words as spoken', dx], ...], {color, ...})   'shown=spoken' shows different text; join_words with _
function T(s,x,y,lines,o={}){
  const ls=lines.map(([size,wt,str,dx=0])=>[size,wt,str.split(' ').map(tok=>{if(/@\d+$/.test(tok))return tok;const [show,say]=tok.split('='),q=norm((say||show).split('_')[0]);
    let j=s.w;while(j<WORDS.length&&norm(WORDS[j].text)!==q)j++;if(j>=WORDS.length||j-s.w>14)throw Error(`"${tok}" not spoken here (scene ${s.t0})`);s.w=j+(say?1:show.split('_').length);if(size>=190&&at(j)-s.t0>.3)cue(at(j)-.03,'Low_Impact_01',-13,1+((j%3)-1)*.08);return show+'@'+j}).join(' '),dx]);
  const b=headline(s,{x,y,lines:ls,...o});let gap=0;[...b.children].forEach((e,i)=>{e.style.top=parseFloat(e.style.top)+gap+'px';if(ls[i][0]>=150&&/[gjpqy,Q]/.test(e.textContent))gap+=ls[i][0]*.13});   // room under descenders
  [...b.children].forEach((e,i)=>ROWS.push({e,x:x+(ls[i][3]||0),size:ls[i][0],s,al:o.align}));return b}
function FIT(){for(const q of ROWS){const d=q.s.r.style.display;q.s.r.style.display='block';const w=q.e.offsetWidth,m=q.al==='center'?1000:W-44-Math.max(q.x,30);if(w>m){q.e.style.fontSize=q.size*m/w+'px';q.fit=m/w}q.s.r.style.display=d}}

// pic(root, scene, src, {box x y w h, f:[x%,y%] point of the image to centre, to:[x%,y%] where it drifts, z:[from,to] zoom, tone})
const TONES={bw:'grayscale(1) contrast(1.15)',dark:'grayscale(1) contrast(1.2) brightness(.62)',lift:'grayscale(1) contrast(1.2) brightness(1.25)',col:'contrast(1.06) saturate(1.05)',duo:'grayscale(1) contrast(1.35) brightness(1.3)',duo2:'grayscale(1) contrast(1.25) brightness(2.3)'};
function pic(r,s,src,{x=0,y=0,w=W,h=H,f=[50,50],to,z=[1.02,1.1],tone='bw',css='',zi=1}={}){to=to||f;
  const d=el(r,`left:${x}px;top:${y}px;width:${w}px;height:${h}px;overflow:hidden;z-index:${zi};background:${tone.startsWith('duo')?ACCENT:'#0a0a0a'};${css}`),m=img(d,src,`left:0;top:0;transform-origin:0 0;max-width:none;filter:${TONES[tone]||tone};${tone.startsWith('duo')?'mix-blend-mode:multiply':''}`);d.im=m;
  s.anim.push(t=>{const nw=m.naturalWidth,nh=m.naturalHeight;if(!nw)return;const k=clamp((t-s.t0+.25)/(Math.min(s.t1,DUR)-s.t0+.5)),c=Math.max(w/nw,h/nh),Z=lerp(z[0],z[1],k),b=c*Math.max(...z),iw=nw*c*Z,ih=nh*c*Z;
    if(!d.set){m.style.width=nw*b+'px';d.set=1}const X=clamp(w/2-iw*lerp(f[0],to[0],k)/100,w-iw,0),Y=clamp(h/2-ih*lerp(f[1],to[1],k)/100,h-ih,0);m.style.transform=`translate(${X}px,${Y}px) scale(${Z*c/b})`});return d}
const shade=(r,css,z=4)=>el(r,`inset:0;z-index:${z};background:linear-gradient(${css})`);
const TOP='rgba(0,0,0,.82),rgba(0,0,0,.55) 28%,transparent 48%';
const tag=(s,html,a=s.t0+.25,o={})=>{const {x=84,y=1500,...m}=o;return micro(s,x,y,`<span style="background:${m.bg||'#0c0c0c'};color:${m.fg||'#fff'};padding:7px 13px;display:inline-block">${html}</span>`,a,{w:912,size:25,...m})};
const card=(r,s,src,o)=>pic(r,s,src,{css:`border:12px solid #fbf9f3;box-shadow:0 26px 50px rgba(0,0,0,.45);${o.css||''}`,...o,css:`border:12px solid #fbf9f3;box-shadow:0 26px 50px rgba(0,0,0,.45);${o.css||''}`});
// big digits that slam in one after another: slam(root, y, ['15','19'], [t1,t2], color)
function slam(r,s,y,parts,ts,color='#fff',size=525,x=-24){const b=el(r,`left:${x}px;top:${y}px;white-space:nowrap;font-size:${size}px;font-weight:800;letter-spacing:-.075em;line-height:1;color:${color};z-index:6`,parts.map(q=>`<span>${q}</span>`).join('')),e=b.querySelectorAll('span');
  ts.forEach((a,i)=>cue(a,'Low_Impact_01',-11,i?1.12:0));s.anim.push(t=>e.forEach((q,i)=>{const k=out(t,ts[i]-.05,.42);q.style.cssText=`display:inline-block;opacity:${p(t,ts[i]-.05,.16)};filter:${k<.99?`blur(${(1-k)*44}px)`:'none'};transform:translateX(${(1-k)*150}px)`}));ROWS.push({e:b,x:Math.max(0,x),size,s});return b}
function layer(r,z=2){const c=document.createElement('canvas');c.width=W;c.height=H;c.style.cssText=`position:absolute;left:0;top:0;z-index:${z}`;r.appendChild(c);const x=c.getContext('2d');x.wipe=()=>{x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.clearRect(0,0,W,H)};return x}
const ticks=(t0,n,gap,db=-25)=>{for(let i=0;i<n;i++)cue(t0+i*gap,'tick '+i%5,db)};
// big(root, scene, x, y, size, html, color): static type that is already there on frame 0 (hooks)
const big=(r,s,x,y,size,html,color='#fff',wt=750,z=20)=>{const e=el(r,`left:${x}px;top:${y}px;font-size:${size}px;font-weight:${wt};letter-spacing:-.06em;line-height:1;white-space:nowrap;color:${color};z-index:${z}`,`<span>${html}</span>`);ROWS.push({e,x,size,s});return e};
const cutout=(r,s,src,css,z=5,f='contrast(1.12)')=>img(r,src,css+`;z-index:${z};filter:${f}`);
// maps: geo(lon, lat at centre, px per degree, screen centre) -> (lon,lat)=>[x,y];  drawLand(ctx, g, fill);  route(ctx, g, [[lon,lat],...], progress 0-1)
const geo=(lon,lat,k,cx=540,cy=960)=>{const c=Math.cos(lat*Math.PI/180);return(a,b)=>[cx+(a-lon)*k*c,cy-(b-lat)*k]};
function drawLand(x,g,fill,stroke){x.beginPath();for(const r of LAND){for(let i=0;i<r.length;i+=2){const [a,b]=g(r[i],r[i+1]);i?x.lineTo(a,b):x.moveTo(a,b)}x.closePath()}x.fillStyle=fill;x.fill('evenodd');if(stroke){x.strokeStyle=stroke;x.lineWidth=2;x.stroke()}}
function route(x,g,pts,k,{color='#fff',w=11,dash}={}){const q=pts.map(a=>g(...a)),L=[0];for(let i=1;i<q.length;i++)L.push(L[i-1]+Math.hypot(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1]));const T=L[L.length-1]*clamp(k);let e=q[0];x.beginPath();x.moveTo(...q[0]);for(let i=1;i<q.length;i++){if(L[i]<=T){x.lineTo(...q[i]);e=q[i]}else{const f=(T-L[i-1])/(L[i]-L[i-1]);if(f>0){e=[lerp(q[i-1][0],q[i][0],f),lerp(q[i-1][1],q[i][1],f)];x.lineTo(...e)}break}}
  x.strokeStyle=color;x.lineWidth=w;x.lineJoin=x.lineCap='round';if(dash)x.setLineDash(dash);x.stroke();x.setLineDash([]);return e}
const pin=(x,[a,b],k,label,{color='#fff',r=13,size=34,dx=24,dy=12,align='left'}={})=>{if(k<=0)return;x.fillStyle=color;x.beginPath();x.arc(a,b,r*Math.min(1.2,k),0,7);x.fill();if(label){x.globalAlpha=clamp(k);x.font=`700 ${size}px IT`;x.textAlign=align;x.fillText(label,a+dx,b+dy);x.globalAlpha=1}};
const go=()=>ready();
