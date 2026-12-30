// node render.js PROJECT still OUT.jpg t1 t2 ...   |  node render.js PROJECT video OUT.mp4
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{execFileSync:x}=require('child_process');
(async()=>{const[P,mode,out,...ts]=process.argv.slice(2),WIDE=/^long\//.test(path.relative(path.dirname(__dirname),P)),K=__dirname,tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'stick-'));
const b64=f=>fs.readFileSync(f).toString('base64'),html=`<style>@font-face{font-family:Hand;src:url(data:font/woff2;base64,${b64(K+'/fonts/patrick-hand-latin-400-normal.woff2')})}@font-face{font-family:Nunito;font-weight:900;src:url(data:font/woff2;base64,${b64(K+'/fonts/nunito-sans-latin-900-normal.woff2')})}</style><canvas id=c></canvas><script>window.WIDE=${WIDE};${fs.readFileSync(K+'/stick.js')}
WORDS=${fs.readFileSync(P+'/words.json')};${fs.existsSync(P+'/../common.js')?fs.readFileSync(P+'/../common.js'):''};${fs.readFileSync(P+'/scenes.js')};captions();</script>`;
const br=await chromium.launch(),open=async()=>{const p=await br.newPage();p.on('pageerror',e=>{console.error('PAGE ERROR',e.message);process.exit(1)});await p.setContent(html);await p.evaluate(()=>Promise.all([document.fonts.load('40px Hand'),document.fonts.load('900 40px Nunito')]));return p};
const p0=await open(),info=await p0.evaluate(()=>({DUR,CUES}));fs.writeFileSync(P+'/cues.json',JSON.stringify(info));
const shot=async(p,t,f)=>fs.writeFileSync(f,Buffer.from((await p.evaluate(t=>{drawAt(t);return cv.toDataURL('image/jpeg',.94)},t)).split(',')[1],'base64'));
if(mode=='still'){let i=0;for(const t of ts)await shot(p0,+t,`${tmp}/${String(i++).padStart(4,0)}.jpg`);const n=Math.min(WIDE?4:6,ts.length);x('ffmpeg',['-v','error','-y','-i',tmp+'/%04d.jpg','-vf',`${WIDE?'scale=540:-2':'crop=1080:1240:0:300,scale=360:-2'},tile=${n}x${Math.ceil(ts.length/n)}`,'-frames:v','1','-update','1',out])}
else{const N=Math.round(info.DUR*30),n=4;let i=0;const ps=[p0];while(ps.length<n)ps.push(await open());await Promise.all(ps.map(async p=>{while(i<N){const k=i++;await shot(p,k/30,`${tmp}/${String(k).padStart(4,0)}.jpg`)}}));
x('ffmpeg',['-v','error','-y','-framerate','30','-i',tmp+'/%04d.jpg','-i',P+'/mix.wav','-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','-shortest',out])}
fs.rmSync(tmp,{recursive:true});await br.close()})();
