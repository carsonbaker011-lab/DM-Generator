// "Twenty-three pages": the history of Marxism, 37.3 s. Hero object: the 1848 pamphlet. Second motif: dots as people.
const DUR=37.3,ACCENT='#d9281c',INK='#0c0c0c';
document.head.insertAdjacentHTML('beforeend','<style>.pg{position:absolute;inset:0;background:linear-gradient(90deg,#cfc8b6,#e9e3d3 9%,#efe9da);transform-origin:0 50%;box-shadow:0 0 0 1px rgba(0,0,0,.14)}</style>');

// The pamphlet, with the real 1848 cover. flip = number of pages turned (0 = closed).
function pamphlet(par,x,y,w,css=''){const h=w*1.58,u=w/100,o=el(par,`left:${x}px;top:${y}px;width:${w}px;height:${h}px;perspective:${w*4}px;transform-origin:50% 60%;${css}`),shadow=el(o,'inset:0;box-shadow:26px 40px 60px rgba(0,0,0,.45)');
  const lines=(n)=>{let s='';for(let i=0;i<27;i++)s+=`<i style="position:absolute;left:12%;top:${11+i*2.95}%;height:${.62*u}px;width:${i%7==6?41+n*5%22:76}%;background:#2a2620;opacity:.5"></i>`;return s+`<b style="position:absolute;left:0;right:0;top:4.6%;text-align:center;font:500 ${4*u}px IT;color:#2a2620">${n}</b>`};
  const base=el(o,'inset:0');base.className='pg';base.innerHTML=lines(23);const L=[];
  for(let i=22;i>=0;i--){const g=el(o,'');g.className='pg';g.style.zIndex=30-i;
    g.innerHTML=i?lines(i):`<img src="img/cover.webp" style="position:absolute;inset:0;width:100%;height:100%">`;L[i]=g}
  o.flip=n=>L.forEach((g,i)=>{const k=clamp(n-i),a=-k*172;g.style.transform=`rotateY(${a}deg)`;g.style.zIndex=k>.5?30+i:30-i;g.style.opacity=k>=1&&i<n-4?0:1;g.style.filter=k>0&&k<1?`brightness(${1-Math.sin(k*Math.PI)*.35})`:'none'});o.flip(0);return o}
// photo print with a white border; bw photo filling a box; caption over photos
const shot=(par,src,box,icss,f='contrast(1.12)')=>{const d=el(par,box+';overflow:hidden');d.im=img(d,src,icss+`;max-width:none;filter:${f}`);return d};
const tag=(s,x,y,html,a,o={})=>micro(s,x,y,`<span style="background:#0c0c0c;color:#fff;padding:7px 13px;display:inline-block">${html}</span>`,a,{w:800,...o});
const slam=(ys,qs,t,dx=150)=>ys.forEach((e,i)=>{const k=out(t,qs[i],.42);e.style.cssText=`display:inline-block;opacity:${p(t,qs[i],.16)};filter:${k<.99?`blur(${(1-k)*44}px)`:'none'};transform:translateX(${(1-k)*dx}px)`});
const year=(r,y,a,b,color,size=525)=>el(r,`left:-24px;top:${y}px;white-space:nowrap;font-size:${size}px;font-weight:800;letter-spacing:-.075em;line-height:1;color:${color};z-index:6`,`<span>${a}</span><span>${b}</span>`).querySelectorAll('span');
// canvas layer for dots
function layer(r,z=2){const c=document.createElement('canvas');c.width=W;c.height=H;c.style.cssText=`position:absolute;left:0;top:0;z-index:${z}`;r.appendChild(c);const x=c.getContext('2d');x.dot=(a,b,q,f,o=1)=>{if(q<=0||o<=0)return;x.globalAlpha=o;x.fillStyle=f;x.beginPath();x.arc(a,b,q,0,7);x.fill();x.globalAlpha=1};return x}
const rnd=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)};
const duo=(par,src,box,icss,mode='normal',bg='#e6e3da')=>{const d=el(par,box+`;overflow:hidden;background:${bg}`);d.im=img(d,src,icss+`;mix-blend-mode:${mode};max-width:none`);return d};

// 1. The pamphlet
scene(0,1.84,'paper',(r,s)=>{const sq=el(r,`left:300px;top:640px;width:620px;height:760px;background:${ACCENT}`),b=pamphlet(r,265,690,500,'z-index:5;');
  headline(s,{x:120,y:290,lines:[[92,400,'it@0 began@1 as@2 a@3'],[186,650,'pamphlet@4',-6]]});
  micro(s,80,140,'<b>No. 02</b><br>A history of Marxism',.1);micro(s,1000,140,'By Karl Marx and<br>Friedrich Engels',.2,{align:'right'});micro(s,1000,1600,'Cover of the first edition,<br>London, February 1848',.4,{align:'right',w:500});barcode(s,80,1600,.3);
  return t=>{const k=out(t,-.35,.9);tf(sq,(1-out(t,-.3,.7))*400,0);tf(b,0,(1-k)*500-t*8,1+t*.015,lerp(9,-5,k)-t*.6)}});
cut(1.84,'up',.42);

// 2. Twenty-three pages: the pages riffle and the number counts
scene(1.84,3.34,'black',(r,s)=>{const n=el(r,`left:0;top:215px;width:1080px;text-align:center;font-size:860px;font-weight:800;letter-spacing:-.08em;line-height:1;color:${ACCENT};font-variant-numeric:tabular-nums`),b=pamphlet(r,470,800,480,'z-index:5;');
  headline(s,{x:80,y:1560,color:'#fff',lines:[[120,500,'twenty-three@5 pages@6']]});
  return t=>{const k=io(t,1.8,1.25)*23;n.textContent=Math.max(1,Math.round(k));b.flip(Math.min(k,22.99));tf(b,0,0,1.0+(t-1.84)*.03,4)}});
cut(3.34,'none');

// 3. London, 1848: the Chartist rally, one of the first photographs of a crowd
scene(3.34,5.68,ACCENT,(r,s)=>{r.className='';r.style.background=ACCENT;
  const ph=duo(r,'chartist.webp','left:0;top:700px;width:1080px;height:1220px','height:1250px;left:-300px;top:-10px;filter:contrast(1.45) brightness(1.3)','multiply',ACCENT);ph.style.webkitMask='linear-gradient(transparent,#000 22%)';const y=year(r,385,'18','48',INK);
  headline(s,{x:84,y:215,color:'#fff',lines:[[170,600,'london@7']]});
  tag(s,84,1640,'Workers rally for the vote. Kennington Common,<br>London, 10 April 1848',3.75);
  return t=>{tf(ph,0,(1-out(t,3.2,.7))*400);tf(ph.im,-(t-3.3)*26,0,1.03);slam(y,[4.12,4.74],t)}});
cut(5.68,'left',.44);

// 4. Marx looks at the factories
scene(5.68,7.56,'paper',(r,s)=>{const ph=duo(r,'menzel.webp','left:0;top:760px;width:1080px;height:760px','height:900px;left:-130px;top:-60px;filter:contrast(1.25) brightness(1.5)','multiply',ACCENT);
  const m=img(r,'marx.webp','left:330px;top:760px;width:860px;z-index:5;filter:contrast(1.1)');
  headline(s,{x:84,y:300,lines:[[100,400,'karl@9 marx@10 looked@11'],[100,400,'at@12 the@13'],[190,650,'factories@14',-6]]});
  micro(s,84,1560,'Behind: Adolph Menzel,<br>The Iron Rolling Mill, 1875',5.95);rule(s,84,1540,240,5.9);
  return t=>{tf(ph,(1-out(t,5.6,.7))*-300,0);tf(ph.im,-(t-5.6)*26,0,1.04);tf(m,(1-out(t,5.6,.8))*420,0,1+(t-5.7)*.02)}});
cut(7.56,'up',.42);

// 5. Two classes: the camera climbs the 1911 "Pyramid of Capitalist System" poster
scene(7.56,11.12,'black',(r,s)=>{const w=shot(r,'pyramid.webp','inset:0','width:1080px;left:0;top:0;transform-origin:0 0','none');
  const sh=el(r,'left:0;top:0;width:1080px;height:760px;background:linear-gradient(#060606 62%,transparent);z-index:4'),b1=el(r,`left:0;top:1330px;width:1080px;height:250px;background:${ACCENT};z-index:4`);
  headline(s,{x:84,y:230,color:'#fff',until:9.1,lines:[[100,400,'and@15 saw@16'],[190,650,'two@17 classes@18',-6]]});
  headline(s,{x:84,y:1352,color:'#fff',until:10.0,lines:[[200,700,'owners@19',-6]]});headline(s,{x:84,y:1352,color:'#fff',lines:[[200,700,'workers@21',-6]]});
  tag(s,84,1610,'“Pyramid of Capitalist System”, American poster, 1911',7.8);
  return t=>{const a=io(t,8.85,.6),b=io(t,9.85,.65),z=lerp(lerp(1,2.5,a),1.95,b)*(1+(t-7.5)*.012);
    const cx=lerp(lerp(540,545,a),540,b),cy=lerp(lerp(640,255,a),1165,b),sy=lerp(lerp(1150,760,a),985,b);w.im.style.transform=`translate(${540-cx*z}px,${sy-cy*z}px) scale(${z})`;
    sh.style.opacity=1-a;b1.style.transform=`translateX(${(1-out(t,9.15,.5))*-1080}px)`}});
cut(11.12,'none');

// 6. "The workers would win": a glassworks boy, then the barricades of Paris
scene(11.12,12.62,'black',(r,s)=>{const ph=shot(r,'boy.webp','inset:0','width:1330px;left:-190px;top:120px','contrast(1.2) brightness(1.12)');el(r,'inset:0;background:linear-gradient(#060606 16%,transparent 42%)');
  headline(s,{x:84,y:290,color:'#fff',lines:[[100,400,'he@22 said@23 the@24'],[190,650,'workers@25',-6],[100,400,'would@26']]});
  tag(s,84,1610,'Glassworks boy on the night shift, Indiana, 1908.<br>Photo: Lewis Hine',11.3);return t=>tf(ph.im,0,0,1+(t-11.1)*.035)});
cut(12.62,'none');
scene(12.62,13.3,'black',(r,s)=>{const ph=duo(r,'barricade.webp','inset:0','height:1960px;left:-760px;top:-20px;filter:contrast(1.3) brightness(1.25)','multiply',ACCENT);
  const w=el(r,'left:-14px;top:300px;font-size:600px;font-weight:800;letter-spacing:-.075em;line-height:1;color:#fff','win');tag(s,84,1610,'Barricade, Paris Commune, 18 March 1871',12.62);
  return t=>{tf(ph.im,-(t-12.6)*50,0,1.03);const k=out(t,12.58,.35);w.style.filter=k<.99?`blur(${(1-k)*40}px)`:'none';tf(w,0,0,1.25-.25*k)}});
cut(13.3,'fade',.3);

// 7. The funeral
scene(13.3,16.94,'black',(r,s)=>{const x=layer(r,3),g=shot(r,'marxphoto.webp','left:375px;top:985px;width:330px;height:420px;border:10px solid #efece3','width:330px;left:-10px;top:-6px'),e=img(r,'engels.webp','left:640px;top:1290px;width:560px;z-index:4;filter:brightness(.62) contrast(1.1)');
  headline(s,{x:540,y:380,align:'center',color:'#fff',lines:[[90,400,'when@28 he@29 died@30'],[160,650,'about@31 a@32 dozen@33'],[90,400,'people@34 came@35 to@36 his@37 funeral@38']]});
  micro(s,84,1580,'Highgate Cemetery, London, 17 March 1883.<br>Accounts of the number vary.<br>Right: Friedrich Engels, who gave the eulogy',13.7,{color:'#fff',w:520});
  return t=>{x.clearRect(0,0,W,H);tf(g,0,0,1+(t-13.2)*.01);g.style.opacity=out(t,13.3,.6);tf(e,(1-out(t,14.9,.9))*560,0);for(let i=0;i<12;i++){const l=i<6;x.dot(l?300:780,1000+(i%6)*78,17*back(t,14.3+i*.075,.35),'#fff')}}});
cut(16.94,'none');

// 8. Russia, 1917: three images in three seconds
scene(16.94,17.7,'black',(r,s)=>{const ph=duo(r,'petrograd.webp','inset:0','height:1990px;left:-900px;top:-20px;filter:contrast(1.3) brightness(1.15)','multiply',ACCENT);
  headline(s,{x:84,y:250,color:'#fff',lines:[[230,650,'then@39',-8]]});tag(s,84,1610,'Shooting on Nevsky Prospekt, Petrograd, July 1917',16.94);return t=>tf(ph.im,-(t-16.9)*40,0,1.04)});
cut(17.7,'none');
scene(17.7,18.34,'black',(r,s)=>{const ph=shot(r,'lenin.webp','inset:0','height:1960px;left:-520px;top:-20px','contrast(1.15)');el(r,'inset:0;background:linear-gradient(rgba(0,0,0,.8),transparent 34%)');
  headline(s,{x:84,y:210,color:'#fff',lines:[[250,650,'russia@40',-8]]});tag(s,84,1610,'Lenin speaking in Moscow, May 1920',17.7);return t=>tf(ph.im,-(t-17.7)*36,0,1.0+(t-17.7)*.05)});
cut(18.34,'none');
scene(18.34,20.02,'black',(r,s)=>{const ph=shot(r,'bolshevik.webp','inset:0','height:1940px;left:-560px;top:-10px','none'),y=year(r,1090,'19','17','#fff');
  el(r,'left:0;top:900px;width:1080px;height:1020px;background:linear-gradient(transparent,rgba(0,0,0,.62) 55%)');tag(s,84,1640,'Boris Kustodiev, “The Bolshevik”, 1920',18.5);
  return t=>{tf(ph.im,-(t-18.3)*46,0,1.02);slam(y,[18.32,18.98],t)}});
cut(20.02,'left',.42);

// 9. China, 1949: flag, gate and the proclamation
scene(20.02,22.12,'black',(r,s)=>{r.style.background='#de2910';const G='#ffde00',star='polygon(50% 0,61.2% 34.5%,97.6% 34.5%,68.2% 55.9%,79.4% 90.5%,50% 69.1%,20.6% 90.5%,31.8% 55.9%,2.4% 34.5%,38.8% 34.5%)';
  const ray=el(r,'left:-960px;top:-760px;width:3000px;height:3000px;border-radius:50%;background:repeating-conic-gradient(rgba(255,222,0,.17) 0 6deg,transparent 6deg 12deg)');
  const st=[[90,150,330,0],[440,130,105,24],[540,235,105,46],[540,375,105,4],[440,480,105,24]].map(([x,y,w,a])=>[el(r,`left:${x}px;top:${y}px;width:${w}px;height:${w}px;background:${G};clip-path:${star}`),a]);
  const gate=el(r,'left:0;top:560px;width:1080px;height:650px;overflow:hidden;mix-blend-mode:multiply;-webkit-mask:linear-gradient(transparent 4%,#000 34%)');gate.im=img(gate,'tiananmen.webp','width:1300px;left:-110px;top:-60px;max-width:none;filter:contrast(1.7) brightness(1.35)');
  const mao=shot(r,'maoproc.webp','left:0;top:1130px;width:1080px;height:790px;z-index:4','width:1080px;left:0;top:0'),y=year(r,790,'19','49','#fff',500);
  headline(s,{x:640,y:560,color:'#fff',lines:[[165,650,'china@42']]});
  const a=tag(s,84,1690,'Mao Zedong proclaims the People’s Republic,<br>Tiananmen Gate, 1 October 1949',20.75);
  return t=>{tf(ray,0,0,1,(t-20)*9);st.forEach(([e,a],i)=>tf(e,0,0,back(t,19.95+i*.06,.45),a));tf(gate.im,0,0,1.02+(t-20)*.02);tf(mao,0,(1-out(t,20.42,.6))*800);tf(mao.im,0,0,1.02+(t-20.4)*.025);slam(y,[20.58,21.18],t)}});
cut(22.12,'fade',.3);

// 10. A third of the world: the flags, then the man they claimed
scene(22.12,26.33,'black',(r,s)=>{const F=['su','cn','pl','vn','cu','yu','cz','kp','hu','ao','la','mz'],fl=F.map((c,i)=>{const e=el(r,`left:${72+i%3*318}px;top:${772+Math.floor(i/3)*237}px;width:300px;height:225px;overflow:hidden;background:${c==='su'?'#cd0000':'#fff'};box-shadow:0 14px 30px rgba(0,0,0,.6)`);
    if(c==='su')e.innerHTML='<b style="position:absolute;left:22px;top:2px;font:400 92px DejaVu Sans;color:#ffd700">☭</b>';
    else if(c==='yu')e.innerHTML='<i style="position:absolute;inset:0;background:linear-gradient(#003893 33.3%,#fff 33.3% 66.6%,#de0000 66.6%)"></i><svg viewBox="0 0 100 100" style="position:absolute;left:80px;top:42px;width:140px"><path d="M50 4 61 37H96L68 58 79 92 50 71 21 92 32 58 4 37H39Z" fill="#de0000" stroke="#fcd115" stroke-width="5"/></svg>';
    else img(e,`flag-${c}.svg`,'left:0;top:0;width:300px;height:225px');
    e.sheen=el(e,'inset:0 -100%;background:repeating-linear-gradient(100deg,rgba(0,0,0,.22) 0,rgba(255,255,255,.14) 60px,rgba(0,0,0,.22) 120px)');return e});
  const m=img(r,'marx.webp','left:230px;top:1010px;width:780px;z-index:5;filter:contrast(1.1) drop-shadow(0 0 40px rgba(0,0,0,.8))');
  headline(s,{x:84,y:215,color:'#fff',lines:[[84,400,'by@44 the@45 eighties@46'],[200,650,'a@47 third@48',-6],[84,400,'of@49 the@50 world@51 lived@52 under@53'],[84,400,'states@54 built@55 in@56 his@57 name@58']]});
  tag(s,72,1722,'Flags of twelve communist-led states, mid-1980s',23.0);
  return t=>{fl.forEach((e,i)=>{const q=22.35+i*.085;tf(e,0,Math.sin(t*2.2+i)*4,back(t,q,.4),0);e.sheen.style.transform=`translateX(${(t*60)%120-60}px)`;e.style.filter=`brightness(${1-.45*io(t,24.95,.5)})`});tf(m,0,(1-out(t,24.95,.7))*1000,1+(t-25)*.02)}});
cut(26.33,'none');

// 11. The dead: forced labour on the White Sea Canal; the picture goes dark
scene(26.33,29.68,'black',(r,s)=>{const ph=shot(r,'canal.webp','left:0;top:640px;width:1080px;height:1280px','height:1300px;left:-200px;top:-10px','contrast(1.15) brightness(.95)');
  el(r,'left:0;top:630px;width:1080px;height:1290px;background:linear-gradient(#060606,transparent 24%,transparent 62%,#060606 88%)');
  headline(s,{x:84,y:240,color:'#fff',lines:[[200,650,'tens@59 of@60',-6],[200,650,'millions@61',-6],[96,400,'died@62 in@63 famine@64 and@65 terror@66']]});
  micro(s,84,1580,'Pictured: prisoners building the White Sea Canal, USSR, 1932.<br>Soviet famine, 1930 to 1933. Great Terror, 1937 to 1938.<br>China’s famine, 1959 to 1961.',26.9,{color:'#fff',size:27,w:900});
  return t=>{tf(ph.im,-(t-26.3)*14,0,1+(t-26.3)*.012);ph.style.opacity=1-.72*io(t,28.6,1.1)}});
cut(29.68,'up',.46);

// 12. Elsewhere: unions and parties
scene(29.68,33.4,'paper',(r,s)=>{const d=disc(s,770,850,300),ph=duo(r,'union.webp','left:0;top:960px;width:1080px;height:960px;z-index:3','height:1010px;left:-90px;top:-20px;filter:contrast(1.15)');
  headline(s,{x:84,y:210,lines:[[92,400,'elsewhere@67'],[92,400,'his@68 ideas@69 inspired@70'],[200,650,'unions@71',-6],[120,650,'and@72 labor@73 parties@74',-2]]});
  const c=micro(s,84,1625,'<span style="background:#0c0c0c;padding:8px 14px;color:#fff;display:inline-block">Socialists in Union Square, New York, May Day 1912</span>',30.3,{w:800,size:24});
  return t=>{tf(d,0,(1-out(t,29.7,.9))*400,1+(t-29.7)*.02);tf(ph,0,(1-out(t,29.55,.8))*500);tf(ph.im,-(t-29.7)*14,0,1.03+(t-29.7)*.012)}});
cut(33.4,'left',.44);

// 13. Back to the pamphlet, buried in its own history
scene(33.4,99,'paper',(r,s)=>{const P=[['chartist',-60,700,560,-9,'1848',34.0],['lenin',560,690,580,7,'1920',34.35],['maoproc',-50,1290,560,6,'1949',34.95],['nixon',560,1270,570,-6,'1972',35.3],['crane',290,1490,500,3,'1989',35.62]].map(([n,x,y,w,a,l,q])=>{const e=el(r,`left:${x}px;top:${y}px;width:${w}px;background:#fbf9f3;padding:14px 14px 0;box-shadow:0 18px 40px rgba(0,0,0,.4);z-index:3`,`<img src="img/${n}.webp" style="display:block;width:100%;height:${w*.64}px;object-fit:cover;filter:grayscale(1) contrast(1.1)"><p style="font-size:30px;font-weight:700;letter-spacing:-.03em;text-align:center;padding:8px 2px 10px">${l}</p>`);return[e,a,q]});
  const b=pamphlet(r,325,820,430,'z-index:5;');
  headline(s,{x:84,y:215,lines:[[92,400,'twenty-three@75 pages@76'],[92,400,'still@77 being@78'],[176,650,'argued_over@79',-6]]});
  micro(s,84,130,'<b>1848 to today</b>',33.8);
  return t=>{const k=out(t,33.3,.8);b.flip(22.99*(1-io(t,33.35,1.1)));tf(b,0,(1-k)*120-(t-33.4)*4,1,-4);P.forEach(([e,a,q])=>{const o=out(t,q,.38);e.style.opacity=p(t,q,.08);tf(e,0,0,1.5-.5*o+(t-q)*.004,a+(1-o)*8)})}});
ready();
