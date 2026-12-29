"""python3 sound.py PROJECT -> mix.wav : voice + synthesised effects (cues.json) + a quiet plucked bed. All sounds are generated here, so nothing to licence."""
import sys, json, subprocess, numpy as np
P=sys.argv[1]; R=44100; info=json.load(open(P+'/cues.json')); N=int(info['DUR']*R); rng=np.random.default_rng(3)
vo=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',P+'/vo.mp3','-ac','1','-ar',str(R),'-f','f32le','-'],capture_output=True,check=True).stdout,np.float32)
tt=lambda d:np.arange(int(d*R))/R
def sw(f0,f1,d,curve=1): t=tt(d); f=f0+(f1-f0)*(t/d)**curve; return np.sin(2*np.pi*np.cumsum(f)/R)
def noise(d,lo,hi):
    n=int(d*R); F=np.fft.rfft(rng.normal(size=n)); f=np.fft.rfftfreq(n,1/R); F[(f<lo)|(f>hi)]=0; x=np.fft.irfft(F,n); return x/(abs(x).max()+1e-9)
env=lambda d,k:np.exp(-tt(d)*k)
def seq(parts,d):
    o=np.zeros(int(d*R))
    for at,x in parts: i=int(at*R); m=min(len(x),len(o)-i); o[i:i+m]+=x[:m]
    return o
hump=lambda d:np.sin(np.pi*tt(d)/d)
knock=lambda:(sw(230,120,.12)*env(.12,38)+.5*noise(.12,300,1800)*env(.12,70))
bell=lambda f,d=.9:sum(np.sin(2*np.pi*f*m*tt(d))*env(d,4*m)/m for m in(1,2.76,5.4))*.6
S={'knock':lambda:seq([(0,knock()),(.17,knock()),(.34,knock()*1.15)],.6),'pop':lambda:sw(320,900,.09)*env(.09,28),'whoosh':lambda:noise(.32,500,5000)*hump(.32)**2*.6,
'poof':lambda:noise(.5,150,3000)*env(.5,9)+.5*sw(300,80,.5)*env(.5,10),'thud':lambda:sw(150,48,.35)*env(.35,11)+.25*noise(.35,100,900)*env(.35,40),'tick':lambda:noise(.04,2500,9000)*env(.04,110)*.6,
'ding':lambda:bell(1320),'cash':lambda:seq([(0,noise(.08,2000,9000)*env(.08,40)),(.09,bell(1760)),(.17,bell(2217))],1.1),'boing':lambda:np.sin(2*np.pi*np.cumsum(260+130*np.sin(2*np.pi*13*tt(.5))*env(.5,4))/R)*env(.5,6)*.7,
'scribble':lambda:seq([(i*.075,noise(.06,1800,6500)*hump(.06)) for i in range(4)],.34)*.45,'scratch':lambda:np.concatenate([noise(.12,600,4000)*hump(.12),noise(.2,300,2200)*hump(.2)]),
'creak':lambda:np.sign(sw(70,130,.4))*noise(.4,500,2200)*hump(.4)*.5,'zap':lambda:np.sign(sw(1400,120,.4,.5))*env(.4,7)*.28+.4*noise(.4,1500,8000)*env(.4,9),'clank':lambda:(bell(890,.3)+.4*noise(.3,2000,7000)*env(.3,50))*.6,
'buzz':lambda:np.sign(sw(140,125,.28))*.3*hump(.28)**.3,'drone':lambda:(np.sin(2*np.pi*65*tt(2))+.5*np.sin(2*np.pi*97.5*tt(2)))*hump(2)*.5,'rise':lambda:sw(220,760,1.1,1.6)*hump(1.1)**.5*.4}
fx=np.zeros(N+R*3)
for q in info['CUES']:
    x=S[q['s']](); i=int(q['t']*R); fx[i:i+len(x)]+=x*q['v']*.30
# bed: soft pizzicato, minor, 112 bpm eighths, loops at the end
bed=np.zeros(N+R*3); st=60/112/2; ch=[[45,57,60,64],[41,53,57,60],[43,55,59,62],[40,52,56,59]]; pat=[0,2,3,2,1,3,2,3]; i=0
while i*st<info['DUR']:
    n=ch[(i//16)%4][pat[i%8]]; f=440*2**((n-69)/12); d=.5; x=(np.sin(2*np.pi*f*tt(d))+.4*np.sin(4*np.pi*f*tt(d))+.15*np.sin(6*np.pi*f*tt(d)))*env(d,9)*np.minimum(1,tt(d)*300)
    k=int(i*st*R); bed[k:k+len(x)]+=x*(.075 if i%8 else .11); i+=1
v=np.zeros(N); m=min(N,len(vo)); v[:m]=vo[:m]; v*=.17/np.sqrt((v[abs(v)>.02]**2).mean())
e=np.convolve(abs(v),np.ones(4410)/4410,'same'); duck=1-.35*np.clip(e/.08,0,1)
mix=np.tanh((v+fx[:N]*duck+bed[:N]*duck)*1.05); mix/=max(1,abs(mix).max()/.95)
raw=P+'/mix_raw.f32'; mix.astype(np.float32).tofile(raw)
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac','1','-i',raw,'-af','loudnorm=I=-12.6:TP=-1.5:LRA=9','-ar','48000','-ac','2',P+'/mix.wav'],check=True)
import os; os.remove(raw)
