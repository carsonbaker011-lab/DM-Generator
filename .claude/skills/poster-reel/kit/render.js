// node render.js PROJECT still OUTDIR t1 t2 ...    |    node render.js PROJECT video [fps=60] [workers=4]  -> PROJECT/out/silent.mp4
const {chromium}=require('playwright'),{spawn,execFileSync}=require('child_process'),fs=require('fs'),path=require('path');
const [,,proj,mode,...a]=process.argv,P=path.resolve(proj);
async function page(b){const g=await b.newPage({viewport:{width:1080,height:1920}});g.on('pageerror',e=>{console.error(e.message);process.exit(1)});
  g.on('requestfailed',r=>{console.error('missing',r.url());process.exit(1)});
  await g.goto('file://'+P+'/reel.html');await g.evaluate(async()=>{await document.fonts.load('500 40px IT');if(window.FIT)FIT();await Promise.all([...document.images].map(i=>i.decode()))});return g}
(async()=>{const b=await chromium.launch();
 if(mode==='still'){const g=await page(b);fs.mkdirSync(a[0],{recursive:true});for(const t of a.slice(1)){await g.evaluate(t=>renderAt(t),+t);await g.screenshot({path:`${a[0]}/${(+t).toFixed(2).padStart(5,'0')}.jpg`,type:'jpeg',quality:88})}return b.close()}
 const fps=+(a[0]||60),n=+(a[1]||4),O=P+'/out';fs.mkdirSync(O,{recursive:true});const g0=await page(b),N=Math.round(await g0.evaluate(()=>DUR)*fps),parts=[];
 await Promise.all([...Array(n)].map(async(_,k)=>{const g=k?await page(b):g0,A=Math.round(N*k/n),B=Math.round(N*(k+1)/n),f=`${O}/part${k}.mp4`;parts[k]=f;
  const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-framerate',fps,'-i','-','-c:v','libx264','-preset','fast','-crf','17','-pix_fmt','yuv420p',f],{stdio:['pipe','inherit','inherit']});
  for(let i=A;i<B;i++){await g.evaluate(t=>renderAt(t),i/fps);if(!ff.stdin.write(await g.screenshot({type:'jpeg',quality:94})))await new Promise(r=>ff.stdin.once('drain',r))}
  ff.stdin.end();await new Promise(r=>ff.on('close',r))}));
 fs.writeFileSync(O+'/l.txt',parts.map(f=>`file '${f}'`).join('\n'));execFileSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',O+'/l.txt','-c','copy',O+'/silent.mp4']);parts.forEach(f=>fs.unlinkSync(f));fs.unlinkSync(O+'/l.txt');await b.close();console.log('frames',N)})();
