// A: yellow field, purple is its complement, black text. His brain leaves through the top of his head.
THUMBS.a_brain=()=>{c.fillStyle=TY;c.fillRect(0,0,1920,1080);rays(520,420,'#FFE34D');
  const X=520,Y=700,R=330;
  for(let i=0;i<9;i++){const a=-2.75+i*.29,r=i>5?395:[470,560,500][i%3];ink([[X+Math.cos(a)*250,Y-160+Math.sin(a)*180],[X+Math.cos(a+.1)*r*.75,Y-140+Math.sin(a)*r*.8],[X+Math.cos(a)*r,Y-130+Math.sin(a)*r]],{w:20,col:i%2?TP:TB})}
  // brain
  at(X,Y-420,0,1.25,()=>{ink([[-170,60],[-190,-20],[-130,-90],[-50,-120],[40,-122],[130,-88],[186,-14],[166,64],[60,92],[-70,92]],{close:true,fill:TP,w:16,amp:3});for(const q of[[[-120,-40],[-70,-70],[-40,-20],[-90,10]],[[0,-110],[-6,-50],[14,0],[0,84]],[[50,-60],[100,-50],[90,0],[130,20]],[[-60,50],[-30,30],[-20,60]],[[40,50],[70,30],[100,56]]])ink(q,{w:11,col:'#B79BF0',amp:2})});
  // head with open top
  c.save();ink(Array.from({length:15},(_,i)=>{const a=-.42+i/14*3.98;return[X+Math.cos(a)*R,Y+Math.sin(a)*R]}),{fill:'#fff',w:26,amp:3});ink([[X-300,Y-135],[X-210,Y-75],[X-130,Y-150],[X-40,Y-80],[X+50,Y-150],[X+140,Y-80],[X+215,Y-150],[X+300,Y-135]],{w:20,amp:2});
  for(const s of[-1,1]){oval(X+s*118,Y+22,72,86,{fill:'#fff',w:15});c.fillStyle=TK;c.beginPath();c.arc(X+s*118+8,Y+22,22,0,7);c.fill()}oval(X,Y+205,64,78,{fill:TK,w:12});c.restore();
  big('WAIT...',1420,330,290,{col:TK,max:800});at(1420,690,-.05,1,()=>{rect(-440,-165,880,330,{fill:TK,w:10});big('WHAT?!',0,12,280,{col:TY,max:760})})};
// B: dark navy frame, one glowing yellow door. Curiosity gap: what is behind it?
THUMBS.b_door=()=>{c.fillStyle=TN;c.fillRect(0,0,1920,1080);c.fillStyle='#1D2F5C';c.fillRect(0,880,1920,200);
  const g=c.createRadialGradient(1480,560,80,1480,560,900);g.addColorStop(0,'rgba(255,214,10,.75)');g.addColorStop(1,'rgba(255,214,10,0)');c.fillStyle=g;c.fillRect(0,0,1920,1080);
  door(1480,990,1.72,{open:1,col:TB,inside:TY,ground:0});text('?',1480,560,640,{col:TK,font:'sans'});
  c.fillStyle='rgba(255,214,10,.85)';c.beginPath();c.moveTo(1262,995);c.lineTo(1698,995);c.lineTo(1860,1080);c.lineTo(1060,1080);c.fill();
  oval(560,760,470,470,{fill:TY,col:TY,amp:6});man({x:560,y:1560,s:2.25,shadow:false,sweat:true,pose:'scared',face:{eye:'wide',look:[14,-1],brow:[18,-8,18,-8],mouth:'grit'}});
  big("DON'T OPEN",600,130,190,{col:TY,stroke:TK,max:1080})};
// C: yellow / purple split (complements), young vs old fighting over the book. White gap keeps orange off the yellow.
THUMBS.c_who=()=>{c.fillStyle=TY;c.fillRect(0,0,1920,1080);c.fillStyle=TP;c.beginPath();c.moveTo(1040,0);c.lineTo(1920,0);c.lineTo(1920,1080);c.lineTo(880,1080);c.fill();
  c.strokeStyle='#fff';c.lineWidth=26;c.beginPath();c.moveTo(1040,-20);c.lineTo(880,1100);c.stroke();
  man({x:420,y:1330,s:1.9,shadow:false,pose:{...POSE.give,rh:[185,-350],lean:0},face:{eye:'wide',look:[14,0],brow:[-2,10,-2,10],mouth:'grit'}});
  man({x:1500,y:1330,s:1.9,shadow:false,flip:true,id:2,old:true,pose:{...POSE.give,rh:[185,-350],lean:0},face:{look:[14,2],brow:[-4,10,-4,10],mouth:'grit'}});
  oval(960,640,265,265,{fill:'#fff',w:18,amp:4});book(955,640,1.35,-.08,{title:'?',col:TR});
  big('WHO WROTE IT?',960,150,205,{col:'#fff',stroke:TK,max:1780})};
