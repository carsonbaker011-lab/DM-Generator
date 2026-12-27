// Poster-reel engine. Every frame is a pure function of t, so renders are exact and can be split across workers.
// A project page defines WORDS ([{text,start,end}]), DUR, then uses scene() / headline() / micro() / cuts() and calls ready().
const W=1080,H=1920,SC=[],CUTS=[];
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,k)=>a+(b-a)*k;
const p=(t,a,d)=>clamp((t-a)/d);                                  // raw progress
const out=(t,a,d=.6)=>1-Math.pow(1-p(t,a,d),4);                   // ease out (arrivals)
const io=(t,a,d=.6)=>{const x=p(t,a,d);return x<.5?8*x**4:1-(-2*x+2)**4/2};   // ease in-out (camera moves)
const back=(t,a,d=.5)=>{const x=p(t,a,d)-1;return x<=-1?0:1+2.4*x**3+1.4*x**2};  // small overshoot (pops)
const at=i=>WORDS[i].start;
function el(par,css='',html=''){const e=document.createElement('div');e.style.cssText='position:absolute;'+css;e.innerHTML=html;par.appendChild(e);return e}
function img(par,src,css=''){const e=document.createElement('img');e.src='img/'+src;e.style.cssText='position:absolute;display:block;'+css;par.appendChild(e);return e}
const tf=(e,x=0,y=0,s=1,r=0)=>{e.style.transform=`translate(${x}px,${y}px) scale(${s}) rotate(${r}deg)`};

// scene(from, to, 'paper' | 'black' | css, build(root) -> draw(t))
function scene(t0,t1,bg,build){const r=el(document.getElementById('stage'),`inset:0;overflow:hidden;z-index:${SC.length+1}`);r.classList.add(bg==='black'?'black':'paper');
  const s={t0,t1,r,anim:[]};SC.push(s);s.draw=build(r,s)||(()=>{});return s}

// headline: word-by-word blur-in, locked to the voiceover. lines=[[size, weight, 'left@0 and@1', dx?], ...]
// The block starts low and climbs as each new line lands, like the reference.
function headline(s,{x,y,color='#0c0c0c',align='left',lead=.92,lines,until=1e9}){
  const box=el(s.r,`left:${x}px;top:${y}px;color:${color};white-space:nowrap;z-index:50;`),L=[];let yy=0;
  for(const [size,wt,str,dx=0] of lines){const row=el(box,`top:${yy}px;font-size:${size}px;font-weight:${wt};line-height:1;letter-spacing:-.055em;${align==='right'?'right:0;':align==='center'?'left:0;transform:translateX(-50%);':'left:0;'}margin-left:${dx}px`);
    const ws=str.split(' ').map(q=>{const [w,i]=q.split('@');const e=document.createElement('span');e.textContent=w.replace(/_/g,' ');e.style.cssText='display:inline-block;margin-right:.21em';row.appendChild(e);return{e,t:at(+i)-.07}});
    ws[ws.length-1].e.style.marginRight=0;L.push({ws,size,t:ws[0].t});yy+=size*lead}
  s.anim.push(t=>{let up=0;L.forEach((l,i)=>{if(i)up+=(1-out(t,l.t-.05,.5))*l.size*.45;
      l.ws.forEach(({e,t:a})=>{const k=out(t,a,.42);e.style.opacity=p(t,a,.22);e.style.filter=k<.995?`blur(${(1-k)*l.size*.16}px)`:'none';e.style.transform=`translateX(${(1-k)*l.size*.22}px)`})});
    const gone=p(t,until,.2);box.style.opacity=1-gone;box.style.transform=`translateY(${up-gone*20}px)`});return box}

// micro type and furniture that make a frame read as a printed poster
function micro(s,x,y,html,a,{color='#0c0c0c',size=21,align='left',w=400}={}){const e=el(s.r,`${align==='right'?`right:${W-x}px`:`left:${x}px`};top:${y}px;width:${w}px;text-align:${align};font-size:${size}px;line-height:1.3;font-weight:500;letter-spacing:-.01em;color:${color};z-index:40`,html);
  s.anim.push(t=>{e.style.opacity=out(t,a,.5)*.85;e.style.transform=`translateY(${(1-out(t,a,.6))*14}px)`});return e}
function rule(s,x,y,len,a,{v=false,color='#0c0c0c',w=2,op=.7}={}){const e=el(s.r,`left:${x}px;top:${y}px;${v?'width':'height'}:${w}px;${v?'height':'width'}:${len}px;background:${color};opacity:${op};transform-origin:0 0;z-index:30`);
  s.anim.push(t=>{e.style.transform=`scale${v?'Y':'X'}(${out(t,a,.8)})`});return e}
function barcode(s,x,y,a,color='#0c0c0c'){let h='',px=0,n=7;for(let i=0;i<34;i++){n=(n*73+41)%101;const w=2+n%4*2;if(i%2==0)h+=`<i style="position:absolute;left:${px}px;top:0;width:${w}px;height:62px;background:${color}"></i>`;px+=w+1}
  const e=el(s.r,`left:${x}px;top:${y}px;width:${px}px;height:62px;z-index:30`,h);s.anim.push(t=>{e.style.clipPath=`inset(0 ${(1-out(t,a,.9))*100}% 0 0)`});return e}
const disc=(s,cx,cy,r,color=ACCENT,z=1)=>el(s.r,`left:${cx-r}px;top:${cy-r}px;width:${2*r}px;height:${2*r}px;border-radius:50%;background:${color};z-index:${z}`);

// cut(T, type, dur): how the frame changes at T.  left | right | up | down (camera whips with motion blur), fade (blur dissolve), none
const cut=(T,type='none',d=.5)=>CUTS.push({T,type,d});
function renderAt(t){
  const c=CUTS.find(c=>c.type!=='none'&&t>=c.T-c.d/2&&t<c.T+c.d/2),bl=document.getElementById('mb');
  for(const s of SC){let on=t>=s.t0&&t<s.t1,x=0,y=0,o=1,f='none',z=1;
    if(c&&(Math.abs(s.t1-c.T)<.01||Math.abs(s.t0-c.T)<.01)){on=true;const inn=Math.abs(s.t0-c.T)<.01,k=io(t,c.T-c.d/2,c.d),v=Math.sin(Math.PI*k),q=inn?k-1:k;
      if(c.type==='fade'){o=inn?k:1;z=1+(inn?1-k:k)*.05;f=`blur(${(inn?1-k:k)*16}px)`}
      else{const h=c.type==='left'||c.type==='right',g=c.type==='left'||c.type==='up'?-1:1;h?x=g*q*W:y=g*q*H;const b=v*(h?70:60);bl.setAttribute('stdDeviation',h?`${b} 0`:`0 ${b}`);if(b>1)f='url(#mbf)'}}
    s.r.style.display=on?'block':'none';if(!on)continue;
    s.r.style.transform=`translate(${x}px,${y}px) scale(${z})`;s.r.style.opacity=o;s.r.style.filter=f;s.draw(t);s.anim.forEach(a=>a(t))}
  const g=document.getElementById('grain'),n=Math.floor(t*12);g.style.backgroundPosition=`${n*137%256}px ${n*211%256}px`}
function ready(){const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),d=x.createImageData(256,256);let r=1;for(let i=0;i<d.data.length;i+=4){r=(r*16807)%2147483647;d.data[i]=d.data[i+1]=d.data[i+2]=r%256;d.data[i+3]=255}x.putImageData(d,0,0);document.getElementById('grain').style.backgroundImage=`url(${c.toDataURL()})`;renderAt(0)}
document.body.innerHTML=`<svg width="0" height="0" style="position:absolute"><filter id="mbf" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur id="mb" stdDeviation="0 0"/></filter></svg><div id="stage"></div><div id="grain"></div>`;
