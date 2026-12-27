// "Never used the word": a history of capitalism, 42.95 s. Hero object: the word itself, blacked out, revealed, blacked out again so the reel loops.
const DUR=42.95,ACCENT='#17a05a',INK='#0c0c0c';
const shot=(par,src,box,icss,f='contrast(1.12)')=>{const d=el(par,box+';overflow:hidden');d.im=img(d,src,icss+`;max-width:none;filter:${f}`);return d};
const duo=(par,src,box,icss,bg=ACCENT)=>{const d=el(par,box+`;overflow:hidden;background:${bg}`);d.im=img(d,src,icss+';mix-blend-mode:multiply;max-width:none');return d};
const tag=(s,x,y,html,a,o={})=>micro(s,x,y,`<span style="background:#0c0c0c;color:#fff;padding:7px 13px;display:inline-block">${html}</span>`,a,{w:800,size:24,...o});
const slam=(ys,qs,t,dx=150)=>ys.forEach((e,i)=>{const k=out(t,qs[i],.42);e.style.cssText=`display:inline-block;opacity:${p(t,qs[i],.16)};filter:${k<.99?`blur(${(1-k)*44}px)`:'none'};transform:translateX(${(1-k)*dx}px)`});
const year=(r,y,a,b,color,size=525)=>el(r,`left:-24px;top:${y}px;white-space:nowrap;font-size:${size}px;font-weight:800;letter-spacing:-.075em;line-height:1;color:${color};z-index:6`,`<span>${a}</span><span>${b}</span>`).querySelectorAll('span');
const shade=(r,css,z=4)=>el(r,`inset:0;z-index:${z};background:linear-gradient(${css})`);
// the word, edge to edge, with a censor bar that wipes across it. bar(k): 0 = word showing, 1 = blacked out
function theWord(r,y,color,barColor){const w=el(r,`left:36px;top:${y}px;font-size:226px;font-weight:800;letter-spacing:-.07em;line-height:1;color:${color};white-space:nowrap;z-index:20`,'capitalism'),b=el(r,`left:0;top:${y+14}px;width:1080px;height:250px;background:${barColor};z-index:21;transform-origin:0 50%`);w.bar=(k,lift=0)=>{b.style.transform=lift?`translateX(${lift*1100}px)`:`scaleX(${k})`};return w}
function layer(r,z=2){const c=document.createElement('canvas');c.width=W;c.height=H;c.style.cssText=`position:absolute;left:0;top:0;z-index:${z}`;r.appendChild(c);return c.getContext('2d')}

// 1. Hook. Everything readable on frame 0, then the word is censored on "never used"
scene(0,3,'paper',(r,s)=>{r.style.background=ACCENT;const m=img(r,'smith.webp','left:-10px;top:950px;width:1130px;z-index:5;filter:contrast(1.18) brightness(1.18)');
  const a=el(r,'left:46px;top:232px;font-size:112px;font-weight:500;letter-spacing:-.055em;line-height:1;color:#fff;z-index:20','the father of'),w=theWord(r,340,INK,INK);
  headline(s,{x:46,y:622,color:'#fff',lines:[[140,700,'never@4 used@5'],[140,700,'the@6 word@7']]});
  return t=>{w.bar(io(t,1.42,.34));tf(m,0,-t*10,1+t*.02);tf(w,0,0,1+.05*(1-out(t,0,.5)));w.style.transformOrigin='0 50%'}});
cut(3,'up',.42);

// 2. Adam Smith, 1776
scene(3,6.32,'paper',(r,s)=>{const sq=el(r,`left:0;top:900px;width:1080px;height:1020px;background:${ACCENT}`),y=year(r,360,'17','76',INK);
  const k=el(r,'left:70px;top:820px;width:560px;height:811px;z-index:7;border:12px solid #fbf9f3;box-shadow:0 26px 50px rgba(0,0,0,.4);overflow:hidden');k.im=img(k,'kay.webp','width:560px;left:0;top:0;max-width:none');
  const b=el(r,'left:560px;top:930px;width:440px;height:560px;z-index:8;background:#f6f1e2;box-shadow:0 26px 50px rgba(0,0,0,.45);overflow:hidden');img(b,'book.webp','width:440px;left:0;top:6px;mix-blend-mode:multiply');
  headline(s,{x:84,y:215,lines:[[150,600,'adam@8 smith@9']]});tag(s,560,1512,'His book, <i>The Wealth of Nations</i>',4.6,{w:460});
  return t=>{tf(sq,0,(1-out(t,2.9,.7))*600);tf(k,(1-out(t,3.0,.7))*-700,0,1,-3+(t-3)*.4);tf(b,(1-out(t,4.3,.7))*700,0,1,4-(t-3)*.4);slam(y,[4.2,4.86],t)}});
cut(6.32,'none');

// 3. One man alone: at most twenty pins, drawn one by one
const pin=(x,a,b,h,c)=>{x.strokeStyle=c;x.lineWidth=5;x.lineCap='round';x.beginPath();x.moveTo(a,b);x.lineTo(a,b+h);x.stroke();x.fillStyle=c;x.beginPath();x.arc(a,b,11,0,7);x.fill()};
scene(6.32,9.9,'black',(r,s)=>{const x=layer(r,6);
  headline(s,{x:84,y:290,color:'#fff',lines:[[104,400,'one@11 man@12 alone@13'],[104,400,"couldn't@14 make@15"],[250,750,'20_pins@16',-8],[104,400,'a@18 day@19']]});
  micro(s,84,1500,'Smith’s words: he “could not make twenty”',7.9,{color:'#fff',size:26,w:800});
  return t=>{x.clearRect(0,0,W,H);for(let i=0;i<20;i++){const k=back(t,7.5+i*.07,.3);if(k>0){x.globalAlpha=Math.min(1,k);pin(x,110+i*45,1120+(1-k)*60,190,'#fff')}}x.globalAlpha=1}});
cut(9.9,'none');

// 4. Ten men: a real pin workshop, then 48,000 marks, one per pin
scene(9.9,11.86,'paper',(r,s)=>{const w=shot(r,'workshop.webp','left:0;top:760px;width:1080px;height:720px;background:#fff','height:760px;left:-60px;top:-10px','contrast(1.05) brightness(1.5)');
  headline(s,{x:84,y:290,lines:[[230,750,'ten_men@20',-8],[104,400,'splitting@22 the@23 work@24']]});
  tag(s,84,1500,'Pin-maker’s workshop, Diderot’s <i>Encyclopédie</i>, 1763',10.1);return t=>tf(w.im,-(t-9.9)*45,0,1.03)});
cut(11.86,'none');
scene(11.86,13.56,ACCENT,(r,s)=>{r.className='';r.style.background=ACCENT;const x=layer(r,1);
  const n=el(r,'left:0;top:560px;width:1080px;text-align:center;font-size:268px;font-weight:800;letter-spacing:-.075em;line-height:1;color:#fff;z-index:5;font-variant-numeric:tabular-nums;text-shadow:0 0 50px #17a05a,0 0 50px #17a05a,0 0 24px #17a05a');
  const c=el(r,'left:0;top:880px;width:1080px;text-align:center;font-size:104px;font-weight:600;letter-spacing:-.05em;color:#fff;z-index:5;text-shadow:0 0 30px #17a05a,0 0 30px #17a05a','pins a day');
  tag(s,84,1500,'48,000 marks on this frame, one per pin',12.5);
  return t=>{const k=Math.round(48000*io(t,11.8,1.1));x.clearRect(0,0,W,H);x.fillStyle='rgba(12,12,12,.9)';for(let i=0;i<k;i++){const a=i%200,b=(i/200)|0;x.fillRect(2+a*5.4,3+b*8,2.6,5.4)}n.textContent=k.toLocaleString('en-US');tf(n,0,0,1+(t-11.8)*.03);c.style.opacity=p(t,12.4,.3)}});
cut(13.56,'none');

// 5. Steam, railroads, skyscrapers
scene(13.56,15.05,'black',(r,s)=>{const a=shot(r,'coal.webp','inset:0','height:1960px;left:-1130px;top:-20px','none');shade(r,'rgba(0,0,0,.72),transparent 45%');
  headline(s,{x:84,y:260,color:'#fff',lines:[[104,400,'then@28 came@29'],[290,750,'steam@30',-10]]});tag(s,84,1500,'<i>Coalbrookdale by Night</i>, 1801',13.7);return t=>tf(a.im,-(t-13.5)*70,0,1.03)});
cut(15.05,'none');
scene(15.05,16.02,'black',(r,s)=>{const a=duo(r,'shake.webp','inset:0','height:1960px;left:-760px;top:-20px;filter:contrast(1.3) brightness(1.3)');
  headline(s,{x:60,y:300,color:'#fff',lines:[[240,750,'railroads@31']]});tag(s,84,1500,'East meets west, Promontory, Utah, 1869',15.1);return t=>tf(a.im,-(t-15)*55,0,1.03)});
cut(16.02,'none');
scene(16.02,17.38,'black',(r,s)=>{const a=shot(r,'icarus.webp','inset:0','height:1960px;left:-640px;top:-20px','contrast(1.2)');shade(r,'rgba(0,0,0,.6),transparent 40%');
  headline(s,{x:58,y:300,color:'#fff',lines:[[176,750,'skyscrapers@32']]});tag(s,84,1500,'Building the Empire State, 1930. Photo: Lewis Hine',16.1);return t=>tf(a.im,0,(t-16)*30,1.05)});
cut(17.38,'fade',.3);

// 6. Who paid for it: cotton, then the mills
scene(17.38,19.88,'black',(r,s)=>{const a=shot(r,'drayton.webp','left:0;top:750px;width:1080px;height:710px','height:740px;left:-60px;top:-10px','contrast(1.15)');
  headline(s,{x:84,y:290,color:'#fff',lines:[[230,750,'cotton@33',-8],[104,400,'picked@34 by@35'],[104,650,'enslaved@36 people@37']]});
  tag(s,71,1480,'Enslaved people on the Drayton plantation, South Carolina,<br>1862, after its owner fled the Union army',17.8);return t=>tf(a.im,-(t-17.4)*24,0,1.03)});
cut(19.88,'none');
scene(19.88,20.68,'black',(r,s)=>{const a=shot(r,'sadie.webp','inset:0','height:1960px;left:-1130px;top:-20px','contrast(1.15)');shade(r,'rgba(0,0,0,.75),transparent 40%');
  headline(s,{x:70,y:300,color:'#fff',lines:[[250,750,'children@38',-8]]});return t=>tf(a.im,-(t-19.8)*45,0,1.03)});
cut(20.68,'none');
scene(20.68,21.8,'black',(r,s)=>{const a=shot(r,'addie.webp','inset:0','height:1800px;left:-300px;top:170px','contrast(1.12)');shade(r,'rgba(0,0,0,.8),transparent 34%');
  headline(s,{x:70,y:215,color:'#fff',lines:[[170,650,'in@39 the@40 mills@41',-6]]});tag(s,84,1500,'Addie Card, 12, cotton mill spinner, Vermont, 1910.<br>Photo: Lewis Hine',20.75);return t=>tf(a.im,0,0,1+(t-20.7)*.03)});
cut(21.8,'left',.4);

// 7. The critics name it: the bar comes off
scene(21.8,25.42,'paper',(r,s)=>{const d=disc(s,560,1180,430),m=img(r,'blanc.webp','left:90px;top:975px;width:900px;z-index:5;filter:contrast(1.12)'),w=theWord(r,700,INK,INK);
  headline(s,{x:84,y:190,lines:[[104,400,'it@42 was@43 the@44'],[210,750,'critics@45',-8],[96,400,'who@46 made@47'],[96,400,'the@48 word@49 famous@50']]});
  tag(s,84,1500,'Louis Blanc, French socialist,<br>one of the first to use it, 1850',22.6,{w:460});
  return t=>{w.bar(1,io(t,24.2,.42)||.0001);tf(d,0,0,back(t,21.75,.6)+out(t,24.3,.5)*.12);tf(m,(1-out(t,21.75,.8))*500,0,1+(t-21.8)*.012)}});
cut(25.42,'none');

// 8. 1929
scene(25.42,27.2,'black',(r,s)=>{const a=duo(r,'crash.webp','inset:0','width:1400px;left:-160px;top:-40px;filter:contrast(1.35) brightness(1.25)'),y=year(r,330,'19','29','#fff');
  headline(s,{x:84,y:205,color:'#fff',lines:[[130,600,'in@52']]});tag(s,84,1500,'Crowds outside the New York Stock Exchange after the crash',25.6);return t=>{tf(a.im,0,-(t-25.4)*40,1.02);slam(y,[25.78,26.4],t)}});
cut(27.2,'none');
scene(27.2,28.12,'black',(r,s)=>{const a=shot(r,'soup.webp','left:0;top:620px;width:1080px;height:860px','height:900px;left:-20px;top:-10px');
  headline(s,{x:60,y:310,color:'#fff',lines:[[260,750,'crashed@55',-8]]});tag(s,71,1500,'Unemployed men queue for soup, Chicago, 1931',27.25);return t=>{const q=out(t,27.24,.5);tf(a,0,(1-q)*-60,1);tf(a.im,-(t-27.2)*40,0,1.03)}});
cut(28.12,'none');

// 9. It came back: flags over the trading floor
scene(28.12,29.86,'black',(r,s)=>{const a=shot(r,'nyse.webp','left:0;top:1010px;width:1080px;height:910px','height:930px;left:-190px;top:-10px');
  const F='us gb jp de fr it ca au kr nl se ch'.split(' ').map((c,i)=>{const e=el(r,`left:${60+i%4*244}px;top:${590+Math.floor(i/4)*184}px;width:228px;height:171px;overflow:hidden;z-index:6;background:#fff;box-shadow:0 12px 26px rgba(0,0,0,.6)`);img(e,`flag-${c}.svg`,'left:0;top:0;width:228px;height:171px');e.sh=el(e,'inset:0 -100%;background:repeating-linear-gradient(100deg,rgba(0,0,0,.2) 0,rgba(255,255,255,.14) 50px,rgba(0,0,0,.2) 100px)');return e});
  headline(s,{x:84,y:215,color:'#fff',lines:[[104,400,'then@56 it@57'],[210,750,'came@58 back@59',-8]]});tag(s,60,1500,'New York Stock Exchange, 1963, and flags of twelve market economies',28.4,{w:900});
  return t=>{tf(a.im,-(t-28.1)*30,0,1.03);F.forEach((e,i)=>{tf(e,0,Math.sin(t*2.4+i)*4,back(t,28.2+i*.055,.35));e.sh.style.transform=`translateX(${t*70%100-50}px)`})}});
cut(29.86,'fade',.3);

// 10. The case for: extreme poverty, 100 dots as 100 people
scene(29.86,35.98,'black',(r,s)=>{const a=shot(r,'lange.webp','left:0;top:780px;width:1080px;height:1140px','height:1160px;left:-60px;top:-10px','contrast(1.1)');shade(r,'#060606 40%,transparent 47%',1);const x=layer(r,6);
  headline(s,{x:84,y:215,color:'#fff',until:34.25,lines:[[104,400,'since@60 1820@61'],[104,650,'extreme@62 poverty@63'],[104,400,'fell@64 from@65 about@66'],[200,750,'3_in_4@67',-6]]});
  headline(s,{x:84,y:395,color:'#fff',lines:[[104,400,'to@71 about@72'],[250,750,'1_in_10@73',-8]]});
  micro(s,84,1480,'White dots: people in extreme poverty, out of every 100 worldwide.<br>Estimates: 76% in 1820, 10% in 2018 (Moatsos, Our World in Data)',32.4,{color:'#fff',size:25,w:900});
  const cp=tag(s,84,1500,'Oklahoma, 1936. Photo: Dorothea Lange',30);s.anim.push(t=>{cp.style.opacity*=1-p(t,31.8,.3)});
  return t=>{x.clearRect(0,0,W,H);tf(a.im,0,0,1+(t-29.8)*.012);a.im.style.filter=`contrast(1.1) brightness(${1-.7*io(t,31.9,.6)})`;for(let i=0;i<100;i++){const c=i%10,q=(i/10)|0,k=back(t,32.1+(c+q)*.035,.35);if(k<=0)continue;const poor=i<76,off=poor&&i>=10?io(t,34.3+(75-i)*.012,.35):0;x.globalAlpha=1;x.fillStyle=poor?(off>.5?ACCENT:'#fff'):ACCENT;x.beginPath();x.arc(110+c*78,850+q*60,21*k*(1-.35*Math.sin(Math.PI*off)),0,7);x.fill()}}});
cut(35.98,'none');

// 11. The case against: the 1883 cartoon, and a true-to-scale bar
scene(35.98,39.46,'black',(r,s)=>{const a=shot(r,'protect.webp','left:0;top:820px;width:1080px;height:764px','width:1080px;left:0;top:0;transform-origin:22% 25%','none'),b=el(r,'left:84px;top:704px;width:912px;height:74px;background:#333;z-index:5'),g=el(b,`left:0;top:0;height:74px;width:${912*.364}px;background:${ACCENT};transform-origin:0 0`),l=el(b,'left:14px;top:0;line-height:74px;font-size:34px;font-weight:700;color:#fff;white-space:nowrap','36% held by the top 1%');
  headline(s,{x:84,y:230,color:'#fff',lines:[[104,400,'and@76 the@77 richest@78'],[230,750,'1_percent@79',-8]]});headline(s,{x:84,y:566,color:'#fff',lines:[[104,400,'own@81 over@82 a@83 third@84']]});
  tag(s,71,1500,'<i>The Protectors of Our Industries</i>, Puck magazine, 1883.<br>Wealth share: worldwide, 2024 (World Inequality Database)',36.4);
  return t=>{tf(a.im,0,0,1.5-.5*io(t,36.5,2.2));g.style.transform=`scaleX(${out(t,37.7,.8)})`;b.style.opacity=p(t,37.3,.3);l.style.opacity=p(t,38.2,.3)}});
cut(39.46,'up',.42);

// 12. Smith and Marx either side of the blacked-out word. Last line runs into the first.
scene(39.46,99,ACCENT,(r,s)=>{r.className='';r.style.background=ACCENT;const a=img(r,'smith.webp','left:-330px;top:1060px;width:1000px;z-index:5;filter:contrast(1.18) brightness(1.18)'),m=img(r,'marx.webp','left:480px;top:1040px;width:860px;z-index:4;filter:contrast(1.1)');
  const w=theWord(r,800,INK,INK);headline(s,{x:84,y:190,color:'#fff',lines:[[104,400,'two@88 centuries@89 later@90'],[104,400,"we're@91 still@92"],[230,750,'fighting@93',-8]]});headline(s,{x:84,y:648,color:'#fff',lines:[[104,400,'over@94 a@95 word@96']]});
  return t=>{w.bar(io(t,41.95,.4));tf(a,(1-out(t,39.3,.8))*-700,0,1+(t-39.4)*.01);tf(m,(1-out(t,39.3,.8))*800,0,1+(t-39.4)*.01)}});
ready();
