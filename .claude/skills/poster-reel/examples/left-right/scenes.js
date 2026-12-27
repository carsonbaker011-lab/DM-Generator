// "Left and right started as chairs": 24.9 s, 9 posters. Word numbers (@n) index words.js.
const DUR=24.9,ACCENT='#f0a500';   // marigold: not the colour of any side being described

// 1. The chair
scene(0,2.5,'paper',(r,s)=>{const ring=el(r,'left:130px;top:560px;width:820px;height:820px;border-radius:50%;border:3px dotted #0c0c0c;opacity:.35');
  const d=disc(s,590,900,370),d2=disc(s,170,1500,42),c=img(r,'chair.webp','left:215px;top:690px;width:680px;filter:drop-shadow(18px 26px 22px rgba(0,0,0,.35));z-index:5');
  headline(s,{x:235,y:330,lines:[[92,400,'left@0 and@1 right@2'],[92,400,'started@3 as@4',70],[178,600,'chairs@5',150]],lead:.95});
  micro(s,80,150,'<b>No. 01</b><br>Where the words come from',.1);micro(s,1000,150,'<b style="font-size:34px;letter-spacing:-.04em">LEFT<br>RIGHT</b>',.2,{align:'right'});
  micro(s,1000,1590,'Armchair made for Louis XVI, 1788<br>The Met, public domain',.4,{align:'right'});barcode(s,300,1590,.3);
  return t=>{const k=back(t,-.25,.8);tf(d,0,0,k);tf(d2,0,-t*14,back(t,.5,.5));tf(ring,0,0,1,t*7);tf(c,(1-out(t,-.3,.8))*160,-t*8,1+t*.012)}});
cut(2.5,'left',.44);

// 2. Versailles, 1789
scene(2.5,4.3,'paper',(r,s)=>{const sq=el(r,`left:330px;top:520px;width:470px;height:640px;background:${ACCENT}`);
  const big=el(r,'left:-22px;top:250px;white-space:nowrap;font-size:505px;font-weight:800;letter-spacing:-.075em;line-height:1;color:#0c0c0c;z-index:3','<span>17</span><span>89</span>'),yy=big.querySelectorAll('span');
  const ph=el(r,'left:90px;top:800px;width:900px;height:566px;overflow:hidden;z-index:4;box-shadow:0 30px 60px rgba(0,0,0,.35)');const im=img(ph,'estates.webp','width:1080px;left:-90px;top:-50px');
  headline(s,{x:84,y:1395,lines:[[150,500,'versailles@6']]});
  const hs=[[90,800],[990,800],[90,1366],[990,1366]].map(([x,y])=>el(r,`left:${x-9}px;top:${y-9}px;width:18px;height:18px;background:#fff;border:2px solid #0c0c0c;z-index:7`));
  rule(s,90,1590,900,2.9);micro(s,90,1608,'The Estates General meets, May 1789',3.0);
  return t=>{[at(7)-.06,3.3].forEach((q,i)=>{const o=out(t,q,.45);yy[i].style.cssText=`display:inline-block;opacity:${p(t,q,.18)};filter:${o<.99?`blur(${(1-o)*44}px)`:'none'};transform:translateX(${(1-o)*160}px)`});tf(big,-(t-2.6)*8,0);
    tf(sq,(1-out(t,2.4,.8))*500,0);tf(ph,(1-out(t,2.45,.85))*700,0);tf(im,0,0,1.02+(t-2.5)*.045);hs.forEach((h,i)=>tf(h,0,0,back(t,2.85+i*.06,.35)))}});
cut(4.30,'up',.46);

// 3 + 4. One wide room: the camera starts on the right-hand chair, then pans left across the aisle
scene(4.30,8.96,'black',(r,s)=>{const w=el(r,'inset:0');
  const side=(x,word)=>el(w,`left:${x}px;top:1000px;width:1080px;text-align:center;font-size:${word==='RIGHT'?395:500}px;font-weight:800;letter-spacing:-.065em;line-height:1;color:#1c1c1c`,word);
  const R=side(0,'RIGHT'),L=side(-1180,'LEFT');
  const lamp=(x)=>el(w,`left:${x-480}px;top:760px;width:960px;height:960px;border-radius:50%;background:radial-gradient(circle,rgba(240,165,0,.34),rgba(240,165,0,0) 65%)`);lamp(640);lamp(-660);
  el(w,'left:-1180px;top:1588px;width:2260px;height:3px;background:#fff;opacity:.35');
  const c1=img(w,'chair.webp','left:390px;top:905px;width:575px');
  const g2=el(w,'left:-960px;top:890px;width:540px;height:717px'),c2=img(g2,'chair2.webp','width:540px'),cap=img(g2,'cap.webp','left:215px;top:105px;width:185px');
  const h1=headline(s,{x:90,y:400,color:'#fff',until:6.29,lines:[[74,400,"the@8 king's@9 supporters@10"],[74,400,'sat@11 on@12 the@13'],[250,650,'right@14',-8]]});
  const h2=headline(s,{x:990,y:400,color:'#fff',align:'right',lines:[[74,400,'the@15 revolutionaries@16'],[74,400,'sat@17 on@18 the@19'],[270,650,'left@20']]});
  h1.children[2].style.color=h2.children[2].style.color=ACCENT;
  micro(s,90,150,'French National Assembly, 1789<br>Sides as seen from the president’s chair',4.54,{color:'#fff',w:460});
  const m1=el(w,'left:90px;top:1620px;width:400px;font-size:21px;font-weight:500;line-height:1.3;color:#fff;opacity:.7','Armchair made for Louis XVI, 1788'),m2=el(w,'left:-620px;top:1620px;width:400px;text-align:right;font-size:21px;font-weight:500;line-height:1.3;color:#fff;opacity:.7','French cap, about 1790');
  return t=>{const pan=io(t,6.22,.72);const v=Math.sin(Math.PI*pan);tf(w,pan*1180+(t-4.30)*-6*(1-pan)+(t-6.94)*6*pan,0);
    document.getElementById('mb').setAttribute('stdDeviation',v>.03&&t>6.22&&t<6.94?`${v*55} 0`:document.getElementById('mb').getAttribute('stdDeviation'));w.style.filter=v>.03&&t>6.22&&t<6.94?'url(#mbf)':'none';
    c1.style.transform=`translateX(${(1-out(t,4.24,.9))*420}px) scaleX(-1)`;
    const q=p(t,6.99,.32),drop=q<1?-(1-q*q)*900:0,sq=t>7.31?Math.sin((t-7.31)*30)*Math.exp(-(t-7.31)*11)*.07:0;cap.style.transformOrigin='50% 100%';cap.style.transform=`translateY(${drop}px) scale(${1+sq},${1-sq}) rotate(${-4}deg)`}});
cut(8.96,'up',.46);

// 5. Then came the big ideas
scene(8.96,11.08,'paper',(r,s)=>{const box=el(r,'left:300px;top:1330px;width:480px;height:700px;'),top=el(box,'left:0;top:0;width:480px;height:92px;background:linear-gradient(#b9b5aa,#8f8b81);clip-path:polygon(9% 0,91% 0,100% 100%,0 100%)'),fr=el(box,`left:0;top:91px;width:480px;height:620px;background:${ACCENT}`);
  const man=img(r,'standing.webp','left:440px;top:950px;width:160px;filter:brightness(0);z-index:4');const sh=el(r,'left:470px;top:1362px;width:260px;height:20px;background:radial-gradient(ellipse,rgba(0,0,0,.5),transparent 70%);z-index:3');
  headline(s,{x:540,y:500,align:'center',lines:[[84,400,'then@21 came@22 the@23'],[210,650,'big@24 ideas@25']]});
  rule(s,80,150,300,9.14);rule(s,80,150,260,9.19,{v:true});rule(s,1000,1300,420,9.24,{v:true});micro(s,1000,150,'1790 to 1867',9.24,{align:'right'});micro(s,80,1640,'Ideas take<br>the floor',9.34);
  return t=>{const k=out(t,8.86,.9);tf(box,0,(1-k)*700);tf(man,0,(1-k)*900);tf(sh,0,(1-k)*700);const z=1+(t-8.96)*.02;r.style.zoom=1;man.style.transform+=` scale(${z})`;man.style.transformOrigin='50% 100%'}});
cut(11.08,'left',.46);

// 6 to 8. Three people, three questions. Same layout, size and time for each; the disc carries across the cuts.
const face=(t0,t1,bg,o)=>scene(t0,t1,bg,(r,s)=>{const dark=bg==='black',ink=dark?'#fff':'#0c0c0c';
  const words=el(r,`left:-40px;top:1130px;width:3000px;font-size:400px;font-weight:800;letter-spacing:-.07em;line-height:.82;color:${dark?'#4a3608':'#0c0c0c'};opacity:${dark?1:.08};z-index:0;white-space:nowrap`,o.back+'<br>'+o.back);
  const d=disc(s,o.cx,1180,430,ACCENT,1),m=img(r,o.src,`${o.css};z-index:3;filter:contrast(1.08)`);
  headline(s,{x:o.hx,y:290,align:o.al,color:ink,lines:o.lines});
  micro(s,80,130,o.name,t0+.25,{color:ink,size:23,w:500});rule(s,80,195,250,t0+.2,{color:ink});
  const chip=el(r,`left:80px;top:1610px;z-index:20;border:2px solid ${dark?'#fff':'#fff'};background:#0c0c0c;color:#fff;font-size:24px;font-weight:600;letter-spacing:.02em;padding:9px 18px`,o.chip);
  const dd=el(r,`left:36px;top:1620px;width:30px;height:30px;border-radius:50%;background:${ACCENT};z-index:20;border:2px solid #fff`);
  return t=>{const k=out(t,t0-.12,.75);tf(m,(1-k)*o.from,0,1+(t-t0)*.018);tf(words,-(t-t0)*34);tf(d,lerp(o.px-o.cx,0,out(t,t0-.05,.7)),0,o.grow?1+io(t,t1-.36,.36)*3.2:1);
    tf(dd,0,0,back(t,t0+.4,.4));chip.style.clipPath=`inset(0 ${(1-out(t,t0+.45,.5))*100}% 0 0)`}});
face(11.08,14.04,'paper',{src:'mill.webp',css:'left:120px;top:690px;width:1010px',cx:600,px:600,from:500,back:'free free',hx:90,al:'left',
  lines:[[70,400,'liberalism@26 asked@27'],[92,400,'who@28 protects@29 your@30'],[196,650,'freedom?@31',-6]],name:'<b>John Stuart Mill</b><br>On Liberty, 1859',chip:'LIBERALISM'});
cut(14.04,'fade',.34);
face(14.04,17.04,'paper',{src:'burkeportrait.webp',css:'left:150px;top:690px;width:1040px',cx:480,px:600,from:-500,grow:true,back:'keep keep',hx:90,al:'left',
  lines:[[70,400,'conservatism@32 asked@33'],[92,400,"what@34 is@35 worth@36"],[196,650,'keeping?@37',-6]],name:'<b>Edmund Burke</b><br>Reflections, 1790',chip:'CONSERVATISM'});
cut(17.04,'fade',.3);
face(17.04,19.94,'black',{src:'marx.webp',css:'left:130px;top:690px;width:1010px',cx:600,px:480,from:500,back:'work work',hx:90,al:'left',
  lines:[[70,400,'socialism@38 asked@39'],[92,400,'who@40 owns@41 the@42'],[196,650,'work?@43',-6]],name:'<b>Karl Marx</b><br>Capital, 1867',chip:'SOCIALISM'});
cut(19.94,'fade',.36);

// 9. Back to the chairs, now face to face
scene(19.94,99,'black',(r,s)=>{const yr=el(r,'left:0;top:420px;width:1080px;text-align:center;font-size:400px;font-weight:800;letter-spacing:-.07em;line-height:1;color:#fff;font-variant-numeric:tabular-nums');
  headline(s,{x:540,y:300,align:'center',color:'#fff',until:21.24,lines:[[84,400,'two@44 centuries@45 later@46']]});
  const room=el(r,'left:0;top:1000px;width:1080px;height:690px;overflow:hidden;-webkit-mask:linear-gradient(transparent,#000 35%,#000 60%,transparent)'),im=img(room,'estates.webp','width:1300px;left:-110px;top:-60px');
  const type=el(r,'left:0;top:1120px;width:1080px;text-align:center;font-size:300px;font-weight:800;letter-spacing:-.07em;line-height:.86;color:#4a3608','LEFT<br>RIGHT');
  const d=disc(s,540,1290,70,ACCENT,2);
  const a=img(r,'chair2.webp','left:20px;top:1080px;width:440px;z-index:4'),b=img(r,'chair.webp','left:590px;top:1090px;width:470px;z-index:4');el(r,'left:0;top:1665px;width:1080px;height:3px;background:#fff;opacity:.35');
  headline(s,{x:540,y:430,align:'center',color:'#fff',lines:[[92,400,"we're@47 still@48 arguing@49"],[92,400,'over@50 the@51'],[270,650,'seats@52']]});
  return t=>{const c=io(t,19.99,1.15),g=p(t,21.22,.22);yr.textContent=Math.round(lerp(1789,2026,c));yr.style.opacity=1-g;yr.style.filter=g?`blur(${g*30}px)`:'none';tf(yr,0,0,1+g*.25);
    const k=out(t,21.29,.8);im.style.opacity=.55*(1-out(t,21.24,.5));tf(im,0,0,1+(t-19.94)*.05);type.style.opacity=k;tf(type,0,(1-k)*80);
    a.style.transform=`translateX(${(1-k)*-600+Math.max(0,t-22.04)*5}px)`;b.style.transform=`translateX(${(1-k)*600-Math.max(0,t-22.04)*5}px) scaleX(-1)`;tf(d,0,Math.sin((t-21.84)*2.2)*12,back(t,21.94,.5))}});
ready();
