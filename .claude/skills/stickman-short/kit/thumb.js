// node thumb.js PROJECT OUTDIR -> OUTDIR/<name>.jpg (1920x1080) for each THUMBS entry in PROJECT/thumbs.js, plus check.png (phone size, grey, on YouTube dark/light)
const {chromium}=require('playwright'),fs=require('fs'),{execFileSync:x}=require('child_process');
(async()=>{const[P,out]=process.argv.slice(2),K=__dirname,b=f=>fs.readFileSync(K+'/fonts/'+f).toString('base64');fs.mkdirSync(out,{recursive:true});
const br=await chromium.launch(),p=await br.newPage();p.on('pageerror',e=>{console.error('PAGE ERROR',e.message);process.exit(1)});
await p.setContent(`<style>@font-face{font-family:Hand;src:url(data:font/woff2;base64,${b('patrick-hand-latin-400-normal.woff2')})}@font-face{font-family:Nunito;font-weight:900;src:url(data:font/woff2;base64,${b('nunito-sans-latin-900-normal.woff2')})}</style><canvas id=c></canvas><script>${fs.readFileSync(K+'/stick.js')}
const TY='#FFD60A',TK='#111111',TN='#14213D',TP='#5B2A9D',TB='#2547D0',TR='#E0241B',THUMBS={};
const rays=(x,y,col,n=18)=>{c.fillStyle=col;for(let i=0;i<n;i++){const a=i/n*6.283,d=3.1416/n;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*2600,y+Math.sin(a)*2600);c.lineTo(x+Math.cos(a+d)*2600,y+Math.sin(a+d)*2600);c.fill()}};
const big=(s,x,y,size,o={})=>{if(o.max){c.font='900 '+size+'px Nunito';size*=Math.min(1,o.max/(c.measureText(s).width+(o.stroke?size*.16:0)))}text(s,x,y,size,{font:'sans',stroke:o.stroke,sw:o.sw||size*.16,col:o.col||TK,align:o.align,rot:o.rot})};
${fs.readFileSync(P+'/thumbs.js')}</script>`);
await p.evaluate(()=>Promise.all([document.fonts.load('40px Hand'),document.fonts.load('900 40px Nunito')]));
const names=await p.evaluate(()=>Object.keys(THUMBS));
for(const n of names){const d=await p.evaluate(n=>{cv.width=1920;cv.height=1080;T=1;boil=1;seed=0;c.setTransform(1,0,0,1,0,0);THUMBS[n]();return cv.toDataURL('image/jpeg',.93)},n);fs.writeFileSync(`${out}/${n}.jpg`,Buffer.from(d.split(',')[1],'base64'))}
const N=names.length,inp=names.flatMap(n=>['-i',`${out}/${n}.jpg`]);
x('ffmpeg',['-v','error','-y',...inp,'-filter_complex',names.map((_,i)=>`[${i}]split=3[a${i}][b${i}][d${i}];[a${i}]scale=640:360,pad=660:380:10:10:0x0f0f0f[A${i}];[b${i}]scale=168:94,pad=660:120:20:13:0x0f0f0f[B${i}];[d${i}]scale=320:180,hue=s=0,pad=660:200:10:10:white[D${i}];[A${i}][B${i}][D${i}]vstack=3[v${i}]`).join(';')+';'+names.map((_,i)=>`[v${i}]`).join('')+(N>1?`hstack=${N}`:'null'),'-frames:v','1',out+'/check.png']);await br.close()})();
