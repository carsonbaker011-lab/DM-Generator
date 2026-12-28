// The simulation. Everything that lasts lives in S (plain data), so it can be saved.
const W=176,H=112,N=W*H,YT=100,SEA=.42,CAP=950;
const rnd=Math.random,ri=n=>Math.floor(rnd()*n),pick=a=>a[ri(a.length)],clamp=(v,a,b)=>v<a?a:v>b?b:v;
const at=(x,y)=>(clamp(y|0,0,H-1))*W+clamp(x|0,0,W-1),d2=(a,b,c,d)=>Math.hypot(a-c,b-d);
const KEYS=['E','M','F','O','WR','SC','G'];// elevation, moisture, forest, occupied, road wear, scorch, blessing
let S=null,E,M,F,O,WR,SC,G,OW=new Int16Array(N),paths={},astarLeft=0,anyDead=false;
const T={},V={fx(){},paint(){},sound(){},shake(){},logged(){},pulse(){}};// V: hooks the view fills in
const COLORS=['#e2394b','#f2a51f','#3d7be0','#9b48c9','#f06fa8','#17a58c','#f7e04b','#8c5a3b','#f4f0ff','#4a4f63','#c2185b','#ff7b3d'];
const TIERS=['stone tools','bronze','writing','iron','the compass','printing','steam','electric light'];
const NEED=[0,22,60,125,220,350,520,740];
const TRAITS=['warlike','pious','cruel','wise','restless','vain'];
const EPI={warlike:['the Spear','the Unresting','Wolf-Hearted'],pious:['the Kneeling','the Devout','the Lamp'],cruel:['the Cruel','the Flayer','Iron-Handed'],wise:['the Wise','the Patient','the Even'],restless:['the Wanderer','the Far-Sighted','Salt-Foot'],vain:['the Magnificent','the Gilded','the Tall']};
const GODS={
meteor:[['the Stone Thrower','Old Cinder','the One Who Drops Stars'],'The sky is a hand, and it is open.'],
bolt:[['the White Finger','the Pointing Light','Old Crack'],'Do not stand where you have been pointed at.'],
volcano:[['the Mountain Mouth','Grandmother Ember','the Red Baker'],'The ground is a lid.'],
plague:[['the Quiet Guest','the Grey Midwife','the Counter of Breaths'],'Every door is open to the Guest.'],
rain:[['the Rain-Giver','the Soft Hand','the Green Mother'],'What falls on you is meant for you.'],
flood:[['the Returning Sea','the Long Wave','the Salt King'],'The sea only lends the land.'],
land:[['the Thumb','the Potter of Islands','the Slow Hand'],'Nothing under your feet is finished.'],
words:[['the Voice','the One Who Spoke','the Mouth Above'],''],
none:[['the Old Heron','the Nine Winds','the Sleeping Ox','the Lamp Below','the Weaver of Reeds','the Hollow Moon'],'']};
const OLDWORDS=['Leave the last fish.','Bury your dead facing the water.','Count to nine before anger.','No fire after the heron calls.','Every wall must have a door.','Feed the stranger first, then ask.'];
const PHON=[['ka','ro','ven','tal','dur','mek','osh','ari','bel','un'],['li','sae','mi','ona','thel','era','wyn','ile','nua','fa'],['gor','ruk','ba','zad','hum','ogg','tar','ush','dre','vok'],['chi','tao','ren','xu','lan','ping','shi','yo','mei','zu'],['pel','isk','jor','sten','ulf','hal','vik','ing','bra','ode'],['azu','qa','sim','ibn','har','dal','nef','et','omar','zi']];
const cap=s=>s[0].toUpperCase()+s.slice(1);
const word=(c,n)=>{let s='';for(let i=0;i<n;i++)s+=pick(PHON[c]);return cap(s.replace(/(.)\1\1+/g,'$1$1'))};
const pname=c=>word(c,rnd()<.4?1:2),plural=(n,a,b)=>n+' '+(n===1?a:b||a+'s');
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const year=()=>Math.floor(S.tick/YT)+1;
const town=i=>S.towns[i],realm=i=>S.realms[i],faith=i=>S.faiths[i];
const towns=()=>Object.values(S.towns),realms=()=>Object.values(S.realms),faiths=()=>Object.values(S.faiths);
const age=p=>(S.tick-p.b)/YT;
const land=i=>E[i]>=SEA;
const rulerName=r=>{const p=S.people.find(q=>q.i===r.ru);return p?titled(r,p):'an empty chair'};
const titled=(r,p)=>(r.tier<2?'Chief ':p.s?'Queen ':'King ')+p.n+(r.epi?' '+r.epi:'');
const deity=t=>t&&t.f&&faith(t.f)?faith(t.f).god:null;

const died=w=>/^(of|under|when|in|far) /.test(w)?'died '+w:'was '+w;
function log(text,w,k,x,y,ageName){const e={y:year(),s:text,w,k:k||'',x,y2:y,a:ageName||''};S.log.push(e);
  if(S.log.length>600){const i=S.log.findIndex(q=>q.w<2);S.log.splice(i<0||i>450?0:i,1)}V.logged(e)}

// ---------- the land
function noise(){const g=new Float32Array(65*65).map(rnd),s=t=>t*t*(3-2*t);
  return(x,y)=>{x=((x%64)+64)%64;y=((y%64)+64)%64;const a=x|0,b=y|0,u=s(x-a),v=s(y-b),q=(i,j)=>g[(j%64)*65+(i%64)];
    return(q(a,b)*(1-u)+q(a+1,b)*u)*(1-v)+(q(a,b+1)*(1-u)+q(a+1,b+1)*u)*v}}
function makeLand(){
  E=new Float32Array(N);M=new Float32Array(N);F=new Uint8Array(N);O=new Uint8Array(N);WR=new Float32Array(N);SC=new Float32Array(N);G=new Float32Array(N);
  const n=noise(),m=noise(),wob=noise(),fb=(f,x,y,s)=>f(x*s,y*s)*.5+f(x*s*2+9,y*s*2+3)*.26+f(x*s*4+5,y*s*4+7)*.15+f(x*s*8,y*s*8)*.09;
  const blobs=[];for(let i=0;i<9;i++)blobs.push([18+rnd()*(W-36),16+rnd()*(H-32),16+rnd()*22]);
  const val=new Float32Array(N);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,ax=x+(wob(x*.09,y*.09)-.5)*22,ay=y+(wob(x*.09+30,y*.09)-.5)*22;
    let b=0;for(const q of blobs)b=Math.max(b,1-d2(ax,ay,q[0],q[1])/q[2]);
    const edge=Math.min(x,W-1-x,y,H-1-y)/12;
    val[i]=fb(n,x,y,.055)*.75+clamp(b,0,1)*.42-(edge<1?(1-edge)*.5:0);M[i]=clamp(fb(m,x,y,.045)*1.7-.35,0,1)}
  const so=Float32Array.from(val).sort(),cut=so[Math.floor(N*.6)],top=so[N-40];
  for(let i=0;i<N;i++){const v=val[i];E[i]=v<cut?clamp(SEA-(cut-v)*1.1,.02,SEA-.003):SEA+Math.pow((v-cut)/(top-cut),1.35)*.5;
    F[i]=E[i]>SEA+.025&&E[i]<.76&&M[i]>.42&&rnd()<(M[i]-.3)*1.7?1+ri(3):0}}
function fert(i){const e=E[i];if(e<SEA)return e>SEA-.05?.35:.08;if(e>.74)return .02;let v=e>.62?.35:M[i]<.26?.3:.95;if(F[i])v*=.8;return v*(1-SC[i]*.8)+G[i]*.7}
function stepCost(a,b){const e=E[b];if(S.lava[b])return 90;if(e<SEA)return(E[a]>=SEA?7:0)+(e<SEA-.08?2.6:2);if(WR[b]>10)return .6;return(e>.74?7:e>.62?2.3:1)+(F[b]?.5:0)}
const gS=new Float32Array(N),from=new Int32Array(N),seen=new Uint32Array(N),shut=new Uint32Array(N);let gen=0,hp=new Int32Array(N*6),hv=new Float32Array(N*6),hn=0;
function push(i,v){let c=hn++;while(c){const p=(c-1)>>1;if(hv[p]<=v)break;hv[c]=hv[p];hp[c]=hp[p];c=p}hv[c]=v;hp[c]=i}
function pop(){const r=hp[0],v=hv[--hn],i=hp[hn];let c=0;for(;;){let k=c*2+1;if(k>=hn)break;if(k+1<hn&&hv[k+1]<hv[k])k++;if(hv[k]>=v)break;hv[c]=hv[k];hp[c]=hp[k];c=k}hv[c]=v;hp[c]=i;return r}
function route(a,b){const key=a+'_'+b;if(paths[key])return paths[key];if(paths[b+'_'+a])return paths[key]=paths[b+'_'+a].slice().reverse();
  gen++;hn=0;const bx=b%W,by=b/W|0;gS[a]=0;seen[a]=gen;from[a]=-1;push(a,0);let ok=false;
  while(hn&&hn<N*6-9){const c=pop();if(c===b){ok=true;break}if(shut[c]===gen)continue;shut[c]=gen;const x=c%W,y=c/W|0;
    for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++){if(!dx&&!dy)continue;const X=x+dx,Y=y+dy;if(X<1||Y<1||X>=W-1||Y>=H-1)continue;const j=Y*W+X;if(shut[j]===gen)continue;
      const g=gS[c]+stepCost(c,j)*(dx&&dy?1.41:1);if(seen[j]!==gen||g<gS[j]){seen[j]=gen;gS[j]=g;from[j]=c;push(j,g+Math.hypot(X-bx,Y-by)*.6)}}}
  if(!ok)return null;const r=[];for(let c=b;c>=0;c=from[c])r.push(c);r.reverse();if(Object.keys(paths).length>500)paths={};return paths[key]=r}

// ---------- people and towns
function person(t,x,y,b,f,par){const p={i:S.id++,n:pname(t?t.c:0),x,y,t:t?t.i:0,r:0,b,f:f||0,s:ri(2),tx:x,ty:y,w:ri(60),j:rnd()-.5,k:rnd()-.5,par:par||''};S.people.push(p);return p}
function newRealm(c,t){const used=realms().map(r=>r.col),free=COLORS.filter(q=>!used.includes(q));
  const r={i:S.id++,c,col:pick(free.length?free:COLORS),name:word(c,2),tier:0,xp:0,cap:t?t.i:0,ru:0,trait:'wise',epi:'',born:year()};S.realms[r.i]=r;return r}
function newTown(r,x,y,c){let n;do n=word(c,2);while(towns().some(t=>t.n===n));
  const t={i:S.id++,n,x:Math.floor(x)+.5,y:Math.floor(y)+.5,r:r.i,c,f:0,b:[],pop:0,cap:30,un:0,born:year(),peak:0,fam:0,hold:0};S.towns[t.i]=t;if(!r.cap)r.cap=t.i;S.terr=1;return t}
function crown(r,quiet){const c=S.people.filter(p=>p.t===r.cap&&!p.dead&&age(p)>16&&age(p)<44&&p.r!==5&&!p.pa),p=c.length?pick(c):S.people.filter(q=>age(q)<60).concat(S.people).find(q=>!q.dead&&town(q.t)&&town(q.t).r===r.i&&age(q)>10);
  if(!p){r.ru=0;return}p.r=0;p.pa=null;r.ru=p.i;r.trait=pick(TRAITS);r.epi='';const t=town(p.t);
  if(!quiet&&(r.pop>45||rnd()<.2))log(pick([`${titled(r,p)} took the seat of ${r.name}, and was thought ${r.trait}.`,`${r.name} chose ${titled(r,p)}. Those who knew ${p.n} called it a ${pick(['relief','mistake','surprise','joke that went too far'])}.`,`${titled(r,p)} now rules ${r.name}, at the age of ${Math.floor(age(p))}.`]),1,'',t&&t.x,t&&t.y);
  if(rnd()<.6)r.epi=pick(EPI[r.trait])}
function settle(x,y,by){const c=ri(PHON.length),r=newRealm(c),t=newTown(r,x,y,c);for(let i=0;i<14;i++)person(t,t.x+rnd()*2-1,t.y+rnd()*2-1,S.tick-(4+rnd()*28)*YT);
  crown(r,true);count();for(let i=0;i<3;i++)build(t);const p=S.people.find(q=>q.i===r.ru);
  log(by?`A people nobody had met before stepped out of the ${pick(['mist','reeds','morning'])}. They called themselves the ${r.name} and their first village ${t.n}.`:`${titled(r,p)} led fourteen people ashore and called the place ${t.n}.`,by?3:2,by?'you':'',t.x,t.y,'the Strangers');return t}
function count(){for(const t of towns()){t.pop=0;t.mem=[];t.fc={}}
  for(const p of S.people){if(p.dead)continue;const t=town(p.t);if(t){t.pop++;t.mem.push(p);if(p.f)t.fc[p.f]=(t.fc[p.f]||0)+1}}
  for(const r of realms())r.pop=0;for(const f of faiths())f.pop=0;
  for(const p of S.people)if(p.f&&faith(p.f))faith(p.f).pop++;
  for(const t of towns()){const r=realm(t.r);if(r)r.pop+=t.pop;let b=0,n=t.pop*.3;for(const k in t.fc)if(t.fc[k]>n&&faith(k)){n=t.fc[k];b=+k}t.f=b;t.peak=Math.max(t.peak,t.pop)}}
function free(t,rad,test){for(let k=0;k<26;k++){const a=rnd()*6.283,d=Math.pow(rnd(),.6)*rad+.8,x=t.x+Math.cos(a)*d,y=t.y+Math.sin(a)*d*.85,i=at(x,y);if(!O[i]&&land(i)&&E[i]<.74&&!S.lava[i]&&(!test||test(i)))return i}return -1}
function build(t,k=0,name){const i=free(t,k?2.4:1.2+Math.sqrt(t.b.length)*.95);if(i<0)return null;O[i]=1;F[i]=0;const b={x:i%W,y:i/W|0,k,v:ri(3),l:realm(t.r)?realm(t.r).tier:0,g:S.tick,n:name||''};t.b.push(b);V.paint(b.x,b.y,1);return b}
function raze(t,b,fire){t.b.splice(t.b.indexOf(b),1);const i=b.y*W+b.x;O[i]=0;SC[i]=Math.max(SC[i],fire?.8:.3);V.paint(b.x,b.y,1);if(b.k===4)log(`${b.n}, the pride of ${t.n}, came down. ${pick(['Children still draw it from memory.','They sold the stones.','Nobody has agreed whose fault it was.'])}`,3,'',t.x,t.y,'the Broken Wonder')}
function kill(p,why){if(p.dead)return;p.dead=1;anyDead=true;S.dead++;V.fx('soul',p.x,p.y);
  if(p.r===5)log(`The prophet ${p.n} ${why?died(why):'died of plain old age'}. ${pick(['Three towns claim the grave.','The last words were about soup.','The followers wrote everything down, differently.','Nobody has moved the chair.','It snowed in summer, or so they say.','A cat attended the funeral.'])}`,2,'',p.x,p.y);
  for(const r of realms())if(r.ru===p.i){const t=town(p.t);if(why)log(`${titled(r,p)} of ${r.name} ${died(why)}.`,2,'',p.x,p.y);r.ru=0}}
function strike(x,y,rad,pr,why){let n=0;for(const p of S.people)if(!p.dead&&d2(p.x,p.y,x,y)<rad&&rnd()<pr){kill(p,why);n++}return n}
function near(x,y,rad=1e9,ok){let b=null,bd=rad;for(const t of towns()){const d=d2(t.x,t.y,x,y);if(d<bd&&(!ok||ok(t))){bd=d;b=t}}return b}

// ---------- faith
function newFaith(cause,p,words,from){const g=GODS[cause]||GODS.none;let god,k=0;do god=pick(k++<9?g[0]:GODS.none[0]);while(k<14&&faiths().some(f=>f.god===god));
  if(from)god=faith(from).god;let nm;k=0;do nm=pick([`the Way of ${p.n}`,`the ${pick(['Open','Quiet','Barefoot','Burning','Ninth','Patient','Salt','Upright'])} Rite`,`the House of ${p.n}`]);while(k++<20&&faiths().some(f=>f.name===nm));
  const f={i:S.id++,god,name:nm,words:words||g[1]||pick(OLDWORDS),by:p.n,born:year(),from:from||0,cause,col:`hsl(${ri(360)} 85% 72%)`,pop:0,peak:0,war:0};
  const w=f.words.toLowerCase();if(/\b(war|fight|kill|burn|conquer|destroy|smite|attack|crush)/.test(w))f.war=1;if(/\b(peace|love|kind|share|gentle|forgive|hug)/.test(w))f.war=-1;
  if(/\b(not|never|don't|no)\b/.test(w))f.war=-f.war;S.faiths[f.i]=f;p.f=f.i;return f}
function twist(w){const s=w.replace(/[.!]+$/,'');
  if(/^(never|do not|don't) /i.test(s))return cap(s.replace(/^(never|do not|don't) /i,pick(['','Always '])))+'.';
  if(/ not /.test(s))return s.replace(' not ',' ')+'.';
  if(/^(be|always|give|leave|bury|feed|love|eat|build|trust|kill|count|make|worship|share|fight|dance|sing|go|stop|pray|protect|respect)\b/i.test(s))return rnd()<.5?'Do not '+s[0].toLowerCase()+s.slice(1).replace(/^lways /,'')+'.':s+', but only '+pick(['on feast days','in secret','if asked twice','with the left hand'])+'.';
  return s+', except '+pick(['in winter','for the king','near geese','on boats','when nobody is looking'])+'.'}
function ascend(t,cause,words){const c=t.mem.filter(p=>!p.dead&&age(p)>15&&!p.pa&&p.i!==realm(t.r).ru);if(!c.length)return null;const p=pick(c);p.r=5;p.b=Math.max(p.b,S.tick-35*YT);p.pa=null;p.since=S.tick;
  const f=newFaith(cause,p,words);
  let n=0;for(const q of t.mem)if(q!==p&&rnd()<.35){q.f=f.i;n++}
  const why={meteor:'after the star fell',bolt:'after the lightning',volcano:'after the mountain opened',plague:'after the sickness',rain:'after the good rain',flood:'after the water',land:'after the ground moved',words:'after hearing a voice'}[cause]||pick(['after nine days alone on the shore','after a fever','after a dream about a heron']);
  log(`In ${t.n}, ${p.n} stood up ${why} and spoke of ${f.god}. ${n>5?'Many':n?'A few':'Nobody'} listened. They keep one law: “${f.words}”`,3,'faith',t.x,t.y,f.god);return p}
function recentCause(x,y){let b=null;for(const a of S.acts)if(S.tick-a.t<14*YT&&d2(a.x,a.y,x,y)<26)b=a.k;return b||'none'}

// ---------- realms and war
const rk=(a,b)=>a<b?a+'|'+b:b+'|'+a,rel=(a,b)=>S.rel[rk(a,b)]||0,setRel=(a,b,v)=>S.rel[rk(a,b)]=clamp(v,-100,100);
const war=(a,b)=>S.wars.find(w=>(w.a===a&&w.b===b)||(w.a===b&&w.b===a));
function warName(A){for(let k=0;k<30;k++){const n='the '+pick([`War of the ${pick(['Broken','Drowned','Stolen','Third','Salted','Painted','Missing','Crooked','Borrowed'])} ${pick(['Bell','Goat','Ladder','Crown','Spoon','Well','Oath','Boat','Hat','Bridge'])}`,`${pick(['Long','Muddy','Red','Idiot’s','Winter','Barley','Nine-Day','Silent'])} War`,`${A.name} War`]);if(!S.used.includes(n)||k>28){S.used.push(n);return n}}}
function declare(a,b,why,you){if(a===b||war(a,b))return;const A=realm(a),B=realm(b);if(!A||!B)return;
  const name=warName(A);
  S.wars.push({a,b,y:year(),name,dead:0,next:0});setRel(a,b,-90);const t=town(A.cap);
  log(`${A.name} went to war with ${B.name} ${why}. It would be called ${name}.`,3,you?'you':'war',t&&t.x,t&&t.y,name);V.sound('horn')}
function peace(w,txt){S.wars.splice(S.wars.indexOf(w),1);if(realm(w.a)&&realm(w.b)){setRel(w.a,w.b,15);const t=town(realm(w.a).cap);log(txt||`${cap(w.name)} ended after ${plural(Math.max(1,year()-w.y),'year')} ${w.dead?`and ${w.dead} dead`:'without one proper battle'}. ${pick(['Both sides held a parade.','The border moved by one field.','Nobody could remember the first insult.','They signed it on a barrel.'])}`,2,'',t&&t.x,t&&t.y)}}
function march(w,a,b){const from=towns().filter(t=>t.r===a&&t.mem&&t.pop>9).sort((p,q)=>q.pop-p.pop)[0];if(!from)return;const to=near(from.x,from.y,1e9,t=>t.r===b);if(!to)return;
  const pa=route(at(from.x,from.y),at(to.x,to.y));if(!pa)return;let n=0,max=Math.min(30,Math.floor(from.pop*.45));
  for(const t of towns().filter(t=>t.r===a&&d2(t.x,t.y,from.x,from.y)<14))for(const p of t.mem){if(n>=max)break;const g=age(p);if(!p.dead&&p.r===0&&!p.pa&&g>15&&g<55&&p.i!==realm(a).ru&&p.t===from.i){p.r=1;p.pa=pa;p.pi=0;p.pd=1;p.q=to.i;n++}}
  if(n)log(`${plural(n,'soldier')} left ${from.n} for ${to.n}.`,1,'war',from.x,from.y)}
function goHome(p){p.q=0;p.r=p.r===5?5:0;const t=town(p.t);if(!t){const n=near(p.x,p.y);if(!n)return;p.t=n.i}const h=town(p.t);if(d2(p.x,p.y,h.x,h.y)<8){p.pa=null;return}
  if(astarLeft<=0){p.w=20;return}astarLeft--;const pa=route(at(p.x,p.y),at(h.x,h.y));if(pa){p.pa=pa;p.pi=0;p.pd=1}else kill(p,'far from home')}
function fight(){const so=S.people.filter(p=>p.r===1&&!p.dead);if(!so.length)return;
  const siege={};
  for(const p of so){const tq=p.q&&town(p.q),me=town(p.t);if(!me){goHome(p);continue}
    if(p.q&&!p.pa){if(!tq||tq.r===me.r||!war(tq.r,me.r)){goHome(p);continue}(siege[p.q]=siege[p.q]||[]).push(p)}
    let best=null,bd=6;for(const e of so){if(e.dead||e===p)continue;const et=town(e.t);if(!et||et.r===me.r)continue;const d=d2(p.x,p.y,e.x,e.y);if(d<bd&&war(et.r,me.r)){bd=d;best=e}}
    if(!best&&tq&&!p.pa&&rnd()<.3)for(const e of tq.mem||[]){if(e.dead)continue;const d=d2(p.x,p.y,e.x,e.y);if(d<2.2&&d<bd&&rnd()<.3){bd=d;best=e}}
    if(best){if(bd>.8){if(!p.pa||bd<2.5){p.tx=best.x;p.ty=best.y;p.w=0}}else{V.fx('hit',(p.x+best.x)/2,(p.y+best.y)/2);const a=realm(me.r),b=realm(town(best.t).r),w=war(me.r,town(best.t).r);
      if(rnd()<.09*(1+clamp((a.tier-b.tier)*.25,-.6,1.5))*(best.r===1?1:.7)){kill(best,'cut down in '+(w?w.name:'a fight'));if(w)w.dead++}}}
    else if(!p.q&&!p.pa&&rnd()<.012)p.r=0}
  for(const k in siege){const t=town(k),a=siege[k];if(!t||!a.length)continue;const A=town(a[0].t);if(!A)continue;
    if(!t.mil||S.tick-t.mil>5*YT){t.mil=S.tick;let n=0;for(const p of t.mem||[])if(!p.dead&&p.r===0&&!p.pa&&age(p)>14&&p.i!==realm(t.r).ru&&rnd()<.5){p.r=1;p.q=0;n++}}
    const def=so.filter(p=>!p.dead&&town(p.t)&&town(p.t).r===t.r&&d2(p.x,p.y,t.x,t.y)<8).length;
    if(!def){t.hold++;if(rnd()<.25&&t.b.length){const b=pick(t.b);V.fx('fire',b.x+.5,b.y+.3)}if(t.hold>14)fall(t,A,a)}else t.hold=0}}
function fall(t,A,a){t.hold=0;const r=realm(A.r),old=realm(t.r),was=t.r;if(!r||!old)return;
  if((r.trait==='cruel'&&rnd()<.6)||rnd()<.12){let n=0;for(const p of t.mem)if(!p.dead&&rnd()<.55){kill(p,'when '+t.n+' burned');n++}for(const b of t.b.slice())if(rnd()<.75)raze(t,b,true);
    log(`${r.name} burned ${t.n} and killed ${n}. ${rulerName(r)} is said to have ${pick(['slept well','asked for a second helping','wept, though only one witness says so'])}.`,3,'war',t.x,t.y,'the Burning of '+t.n)}
  else log(pick([`${t.n} opened its gates to ${r.name}. The bakers were made to work through the night.`,`${t.n} fell. The flag of ${r.name} went up crooked and was left that way.`,`After the last defender ran, ${t.n} belonged to ${r.name}.`]),2,'war',t.x,t.y,'the Fall of '+t.n);
  t.r=r.i;t.un=45;S.terr=1;for(const p of a){if(p.dead)continue;if(rnd()<.35){p.t=t.i;p.r=0;p.q=0}else goHome(p)}for(const p of t.mem)if(p.r===1&&p.t===t.i)p.r=0;
  if(old.cap===t.i){const o=towns().filter(q=>q.r===was).sort((x,y)=>y.pop-x.pop)[0];old.cap=o?o.i:0;if(o)log(`The court of ${old.name} fled to ${o.n} with one cart and too many hats.`,1,'',o.x,o.y)}
  count();endRealms()}
function endRealms(){for(const r of realms())if(!towns().some(t=>t.r===r.i)){log(`That was the end of ${r.name}, after ${plural(Math.max(1,year()-r.born),'year')}. ${pick(['Its songs are still sung, mostly wrong.','A single boot is kept in a box.','Its name survives as a word for rain.'])}`,3,'',null,null,'the End of '+r.name);for(const w of S.wars.filter(w=>w.a===r.i||w.b===r.i))S.wars.splice(S.wars.indexOf(w),1);delete S.realms[r.i]}
  for(const r of realms())if(!town(r.cap)||town(r.cap).r!==r.i)r.cap=towns().filter(t=>t.r===r.i).sort((a,b)=>b.pop-a.pop)[0].i}
function rebel(t,why,you){const old=realm(t.r),r=newRealm(t.c,t);r.tier=old.tier;r.xp=old.xp;t.r=r.i;t.un=0;r.cap=t.i;if(old.cap===t.i)old.cap=0;crown(r,true);count();endRealms();S.terr=1;
  log(`${t.n} threw out the tax collectors of ${old.name} ${why} and declared itself free. It calls itself ${r.name} now, under ${rulerName(r)}.`,3,you?'you':'',t.x,t.y,'the '+t.n+' Rising');if(realm(old.i))setRel(r.i,old.i,-55);return r}

// ---------- each year
function territory(){OW.fill(0);const D=new Float32Array(N).fill(99);for(const t of towns()){const R=Math.min(10,4+Math.sqrt(t.pop)*.62);for(let y=Math.max(0,t.y-R|0);y<Math.min(H,t.y+R+1);y++)for(let x=Math.max(0,t.x-R|0);x<Math.min(W,t.x+R+1);x++){const d=d2(x+.5,y+.5,t.x,t.y),i=y*W+x;if(d<R&&d<D[i]&&(land(i)||d<R-2)){D[i]=d;OW[i]=t.i}}}S.terr=2}
function yearly(){count();const y=year(),pop=S.people.length;
  if(y%2===0||S.terr===1)territory();const cap1={};for(let i=0;i<N;i++){if(OW[i])cap1[OW[i]]=(cap1[OW[i]]||0)+fert(i);if(G[i]>0)G[i]=Math.max(0,G[i]-.04);if(SC[i]>0){const o=SC[i];SC[i]=Math.max(0,o-.012);if((o*6|0)!==(SC[i]*6|0)&&rnd()<.5)V.paint(i%W,i/W|0,0)}if(WR[i]>0)WR[i]*=.985}
  for(let k=0;k<70;k++){const i=W+ri(N-2*W);if(land(i)&&!O[i]&&!F[i]&&WR[i]<6&&E[i]<.74&&M[i]>.35&&SC[i]<.4&&(F[i-1]||F[i+1]||F[i+W]||rnd()<.05)){F[i]=1+ri(3);V.paint(i%W,i/W|0,0)}}
  for(const t of towns()){const r=realm(t.r);t.cap=(cap1[t.i]||8)*.31*(1+r.tier*.13);
    if(!t.pop){for(const b of t.b.slice())raze(t,b);for(let i=0;i<N;i++)if(O[i]===2&&OW[i]===t.i){O[i]=0}delete S.towns[t.i];S.terr=1;log(`${t.n} stands empty. ${pick(['The doors bang when it is windy.','Goats live in the temple.','Travellers walk around it.'])}`,2,'',t.x,t.y,'Empty '+t.n);endRealms();continue}
    let ad=0;for(const p of t.mem){if(p.dead)continue;const g=age(p);if(g>16&&g<46)ad++;if(g>48&&rnd()<(g-48)*.0045)kill(p,'')}
    const e=ad*.13*clamp(1.12-t.pop/t.cap,0,1)*clamp(1.15-pop/CAP,0,1);let n=Math.floor(e)+(rnd()<e%1?1:0);
    while(n-->0){const m=pick(t.mem),b=person(t,t.x+rnd()-.5,t.y+rnd()-.5,S.tick,rnd()<.8?m.f:t.f,m.n);V.fx('heart',b.x,b.y)}
    if(t.pop>t.cap*1.25&&t.pop>8){if(!t.fam){t.fam=1;log(`The harvest failed at ${t.n}. ${pick(['People ate the seed grain.','Belts were boiled.','The rich discovered turnips.'])}`,1,'',t.x,t.y,'Hunger')}t.un+=9;for(const p of t.mem)if(rnd()<.07)kill(p,'of hunger')}else t.fam=0;
    const want=Math.ceil(t.pop/2.9),hs=t.b.filter(b=>!b.k).length;if(hs<want)for(let k=0;k<Math.min(3,want-hs);k++)build(t);else if(hs>want+4){const b=t.b.find(b=>!b.k);if(b)raze(t,b)}
    for(let k=0;k<2;k++){const b=t.b.length&&pick(t.b);if(b&&b.l<r.tier){b.l=r.tier;b.g=S.tick}}
    if(t.pop>12&&rnd()<.7){let fc=0;for(let q=0;q<30;q++)if(O[at(t.x+ri(13)-6,t.y+ri(13)-6)]===2)fc++;if(fc<11){const i=free(t,3+Math.sqrt(t.pop)*.75,i=>E[i]<.62&&M[i]>.2);if(i>=0){O[i]=2;F[i]=0;V.paint(i%W,i/W|0,1)}}}
    if(t.f&&t.pop>16&&!t.b.some(b=>b.k===1)&&rnd()<.25&&build(t,1))log(`${t.n} raised a temple to ${deity(t)}.`,1,'faith',t.x,t.y);
    if(r.cap===t.i&&t.pop>22&&!t.b.some(b=>b.k===2)&&rnd()<.2)build(t,2);
    if(r.tier>=2&&t.pop>34&&!t.b.some(b=>b.k===4)&&rnd()<(r.trait==='vain'?.09:.015)){const nm='the '+pick(['Great','Leaning','Impossible','Singing','Blue','Endless'])+' '+pick(['Stair','Lighthouse','Gate','Tower','Bell','Library'])+' of '+t.n;if(build(t,4,cap(nm)))log(`${rulerName(r)} finished ${nm}. ${pick(['It has no known purpose.','It can be seen from three towns away.','Eleven masons never came down.','It was over budget.'])}`,3,'',t.x,t.y,nm)}
    // unrest
    const cf=town(r.cap);t.un=Math.max(0,t.un-5+(t.f&&cf&&cf.f&&cf.f!==t.f?6:0)+(t.c!==r.c?4:0)+(r.trait==='cruel'?3:0));
    if(t.un>42&&r.cap!==t.i&&t.pop>12&&rnd()<.09)rebel(t,pick(['over bread','over a tax on windows','after a bad joke at court','in the name of '+(deity(t)||'their grandmothers')]));
    // journeys
    const idle=t.mem.filter(p=>!p.dead&&p.r===0&&!p.pa&&age(p)>15&&age(p)<50&&p.i!==r.ru);
    if(t.pop>22&&t.pop>t.cap*.5&&towns().length<36&&idle.length>10&&rnd()<(r.trait==='restless'?.3:.14))colonise(t,idle);
    else if(t.pop>10&&idle.length>3&&rnd()<.6){const o=pick(towns().filter(o=>o!==t&&d2(o.x,o.y,t.x,t.y)<48&&!war(o.r,t.r)).concat([null]));if(o){const pa=route(at(t.x,t.y),at(o.x,o.y));if(pa){const p=pick(idle);p.r=2;p.pa=pa;p.pi=0;p.pd=1;p.q=o.i}}}
    if(t.f&&t.b.some(b=>b.k===1)&&idle.length>4&&rnd()<(r.trait==='pious'?.4:.13)){const o=pick(towns().filter(o=>o.f!==t.f&&d2(o.x,o.y,t.x,t.y)<60));if(o){const pa=route(at(t.x,t.y),at(o.x,o.y));if(pa){const p=pick(idle);if(!p.pa){p.f=t.f;p.r=3;p.pa=pa;p.pi=0;p.pd=1;p.q=o.i}}}}
    if(!t.f&&t.pop>18&&rnd()<.012)ascend(t,recentCause(t.x,t.y));}
  // prophets
  for(const p of S.people)if(p.r===5&&!p.dead&&!p.pa){const t=town(p.t);if(!t){goHome(p);continue}let n=0;for(const q of t.mem)if(q.f!==p.f&&rnd()<.2){q.f=p.f;n++}
    if(S.tick-p.since>4*YT){if(rnd()<.05&&t.fc[p.f]<t.pop*.4){log(`The people of ${t.n} grew tired of ${p.n} and threw stones. By the next spring they were sorry.`,2,'faith',t.x,t.y,'the Stoning');for(const q of S.people)if(q.f===p.f)q.z=1;p.r=0;kill(p,'');continue}
      const o=pick(towns().filter(o=>o!==t&&o.f!==p.f&&d2(o.x,o.y,t.x,t.y)<60));if(o&&rnd()<.6){const pa=route(at(t.x,t.y),at(o.x,o.y));if(pa){p.pa=pa;p.pi=0;p.pd=1;p.q=o.i;p.since=S.tick}}}}
  for(const f of faiths()){f.pop=S.people.filter(p=>p.f===f.i&&!p.dead).length;f.peak=Math.max(f.peak,f.pop);if(!f.pop){log(`The last believer in ${f.name} died. ${cap(f.god)} is not prayed to there any more.`,2,'faith');delete S.faiths[f.i];continue}
    if(f.pop>90&&rnd()<(f.pop>pop*.45?.07:.015)&&faiths().length<12){const ts=towns().filter(t=>t.f===f.i&&t.pop>14);if(ts.length>2){const t=pick(ts),p=pick(t.mem.filter(p=>!p.dead&&p.r===0&&!p.pa)||[]);if(p){const g=newFaith(f.cause,p,twist(f.words),f.i);for(const o of ts)if(o===t||d2(o.x,o.y,t.x,t.y)<28)for(const q of o.mem)if(q.f===f.i&&rnd()<.85)q.f=g.i;t.un+=30;
      log(`A quarrel over scripture split ${f.name}. ${p.n} of ${t.n} swears the law was always “${g.words}” The new sect is ${g.name}.`,3,'faith',t.x,t.y,'the Great Quarrel')}}}}
  // realms
  const rs=realms();for(const r of rs){if(!realm(r.i))continue;if(!r.ru||!S.people.some(p=>p.i===r.ru&&!p.dead))crown(r);r.xp+=Math.sqrt(r.pop)*.055*(r.trait==='wise'?1.5:1);
    if(r.tier<7&&r.xp>NEED[r.tier+1]){r.tier++;const t=town(r.cap),first=S.tier<r.tier;if(first)S.tier=r.tier;const L=['',`learned to melt bronze`,`began to write things down. Everything before this was told by grandmothers`,`learned to work iron`,`followed a needle out to sea and came back`,`printed its first book. It was about geese`,`taught boiling water to pull a cart`,`lit a street without fire. People stood under it all night`][r.tier];
      if(first)log(`For the first time anywhere, ${r.name} ${L}.`,3,'',t.x,t.y,['','Bronze','the First Page','Iron','the Compass','the Printed Goose','Steam','the Lit Street'][r.tier])}
    for(const o of rs){if(o.i<=r.i||!realm(o.i)||!realm(r.i))continue;const a=town(r.cap),b=town(o.cap);if(!a||!b)continue;let dmin=99;for(const p of towns())if(p.r===r.i)for(const q of towns())if(q.r===o.i)dmin=Math.min(dmin,d2(p.x,p.y,q.x,q.y));
      const fa=faith(a.f),fb=faith(b.f);let v=rel(r.i,o.i);v+=dmin<20?-3:dmin<34?-1.4:.6;v+=a.f&&b.f?(a.f===b.f?1.2:-2.4):0;if(r.trait==='warlike'||o.trait==='warlike')v-=2.5;if(r.trait==='wise')v+=1;if(fa)v-=fa.war*2.5;if(fb)v-=fb.war*2.5;setRel(r.i,o.i,v*.985);
      if(v<-45&&!war(r.i,o.i)&&dmin<50&&rnd()<.06&&!S.wars.some(w=>[w.a,w.b].some(k=>k===r.i||k===o.i)))declare(r.i,o.i,fa&&fb&&fa!==fb&&rnd()<.6?`over whether to pray to ${fa.god} or ${fb.god===fa.god?'the same god, but properly':fb.god}`:pick(['over a river','over a stolen goat','because of a letter nobody will show','over who was here first','after a wedding went badly']))}}
  for(const w of S.wars.slice()){const a=realm(w.a),b=realm(w.b);if(!a||!b){S.wars.splice(S.wars.indexOf(w),1);continue}
    const on=S.people.some(p=>p.r===1&&p.q&&town(p.t)&&(town(p.t).r===w.a||town(p.t).r===w.b));
    if(!on&&S.wars.includes(w)){if(rnd()<.75)rnd()<.6?march(w,w.a,w.b):march(w,w.b,w.a)}
    if(year()-w.y>(w.dead?5:14)&&rnd()<.07+w.dead*.004)peace(w)}
  S.acts=S.acts.filter(a=>S.tick-a.t<30*YT);
  if(!S.people.length&&!S.over){S.over=1;log('Nobody was left to write this down.',3,'',null,null,'Silence')}if(S.people.length)S.over=0;
  if((y-1)%50===0){const es=S.log.filter(e=>e.y>=y-50&&e.y<y&&e.a);const un=es.sort((p,q)=>(q.w+(q.k==='you'?.5:0))-(p.w+(p.k==='you'?.5:0))).map(e=>e.a).find(n=>!S.chap.some(c=>c.n==='The Age of '+n));S.chap.push({y:y-50,n:un?'The Age of '+un:'The Quiet Years'})}}
function colonise(t,idle){let best=-1,bs=5;for(let k=0;k<60;k++){const a=rnd()*6.283,d=10+rnd()*30,x=t.x+Math.cos(a)*d,y=t.y+Math.sin(a)*d;if(x<4||y<4||x>W-4||y>H-4)continue;const i=at(x,y);if(!land(i)||E[i]>.62||near(x,y,9.5))continue;
    let s=0;for(let Y=-3;Y<4;Y++)for(let X=-3;X<4;X++)s+=fert(at(x+X,y+Y));s-=d*.45;if(s>bs){bs=s;best=i}}
  if(best<0)return;const pa=route(at(t.x,t.y),best);if(!pa)return;const g=S.id++;for(const p of idle.slice(0,8+ri(4))){p.r=4;p.pa=pa;p.pi=0;p.pd=1;p.g=g;p.q=0}}
function arrive(p){const t=town(p.t),o=town(p.q);p.pa=null;p.w=0;
  if(p.r===4){let n=near(p.x,p.y,6);const r=t&&realm(t.r);if(!n&&land(at(p.x,p.y))){const c=t?t.c:0;let own=r;const sea=S.lastg;own=own||newRealm(c);n=newTown(own,p.x,p.y,c);n.g=p.g;
      const far=t&&d2(t.x,t.y,n.x,n.y)>26;log(`Settlers from ${t?t.n:'nowhere in particular'} founded ${n.n}. ${pick(['They fought about the name.','The first thing they built was a bench.','It rained.','They swore to write home.','The soil was better than promised.'])}`,1,'',n.x,n.y);if(far)n.un=25}
    p.r=0;if(n){p.t=n.i;p.tx=n.x;p.ty=n.y}else goHome(p);return}
  if(p.r===2||p.r===3){if(o&&p.pd===1){const cv=p.f&&o.mem?(p.r===3?3+ri(5):rnd()<.1?1:0):0;for(let k=0;k<cv;k++){const q=pick(o.mem);if(q)q.f=p.f}
      if(t&&t.r!==o.r&&realm(t.r)&&realm(o.r)){setRel(t.r,o.r,rel(t.r,o.r)+3);const a=realm(t.r),b=realm(o.r);if(a.xp<b.xp)a.xp+=1.2;else b.xp+=1.2}
      if(p.b0){}p.pa=route(at(p.x,p.y),at(t?t.x:o.x,t?t.y:o.y));if(p.pa){p.pi=0;p.pd=2;return}}p.r=0;p.q=0;return}
  if(p.r===5&&o){p.t=o.i;p.q=0;p.tx=o.x;p.ty=o.y;p.since=S.tick;return}
  if(p.r===1&&p.q)return;p.q=0}
function move(p,dt){
  if(p.sk){if(--p.sk<=0){p.sk=0;if(rnd()<.42){kill(p,'of '+(S.plague||'fever'));return}p.im=S.tick+25*YT}}
  if(p.pa){const i=p.pa[p.pi];if(i===undefined){arrive(p);return}const x=i%W+.5+p.j*.7,y=(i/W|0)+.5+p.k*.7,d=d2(p.x,p.y,x,y),v=p.r===1?.14:.085;if(d<v*1.5){p.pi++;if(p.r===2&&land(i)&&!O[i]){const o=WR[i];WR[i]=Math.min(40,o+.8);if(o<=6&&WR[i]>6)V.paint(i%W,i/W|0,1)}}else{p.x+=(x-p.x)/d*v;p.y+=(y-p.y)/d*v}return}
  if(p.w>0){p.w--;return}
  const d=d2(p.x,p.y,p.tx,p.ty),v=p.r===1?.055:.03;
  if(d<.15){const c=p.r===1&&p.q?town(p.q):town(p.t);if(!c){goHome(p);return}
    if(d2(p.x,p.y,c.x,c.y)>11){goHome(p);return}const R=p.r===1?2.5:p.r===5?2:1.5+Math.sqrt(c.pop)*.6;for(let k=0;k<5;k++){const x=c.x+(rnd()+rnd()-1)*R,y=c.y+(rnd()+rnd()-1)*R;if(land(at(x,y))){p.tx=x;p.ty=y;break}}p.w=p.r===1?5:20+ri(90);return}
  const nx=p.x+(p.tx-p.x)/d*v,ny=p.y+(p.ty-p.y)/d*v;if(!land(at(nx,ny))&&land(at(p.x,p.y))){p.tx=p.x;p.ty=p.y;p.w=5;return}p.x=nx;p.y=ny}
function sickness(){const s=S.people.filter(p=>p.sk&&!p.dead);if(!s.length){if(S.plague&&S.pst){log(`${cap(S.plague)} burned itself out. It had taken ${S.dead-S.pst}, or someone had.`.replace(', or someone had',''),2);S.pst=0}return}
  for(const p of s)for(const q of S.people)if(!q.sk&&!q.dead&&(!q.im||q.im<S.tick)&&Math.abs(q.x-p.x)<1.3&&Math.abs(q.y-p.y)<1.3&&rnd()<.05)q.sk=180+ri(200)}
function flames(){const ks=Object.keys(S.fire);for(const k of ks){const i=+k;if(--S.fire[k]<=0){delete S.fire[k];F[i]=0;SC[i]=Math.max(SC[i],.75);V.paint(i%W,i/W|0,1);continue}V.fx('fire',i%W+rnd(),(i/W|0)+rnd());
    if(ks.length<260&&rnd()<.075){const j=i+pick([1,-1,W,-W]);if(j>0&&j<N&&!S.fire[j]&&(F[j]||O[j]===1)&&SC[j]<.5&&G[j]<.3)ignite(j)}}
  const lv=Object.keys(S.lava);for(const k of lv){const i=+k;if(--S.lava[k]<=0){delete S.lava[k];SC[i]=.9;G[i]=1.2;V.paint(i%W,i/W|0,1);continue}
    if(S.lava[k]>16&&lv.length<75&&rnd()<.3){let b=-1,be=E[i]+.012;for(const q of [1,-1,W,-W,W+1,W-1,-W+1,-W-1]){const j=i+q;if(j<0||j>=N||S.lava[j]||!land(j))continue;const e=E[j]+rnd()*.03;if(e<be){be=e;b=j}}if(b>=0)pour(b,S.lava[k]-1)}}
  if(lv.length)for(const p of S.people)if(!p.dead&&S.lava[at(p.x,p.y)])kill(p,'under the lava')}
function pour(i,n){S.lava[i]=n;F[i]=0;wreck(i%W+.5,(i/W|0)+.5,.7,1,true);for(const q of [1,-1,W,-W])if(F[i+q]&&rnd()<.4)ignite(i+q)}
function ignite(i){S.fire[i]=16+ri(14);if(O[i]===1)for(const t of towns()){const b=t.b.find(b=>b.y*W+b.x===i);if(b){raze(t,b,true);break}}}
function wreck(x,y,rad,pr,fire){let n=0;for(const t of towns())if(d2(t.x,t.y,x,y)<rad+14)for(const b of t.b.slice())if(d2(b.x+.5,b.y+.5,x,y)<rad&&rnd()<pr){raze(t,b,fire);n++}
  for(let Y=Math.floor(y-rad);Y<=y+rad;Y++)for(let X=Math.floor(x-rad);X<=x+rad;X++)if(X>=0&&Y>=0&&X<W&&Y<H&&d2(X+.5,Y+.5,x,y)<rad&&O[Y*W+X]===2&&rnd()<pr)O[Y*W+X]=0;return n}
function step(){S.tick++;astarLeft=3;const P=S.people;for(let i=0;i<P.length;i++)if(!P[i].dead)move(P[i]);
  if(S.tick%5===0)fight();if(S.tick%10===0)flames();if(S.tick%12===0)sickness();
  for(const q of S.queue.slice())if(S.tick>=q.t){S.queue.splice(S.queue.indexOf(q),1);T[q.k](q.x,q.y)}
  if(S.tick%YT===0)yearly();
  if(anyDead){S.people=S.people.filter(p=>!p.dead);anyDead=false}}

// ---------- your hand
function act(k,x,y,fear){S.acts.push({k,x,y,t:S.tick});S.n[k]=(S.n[k]||0)+1;if(fear>0)S.fear+=fear;else S.love-=fear}
const subj=t=>{const g=deity(t);return g?cap(g):null};
const mourn=n=>n>25?'There were not enough hands to dig.':n>8?'The names took all night to read.':n?pick(['They are buried on the hill.','Their shoes were kept.','It could have been worse, people said, and then felt bad.']):pick(['Nobody was hurt. Nobody slept, either.','A cow is missing.','It has been argued about ever since.']);
T.meteor=(x,y)=>{const t=near(x,y,13),g=subj(t),n=strike(x,y,3.8,.93,'under the falling star');wreck(x,y,4.3,.95,true);
  for(let Y=-8;Y<9;Y++)for(let X=-8;X<9;X++){const d=Math.hypot(X,Y),i=at(x+X,y+Y);if(d<3)E[i]-=(3-d)*.025;else if(d<4.4)E[i]+=.02;if(d<6.5){if(land(i))SC[i]=Math.max(SC[i],1-d/7);if(d<4.6)F[i]=0;else if(F[i]&&rnd()<.4)ignite(i)}}
  paths={};V.paint(x|0,y|0,9);V.fx('blast',x,y);V.shake(16);V.sound('boom');act('meteor',x,y,6);
  log(t?`${g?g+' threw a star at':'The sky broke over'} ${t.n}. ${n?plural(n,'person','people')+' died.':''} ${mourn(n)}`:'A star fell where nobody lived. Fishermen saw the light and rowed home without speaking.',t?3:2,'you',x,y,'the Fallen Star');if(t){t.un+=10;stir(t,'meteor')}};
function stir(t,c,p=.4){if(town(t.i)&&!t.f&&rnd()<p){count();if(t.pop>5)ascend(t,c)}}
T.bolt=(x,y)=>{let v=null,bd=2;for(const p of S.people){const d=d2(p.x,p.y,x,y);if(d<bd){bd=d;v=p}}const t=near(x,y,12),i=at(x,y),g=subj(t);act('bolt',x,y,1.5);V.fx('bolt',v?v.x:x,v?v.y:y);V.shake(5);V.sound('crack');if(F[i]||O[i]===1)ignite(i);
  if(v){const a=Math.floor(age(v)),nm=v.n,job=['farmer','soldier','trader','priest','settler','prophet'][v.r];const ru=realms().some(r=>r.ru===v.i);kill(v,'struck by lightning');log(`${g||'Lightning'} ${g?'pointed at':'found'} ${nm}, ${ru?'who wore the crown':a<1?"a newborn":a<14?`a child of ${a}`:`a ${job} of ${a}`}${t?', in '+t.n:''}. ${pick(['People asked what the crime had been.','Neighbours remembered several reasons.','The hat was never found.'])}`,2,'you',x,y,'the White Finger')}
  else log('Lightning hit the ground for no reason anyone could name.',1,'you',x,y);if(t)stir(t,'bolt',.2)};
T.plague=(x,y)=>{let n=0;for(const p of S.people)if(d2(p.x,p.y,x,y)<4&&n<14){p.sk=220+ri(180);p.im=0;n++}act('plague',x,y,4);V.fx('miasma',x,y);V.sound('low');const t=near(x,y,9);
  if(!n){log('Something foul drifted over empty ground and went away hungry.',1,'you',x,y);return}if(!S.pst){S.plague='the '+pick(['Grey','Sweating','Whistling','Blue','Laughing','Thursday'])+' '+pick(['Cough','Fever','Sleep','Pox','Ague']);S.pst=Math.max(1,S.dead)}
  log(`${cap(S.plague)} came to ${t?t.n:'the camps'}. ${pick(['It began with a baker.','They painted the doors.','The healers left first.'])}`,3,'you',x,y,S.plague);if(t)stir(t,'plague',.3)};
T.volcano=(x,y)=>{const t=near(x,y,14),g=subj(t);for(let Y=-6;Y<7;Y++)for(let X=-6;X<7;X++){const d=Math.hypot(X,Y),i=at(x+X,y+Y);if(d<6.3){E[i]=Math.max(E[i],Math.min(.95,E[i]+(1-d/6.3)*.42));if(d<3)F[i]=0}}paths={};const n=strike(x,y,2.6,1,'when the ground opened');wreck(x,y,3,1,true);V.paint(x|0,y|0,8);
  for(let Y=-1;Y<2;Y++)for(let X=-1;X<2;X++)pour(at(x+X,y+Y),40);V.fx('blast',x,y);V.shake(14);V.sound('boom');act('volcano',x,y,5);log(`${g?g+' opened the ground':'The ground opened'}${t?' beside '+t.n:' far from anyone'} and a mountain stood up on fire. ${n?plural(n,'person','people')+' died at once.':''} ${mourn(n)}`,3,'you',x,y,'the New Mountain');if(t)stir(t,'volcano')};
T.flood=(x,y)=>{const R=13,t=near(x,y,14),g=subj(t),hit=[];for(let Y=-R;Y<=R;Y++)for(let X=-R;X<=R;X++){const px=x+X,py=y+Y;if(px<0||py<0||px>=W||py>=H)continue;const i=at(px,py);if(Math.hypot(X,Y)<R&&E[i]<SEA+.13){hit.push(i)}}
  const st=new Set(hit);let n=0;for(const p of S.people)if(!p.dead&&!p.pa&&st.has(at(p.x,p.y))&&land(at(p.x,p.y))&&rnd()<.5){kill(p,'in the flood');n++}
  for(const q of towns())for(const b of q.b.slice())if(st.has(b.y*W+b.x)&&rnd()<.6)raze(q,b);for(const i of hit){if(land(i)){delete S.fire[i];delete S.lava[i];G[i]=Math.min(1,G[i]+.35);if(O[i]===2)O[i]=0;if(F[i]&&rnd()<.3)F[i]=0}}
  V.paint(x|0,y|0,R);V.fx('flood',x,y,hit);V.shake(6);V.sound('wash');act('flood',x,y,4);log(t?`${g?g+' came inland':'The sea came inland'} at ${t.n}${n?` and kept ${plural(n,'person','people')}`:''}. ${pick(['It left fish in the granary.','The mud was good for barley afterwards.','They moved the graveyard uphill.'])}`:'A great wave rolled over empty country. Only the herons complained.',t?3:1,'you',x,y,'the Great Water');if(t)stir(t,'flood')};
T.rain=(x,y,drag)=>{for(let Y=-5;Y<6;Y++)for(let X=-5;X<6;X++)if(Math.hypot(X,Y)<5.4){const i=at(x+X,y+Y);G[i]=Math.min(1.2,G[i]+.7);SC[i]*=.4;M[i]=Math.min(1,M[i]+.04);delete S.fire[i];if(land(i)&&!O[i]&&!F[i]&&WR[i]<5&&E[i]<.7&&rnd()<.05)F[i]=1+ri(3)}let c=0;for(const p of S.people)if(p.sk&&d2(p.x,p.y,x,y)<5.4){p.sk=0;p.im=S.tick+25*YT;c++}
  V.paint(x|0,y|0,6);V.fx('rain',x,y);V.sound('rain');const t=near(x,y,9);if(t)t.un=Math.max(0,t.un-20);act('rain',x,y,-2);if(drag)return;const g=subj(t);
  log(t?(c?`Warm rain fell on ${t.n} and ${plural(c,'sick person','sick people')} got up and asked for lunch.`:`${g?g+' sent':'There came'} a rain on ${t.n} so good that ${pick(['the old people cried','barley grew on the roofs','even the goats were polite'])}.`):'Rain fell on the wild country, and it turned green.',t?2:1,'you',x,y,'the Good Rain');if(t)stir(t,'rain',.3)};
T.prophet=(x,y)=>{count();const t=near(x,y,16);if(!t){V.pulse('Nobody lives close enough to hear. Tap near a town.');return}act('prophet',t.x,t.y,-1);if(ascend(t,recentCause(t.x,t.y))){V.fx('holy',t.x,t.y);V.sound('choir')}count()};
T.speak=(x,y,w)=>{count();const t=near(x,y,16);if(!t)return;w=w.trim().replace(/\s+/g,' ');if(!w)return;w=cap(w);if(!/[.!?]$/.test(w))w+='.';act('words',t.x,t.y,-1);const p=ascend(t,'words',w);if(p){for(const q of t.mem)if(rnd()<.6)q.f=p.f;V.fx('holy',t.x,t.y);V.sound('choir')}count()};
T.people=(x,y)=>{const i=at(x,y);if(!land(i)||E[i]>.74){V.pulse('They need dry, level ground.');return}if(near(x,y,7)){V.pulse('Somebody already lives there. Try further out.');return}settle(x,y,true);S.love++;V.fx('holy',x,y);V.sound('choir');yearlyLight()};
function yearlyLight(){count();territory()}
function mould(x,y,s){let dn=0;for(let Y=-4;Y<5;Y++)for(let X=-4;X<5;X++){const d=Math.hypot(X,Y);if(d>3.6)continue;const i=at(x+X,y+Y),was=land(i);E[i]=clamp(E[i]+s*(1-d/3.8)*.05,.05,.95);if(was!==land(i)){paths={};S.terr=1;if(was){F[i]=0;WR[i]=0;if(O[i]===1)ignite(i),delete S.fire[i];O[i]=0}}}
  if(s<0)for(const p of S.people)if(!p.dead&&!p.pa&&!land(at(p.x,p.y))&&d2(p.x,p.y,x,y)<5){kill(p,'swallowed by the sea');dn++}V.paint(x|0,y|0,5);
  if(!S.lm||S.tick-S.lm>YT*2){S.lm=S.tick;const t=near(x,y,10);act('land',x,y,dn?1:0);log(t?`The ground near ${t.n} ${s>0?'rose like bread':'sank, slowly, without a sound'}. ${dn?plural(dn,'person','people')+' did not run in time.':pick(['Maps had to be redrawn.','A surveyor resigned.'])}`:(s>0?'New land came up out of nowhere, still dripping.':'A piece of the world was quietly taken away.'),2,'you',x,y,'the Moving Ground')}}
T.raise=(x,y)=>mould(x,y,1);T.sink=(x,y)=>mould(x,y,-1);
T.discord=(x,y)=>{count();const t=near(x,y,16);if(!t){V.pulse('Nobody here to whisper to. Tap near a town.');return}V.fx('miasma',t.x,t.y);V.sound('low');S.fear+=2;const o=near(t.x,t.y,1e9,q=>q.r!==t.r&&!war(q.r,t.r));
  if(o)declare(t.r,o.r,pick(['after everyone in '+t.n+' had the same dream','for no reason either side could later explain','because a whisper went round '+t.n]),true);else{const m=towns().filter(q=>q.r===t.r);if(m.length>1){const z=realm(t.r).cap===t.i?pick(m.filter(q=>q!==t)):t,o2=z.r,r=rebel(z,'after a whisper went round',true);if(realm(o2))declare(r.i,o2,'the same week',true)}else V.pulse('They have nobody left to fight.')}};

function genesis(){S={id:1,tick:0,people:[],towns:{},realms:{},faiths:{},rel:{},wars:[],used:[],log:[],chap:[],acts:[],n:{},love:0,fear:0,fire:{},lava:{},queue:[],dead:0,tier:0,plague:'',pst:0,terr:1};paths={};makeLand();
  const sp=[];for(let k=0;k<4000&&sp.length<4;k++){const x=10+rnd()*(W-20),y=10+rnd()*(H-20),i=at(x,y);if(!land(i)||E[i]>.56||sp.some(s=>d2(s[0],s[1],x,y)<26))continue;let s=0;for(let Y=-4;Y<5;Y++)for(let X=-4;X<5;X++)s+=fert(at(x+X,y+Y));if(s>42)sp.push([x,y])}
  for(const s of sp)settle(s[0],s[1]);count();territory()}
function save(){const o={};for(const k in S)if(k!=='towns')o[k]=S[k];o.towns={};for(const k in S.towns){const{mem,fc,...t}=S.towns[k];o.towns[k]=t}
  const A={E,M,F,O,WR,SC,G};o.grid=KEYS.map(k=>{let s='';const a=A[k];for(let i=0;i<N;i++)s+=String.fromCharCode(k==='F'||k==='O'?48+a[i]:48+Math.round(clamp(k==='WR'?a[i]/40:k==='G'?a[i]/1.3:a[i],0,1)*1500));return s});return o}
function load(o){if(!o||!o.grid||!o.people)return false;const g=o.grid.map((s,q)=>{const k=KEYS[q],a=k==='F'||k==='O'?new Uint8Array(N):new Float32Array(N);for(let i=0;i<N;i++){const v=s.charCodeAt(i)-48;a[i]=k==='F'||k==='O'?v:v/1500*(k==='WR'?40:k==='G'?1.3:1)}return a});[E,M,F,O,WR,SC,G]=g;S=o;delete S.grid;paths={};count();territory();return true}
