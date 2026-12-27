// "Twenty-three pages": the history of Marxism, 37.3 s. Hero object: the 1848 pamphlet. Second motif: dots as people.
const DUR=37.3,ACCENT='#d9281c',INK='#0c0c0c';
document.head.insertAdjacentHTML('beforeend','<style>@font-face{font-family:BL;src:url(img/blackletter.woff2)}.pg{position:absolute;inset:0;background:linear-gradient(90deg,#cfc8b6,#e9e3d3 9%,#efe9da);transform-origin:0 50%;box-shadow:0 0 0 1px rgba(0,0,0,.14)}</style>');

// The pamphlet, redrawn from the first edition's title page. flip = number of pages turned (0 = closed).
function pamphlet(par,x,y,w,css=''){const h=w*1.52,u=w/100,o=el(par,`left:${x}px;top:${y}px;width:${w}px;height:${h}px;perspective:${w*4}px;transform-origin:50% 60%;${css}`),shadow=el(o,'inset:0;box-shadow:26px 40px 60px rgba(0,0,0,.45)');
  const lines=(n)=>{let s='';for(let i=0;i<27;i++)s+=`<i style="position:absolute;left:12%;top:${11+i*2.95}%;height:${.62*u}px;width:${i%7==6?41+n*5%22:76}%;background:#2a2620;opacity:.5"></i>`;return s+`<b style="position:absolute;left:0;right:0;top:4.6%;text-align:center;font:500 ${4*u}px IT;color:#2a2620">${n}</b>`};
  const base=el(o,'inset:0');base.className='pg';base.innerHTML=lines(23);const L=[];
  for(let i=22;i>=0;i--){const g=el(o,'');g.className='pg';g.style.zIndex=30-i;
    g.innerHTML=i?lines(i):`<div style="position:absolute;inset:5%;border:${.5*u}px solid #1b1814;outline:${.2*u}px solid #1b1814;outline-offset:${.8*u}px"></div><div style="position:absolute;inset:0;text-align:center;color:#1b1814;font-family:BL;line-height:1.1"><p style="position:absolute;top:15%;width:100%;font-size:${15*u}px">Manifest</p><p style="position:absolute;top:27.5%;width:100%;font-size:${5*u}px">der</p><p style="position:absolute;top:33%;width:100%;font-size:${9.6*u}px">Kommunistischen<br>Partei.</p><i style="position:absolute;top:53%;left:36%;width:28%;height:${.4*u}px;background:#1b1814"></i><p style="position:absolute;top:56%;width:100%;font-size:${4.8*u}px">Veröffentlicht im Februar 1848.</p><p style="position:absolute;top:76%;width:100%;font-size:${7*u}px">London.</p><p style="position:absolute;top:83.5%;width:100%;font-size:${3.4*u}px">46, Liverpool Street, Bishopsgate.</p></div>`;L[i]=g}
  o.flip=n=>L.forEach((g,i)=>{const k=clamp(n-i),a=-k*172;g.style.transform=`rotateY(${a}deg)`;g.style.zIndex=k>.5?30+i:30-i;g.style.opacity=k>=1&&i<n-4?0:1;g.style.filter=k>0&&k<1?`brightness(${1-Math.sin(k*Math.PI)*.35})`:'none'});o.flip(0);return o}
// canvas layer for dots
function layer(r,z=2){const c=document.createElement('canvas');c.width=W;c.height=H;c.style.cssText=`position:absolute;left:0;top:0;z-index:${z}`;r.appendChild(c);const x=c.getContext('2d');x.dot=(a,b,q,f,o=1)=>{if(q<=0||o<=0)return;x.globalAlpha=o;x.fillStyle=f;x.beginPath();x.arc(a,b,q,0,7);x.fill();x.globalAlpha=1};return x}
const rnd=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)};
const duo=(par,src,box,icss,mode='normal',bg='#e6e3da')=>{const d=el(par,box+`;overflow:hidden;background:${bg}`);d.im=img(d,src,icss+`;mix-blend-mode:${mode};max-width:none`);return d};

// 1. The pamphlet
scene(0,1.84,'paper',(r,s)=>{const sq=el(r,`left:300px;top:640px;width:620px;height:760px;background:${ACCENT}`),b=pamphlet(r,265,690,500,'z-index:5;');
  headline(s,{x:120,y:290,lines:[[92,400,'it@0 began@1 as@2 a@3'],[186,650,'pamphlet@4',-6]]});
  micro(s,80,140,'<b>No. 02</b><br>A history of Marxism',.1);micro(s,1000,140,'By Karl Marx and<br>Friedrich Engels',.2,{align:'right'});micro(s,1000,1600,'Title page of the first edition, redrawn',.4,{align:'right',w:500});barcode(s,80,1600,.3);
  return t=>{const k=out(t,-.35,.9);tf(sq,(1-out(t,-.3,.7))*400,0);tf(b,0,(1-k)*500-t*8,1+t*.015,lerp(9,-5,k)-t*.6)}});
cut(1.84,'up',.42);

// 2. Twenty-three pages: the pages riffle and the number counts
scene(1.84,3.34,'black',(r,s)=>{const n=el(r,`left:0;top:215px;width:1080px;text-align:center;font-size:860px;font-weight:800;letter-spacing:-.08em;line-height:1;color:${ACCENT};font-variant-numeric:tabular-nums`),b=pamphlet(r,470,800,480,'z-index:5;');
  headline(s,{x:80,y:1560,color:'#fff',lines:[[120,500,'twenty-three@5 pages@6']]});
  return t=>{const k=io(t,1.8,1.25)*23;n.textContent=Math.max(1,Math.round(k));b.flip(Math.min(k,22.99));tf(b,0,0,1.0+(t-1.84)*.03,4)}});
cut(3.34,'none');

// 3. London, 1848: type only
scene(3.34,5.68,ACCENT,(r,s)=>{r.className='';r.style.background=ACCENT;
  const row=(y,x,a,b)=>{const e=el(r,`left:${x}px;top:${y}px;font-size:900px;font-weight:800;letter-spacing:-.085em;line-height:1;color:${INK};white-space:nowrap`,`<span>${a}</span><span>${b}</span>`);return e.querySelectorAll('span')};
  const a=row(330,30,'1','8'),b=row(960,-20,'4','8'),c=[...a,...b];
  headline(s,{x:84,y:215,color:'#fff',lines:[[150,500,'london@7']]});rule(s,84,1790,910,3.6,{color:'#fff'});micro(s,1000,240,'Factories are spreading<br>across Britain',3.7,{align:'right',color:'#fff'});
  return t=>c.forEach((e,i)=>{const q=[4.12,4.12,4.62,4.86][i],k=out(t,q,.4);e.style.cssText=`display:inline-block;opacity:${p(t,q,.15)};filter:${k<.99?`blur(${(1-k)*46}px)`:'none'};transform:translateY(${(1-k)*110-(t-4)*5}px)`})});
cut(5.68,'left',.44);

// 4. Marx looks at the factories
scene(5.68,7.56,'paper',(r,s)=>{const ph=duo(r,'menzel.webp','left:0;top:760px;width:1080px;height:760px','height:900px;left:-130px;top:-60px;filter:contrast(1.25) brightness(1.5)','multiply',ACCENT);
  const m=img(r,'marx.webp','left:330px;top:760px;width:860px;z-index:5;filter:contrast(1.1)');
  headline(s,{x:84,y:300,lines:[[100,400,'karl@9 marx@10 looked@11'],[100,400,'at@12 the@13'],[190,650,'factories@14',-6]]});
  micro(s,84,1560,'Behind: Adolph Menzel,<br>The Iron Rolling Mill, 1875',5.95);rule(s,84,1540,240,5.9);
  return t=>{tf(ph,(1-out(t,5.6,.7))*-300,0);tf(ph.im,-(t-5.6)*26,0,1.04);tf(m,(1-out(t,5.6,.8))*420,0,1+(t-5.7)*.02)}});
cut(7.56,'up',.42);

// 5. Two classes, drawn as dots: one large, many small. Then the many climb.
scene(7.56,13.24,'paper',(r,s)=>{const half=el(r,`left:0;top:960px;width:1080px;height:960px;background:#060606`),x=layer(r,3);
  headline(s,{x:540,y:330,align:'center',until:9.12,lines:[[100,400,'and@15 saw@16'],[180,650,'two@17 classes@18']]});
  headline(s,{x:84,y:170,until:10.95,lines:[[150,650,'owners@19']]});headline(s,{x:84,y:1010,color:'#fff',until:10.95,lines:[[150,650,'and@20 workers@21']]});
  headline(s,{x:84,y:330,color:'#fff',lines:[[96,400,'he@22 said@23 the@24 workers@25'],[96,400,'would@26'],[330,700,'win@27',-14]]});
  return t=>{x.clearRect(0,0,W,H);const open=io(t,8.95,.5),up=io(t,10.9,.55);tf(half,0,lerp(960,0,open)-up*960);half.style.height=960+up*960+'px';
    const R=250*back(t,9.2,.5);x.dot(620,610-up*0,R*(1-io(t,11.15,.55)),ACCENT);
    for(let j=0;j<9;j++)for(let i=0;i<12;i++){const n=j*12+i,a=out(t,10.15+rnd(n)*.35,.3),hop=Math.abs(Math.sin(t*5+n))*7*(1-up),px=95+i*81,py=1270+j*62;
      const k=io(t,11.0+rnd(n+50)*.5,1.0);x.dot(lerp(px,95+i*81,k),lerp(py,lerp(py,905+j*100,1),k)-hop,lerp(17,30,k)*a,k>.5?ACCENT:'#fff')}}});
cut(13.24,'fade',.34);

// 6. The funeral: near-empty frame, a dozen dots
scene(13.24,16.94,'black',(r,s)=>{const x=layer(r,3),g=el(r,'left:350px;top:1130px;width:380px;height:150px;background:linear-gradient(#efece3,#bdb8ab)');
  headline(s,{x:540,y:470,align:'center',color:'#fff',lines:[[90,400,'when@28 he@29 died@30'],[150,600,'about@31 a@32 dozen@33'],[90,400,'people@34 came@35 to@36 his@37 funeral@38']]});
  micro(s,540-250,1660,'Highgate Cemetery, London, 17 March 1883.<br>Accounts of the number vary.',13.7,{color:'#fff',align:'center',w:500});
  return t=>{x.clearRect(0,0,W,H);tf(g,0,0,1+(t-13.2)*.008);g.style.opacity=out(t,13.3,.6);for(let i=0;i<12;i++){const top=i<6,q=14.3+i*.075;x.dot(300+(i%6)*96,top?1060:1355,17*back(t,q,.35),'#fff')}}});
cut(16.94,'none');

// 7. Russia, 1917
scene(16.94,20.02,'black',(r,s)=>{const ph=duo(r,'petrograd.webp','inset:0','height:1990px;left:-900px;top:-20px;filter:contrast(1.3) brightness(1.15)','multiply',ACCENT);
  const n=el(r,`left:-26px;top:1130px;white-space:nowrap;font-size:525px;font-weight:800;letter-spacing:-.075em;line-height:1;color:#fff;z-index:5`,'<span>19</span><span>17</span>'),y=n.querySelectorAll('span');
  el(r,'inset:0;background:linear-gradient(rgba(0,0,0,.72),transparent 42%)');
  headline(s,{x:84,y:250,color:'#fff',lines:[[100,400,'then@39'],[230,650,'russia@40',-8]]});micro(s,84,1690,'Petrograd, July 1917, months before<br>the Bolsheviks took power',17.4,{color:'#fff',w:600});
  return t=>{tf(ph.im,-(t-16.9)*32,0,1.04);[18.34,18.98].forEach((q,i)=>{const k=out(t,q,.42);y[i].style.cssText=`display:inline-block;opacity:${p(t,q,.16)};filter:${k<.99?`blur(${(1-k)*44}px)`:'none'};transform:translateX(${(1-k)*150}px)`})}});
cut(20.02,'left',.42);

// 8. China, 1949
scene(20.02,22.12,'paper',(r,s)=>{const st=el(r,`left:170px;top:560px;width:900px;height:900px;background:${ACCENT};clip-path:polygon(50% 0,61.2% 34.5%,97.6% 34.5%,68.2% 55.9%,79.4% 90.5%,50% 69.1%,20.6% 90.5%,31.8% 55.9%,2.4% 34.5%,38.8% 34.5%)`);
  const n=el(r,`left:-26px;top:1130px;white-space:nowrap;font-size:525px;font-weight:800;letter-spacing:-.075em;line-height:1;color:${INK};z-index:5`,'<span>19</span><span>49</span>'),y=n.querySelectorAll('span');
  headline(s,{x:84,y:330,lines:[[230,650,'china@42',-8]]});micro(s,84,1690,'Mao Zedong declares the<br>People’s Republic, 1 October 1949',20.4,{w:600});
  return t=>{tf(st,0,0,back(t,19.95,.6)*(1+(t-20)*.02),lerp(-50,-8,out(t,19.95,.8)));[20.58,21.18].forEach((q,i)=>{const k=out(t,q,.42);y[i].style.cssText=`display:inline-block;opacity:${p(t,q,.16)};filter:${k<.99?`blur(${(1-k)*44}px)`:'none'};transform:translateX(${(1-k)*150}px)`})}});
cut(22.12,'fade',.3);

// 9. A third of the world lights up (90 of 270 dots, to scale)
scene(22.12,26.33,'black',(r,s)=>{const x=layer(r,3),C=15,Rw=18,N=C*Rw,ord=[...Array(N).keys()].sort((a,b)=>rnd(a+7)-rnd(b+7)),rank=[];ord.forEach((v,i)=>rank[v]=i);
  headline(s,{x:84,y:215,color:'#fff',lines:[[84,400,'by@44 the@45 eighties@46'],[180,650,'a@47 third@48',-6],[84,400,'of@49 the@50 world@51 lived@52 under@53'],[84,400,'states@54 built@55 in@56 his@57 name@58']]});
  micro(s,84,1735,'Each dot: 1 in 270 people. Red: under communist governments, about 1985.',23.3,{color:'#fff',w:900});
  return t=>{x.clearRect(0,0,W,H);for(let n=0;n<N;n++){const i=n%C,j=(n-i)/C,a=out(t,22.05+(i+j)*.018,.35),q=rank[n],red=q<N/3,on=red?p(t,23.1+q/90*.75,.15):0;
      const px=100+i*62.8,py=830+j*49;x.dot(px,py,14*a,'#f1eee6',.92*(1-on));if(on)x.dot(px,py,(14+5*Math.sin(Math.PI*on))*a,ACCENT,on)}}});
cut(26.33,'none');

// 10. The dead: no picture, one light going out. (Do not use the dot grid here: it would misstate the scale.)
scene(26.33,29.68,'black',(r,s)=>{const x=layer(r,3);
  headline(s,{x:84,y:520,color:'#fff',lines:[[210,650,'tens@59 of@60',-6],[210,650,'millions@61',-6],[96,400,'died@62 in@63 famine@64 and@65 terror@66']]});
  rule(s,84,1490,912,27.1,{color:'#fff',op:.4});micro(s,84,1515,'Soviet famine, 1930 to 1933<br>Great Terror, 1937 to 1938<br>China’s famine, 1959 to 1961',27.2,{color:'#fff',size:28,w:800});
  return t=>{x.clearRect(0,0,W,H);const o=1-io(t,27.5,1.9);x.dot(118,1290,34,'#241010');x.dot(118,1290,34,ACCENT,o)}});
cut(29.68,'up',.46);

// 11. Elsewhere: unions and parties
scene(29.68,33.4,'paper',(r,s)=>{const d=disc(s,770,850,300),ph=duo(r,'union.webp','left:0;top:960px;width:1080px;height:960px;z-index:3','height:1010px;left:-90px;top:-20px;filter:contrast(1.15)');
  headline(s,{x:84,y:210,lines:[[92,400,'elsewhere@67'],[92,400,'his@68 ideas@69 inspired@70'],[200,650,'unions@71',-6],[120,650,'and@72 labor@73 parties@74',-2]]});
  const c=micro(s,84,1625,'<span style="background:#0c0c0c;padding:8px 14px;color:#fff;display:inline-block">Socialists in Union Square, New York, May Day 1912</span>',30.3,{w:800,size:24});
  return t=>{tf(d,0,(1-out(t,29.7,.9))*400,1+(t-29.7)*.02);tf(ph,0,(1-out(t,29.55,.8))*500);tf(ph.im,-(t-29.7)*14,0,1.03+(t-29.7)*.012)}});
cut(33.4,'left',.44);

// 12. Back to the pamphlet, both sides still pulling at it
scene(33.4,99,'paper',(r,s)=>{const sq=el(r,`left:300px;top:850px;width:620px;height:700px;background:${ACCENT}`);
  const f=el(r,`left:22px;top:700px;font-size:215px;font-weight:800;letter-spacing:-.07em;line-height:1;color:${INK};opacity:.16;white-space:nowrap`,'for'),g=el(r,`right:24px;top:1560px;font-size:215px;font-weight:800;letter-spacing:-.07em;line-height:1;color:${INK};opacity:.16;white-space:nowrap`,'against');
  const b=pamphlet(r,300,840,470,'z-index:5;');
  headline(s,{x:84,y:250,lines:[[92,400,'twenty-three@75 pages@76'],[92,400,'still@77 being@78'],[176,650,'argued_over@79',-6]]});
  micro(s,84,130,'<b>1848 to today</b>',33.8);
  return t=>{const k=out(t,33.3,.8);tf(sq,(1-k)*400,0);b.flip(22.99*(1-io(t,33.35,1.25)));tf(b,Math.sin(Math.max(0,t-35.4)*3)*7,(1-k)*120-(t-33.4)*5,1,-4+Math.sin(Math.max(0,t-35.4)*3)*1.6);tf(f,-(1-out(t,35.3,.7))*600,0);tf(g,(1-out(t,35.45,.7))*900,0)}});
ready();
