// A: yellow field, purple suit man vs you on one lever. Conflict + question, like the owner's favourite, new layout.
const tx=(x,y,s,o)=>man({x,y,s,shadow:false,...o});
THUMBS.a_push=()=>{c.fillStyle=TY;c.fillRect(0,0,1920,1080);rays(1300,560,'#FFE34D');c.fillStyle=TB;c.beginPath();c.moveTo(0,880);c.lineTo(1920,880);c.lineTo(1920,1080);c.lineTo(0,1080);c.fill();line(-20,880,1940,880,{w:22});
  tx(430,1190,1.62,{pose:{...POSE.give,rh:[250,-280]},face:{eye:'wide',look:[14,0],brow:[16,-8,16,-8],mouth:'grit'},sweat:true});
  tx(1300,1080,1.42,{id:12,pose:'stand',face:{look:[10,-2],mouth:'smile',eye:'closed'},held:()=>oval(0,-170,150,150,{fill:TP,w:12}),hat:()=>{ink([[-98,-52],[-70,-128],[70,-128],[98,-52]],{close:true,fill:TK,w:8});line(-145,-50,145,-50,{w:18})}});
  big('PUSH HIM?',760,130,220,{col:'#fff',stroke:TK,max:1250})};
// B: navy, six yellow doors shrinking away, the sixth wide open with an eye looking back
THUMBS.b_doors=()=>{c.fillStyle=TN;c.fillRect(0,0,1920,1080);c.fillStyle='#1D2F5C';c.fillRect(0,900,1920,200);line(-20,900,1940,900,{w:14});
  const g=c.createRadialGradient(1420,560,60,1420,560,900);g.addColorStop(0,'rgba(255,214,10,.55)');g.addColorStop(1,'rgba(255,214,10,0)');c.fillStyle=g;c.fillRect(0,0,1920,1080);
  door(1420,960,1.75,{open:1,col:TY,inside:TY,ground:0});text('?',1420,540,620,{col:TK,font:'sans'});
  oval(520,640,420,420,{fill:TY,col:TY,amp:6});tx(520,1500,2.2,{pose:'scared',sweat:true,face:{eye:'wide',look:[14,0],brow:[18,-8,18,-8],mouth:'o'}});
  big('NO WAY OUT',590,125,190,{col:TY,stroke:TK,max:1060})};
// C: yellow/blue split: you vs a brain that looks exactly like you, one jar. Question = which one is real.
THUMBS.c_real=()=>{c.fillStyle=TB;c.fillRect(0,0,1920,1080);c.fillStyle=TY;c.beginPath();c.moveTo(0,0);c.lineTo(900,0);c.lineTo(1060,1080);c.lineTo(0,1080);c.fill();c.strokeStyle='#fff';c.lineWidth=26;c.beginPath();c.moveTo(900,-20);c.lineTo(1060,1100);c.stroke();
  tx(470,1420,2.0,{pose:{...POSE.point,rh:[190,-360]},face:{eye:'wide',look:[14,0],brow:[18,-8,18,-8],mouth:'o'}});
  at(1440,690,0,1.15,()=>{rect(-270,-310,540,590,{fill:'#BDEBF5',w:20});at(0,-20,0,1.3,()=>{ink([[-170,60],[-190,-20],[-130,-90],[-50,-120],[40,-122],[130,-88],[186,-14],[166,64],[60,92],[-70,92]],{close:true,fill:'#F48FA6',w:14,amp:3});for(const q of[[[-120,-50],[-70,-80],[-40,-50]],[[0,-112],[-6,-80],[10,-60]],[[60,-80],[106,-60],[96,-34]]])ink(q,{w:10,col:TP,amp:2});for(const d of[-1,1]){oval(d*62,6,40,46,{fill:'#fff',w:10});oval(d*62-12,8,14,14,{fill:TK,w:2})}oval(0,64,16,18,{fill:TK,w:4})});rect(-295,-390,590,86,{fill:TK,w:12})});
  big('WHICH IS YOU?',960,135,205,{col:'#fff',stroke:TK,max:1760})};
