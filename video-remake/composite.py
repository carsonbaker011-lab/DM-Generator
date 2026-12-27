"""Composites the rendered 3D passes to the note chart.
python composite.py RENDERS OUT.mp4 START_FRAME END_FRAME   |   python composite.py RENDERS out.png --at SEC"""
import sys, json, math, subprocess, os
import numpy as np, cv2
from exr import read
cv2.setNumThreads(1)
HERE=os.path.dirname(os.path.abspath(__file__)); R=sys.argv[1]; W,H,FPS=1080,1920,60
ch=json.load(open(HERE+'/chart.json')); NOTES=ch['notes']; V=ch['speed_px_s']; BEAT=ch['beat']; BP=ch['beat_phase']
def lin(h): c=np.array([int(h[i:i+2],16)/255 for i in(4,2,0)]); return (np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92)).astype('f')
COL={'L':lin('a8f52a'),'R':lin('2fe0ff'),'P':lin('ff35a8')}; S_=lambda n:read(f'{R}/{n}.exr')
PAD_Y=1002; LT=404; CX={'L':300,'R':782}
base=S_('plate_base')[...,:3]; hit={k:S_('plate_hit'+k)[...,:3] for k in'LR'}; tw=[S_(f'plate_s{i}')[...,:3] for i in range(4)]
base*=np.array((.98,1,1.04),'f')
pads={s:S_('pad_'+s) for s in('off','on','pinkoff','pink')}
note={(k,q):S_(f'note_{k}_{q}') for k in'LR' for q in('tap','hold','ptap','phold')}; trail={k:S_('trail_'+k) for k in'LRP'}
caps=[S_(f'cap_{i}') for i in range(5)]; cds=[S_(f'cd_{i}') for i in range(5)]; dots=[S_(f'dot_{i}') for i in(0,1)]; spark={k:S_('spark_'+k) for k in'LRP'}
NS=24; sm=[S_(f'sm_{i:02d}') for i in range(NS)]; smh={(i,k):S_(f'sm_{i:02d}_hit{k}') for i in range(0,NS,4) for k in'LR'}
NF=13; FX={'L':100,'R':582}; foot={}; fhit={}; fsh={}
for k in'LR':
    for i in range(NF):
        a=S_(f'foot_{k}_{i:02d}'); a[...,:3]*=np.array((1.04,1.13,1.2),'f'); foot[k,i]=a; fhit[k,i]=S_(f'foot_{k}_{i:02d}_hit')
        p=np.pad(a[...,3],((60,0),(60,60))); fsh[k,i]=1-.42*cv2.GaussianBlur(p,(0,0),22)[...,None]
def over(f,s,x,y,op=1.,clip=None,sc=1.):
    """premultiplied over with sub-pixel placement; clip=(y0,y1); scale about sprite centre"""
    h,w=s.shape[:2]
    if sc!=1 or x!=int(x) or y!=int(y):
        x0,y0=math.floor(x),math.floor(y); M=np.float32([[sc,0,x-x0+w*(1-sc)/2],[0,sc,y-y0+h*(1-sc)/2]]); s=cv2.warpAffine(s,M,(w+1,h+1),flags=cv2.INTER_LINEAR); x,y=x0,y0; h+=1;w+=1
    x,y=int(x),int(y); a,b=max(0,y,clip[0] if clip else 0),min(H,y+h,clip[1] if clip else H); c,d=max(0,x),min(W,x+w)
    if a>=b or c>=d: return
    s=s[a-y:b-y,c-x:d-x]; r=f[a:b,c:d]; r*=1-s[...,3:]*op; r+=s[...,:3]*op
def blob(r):
    q=np.mgrid[-1:1:complex(2*r),-1:1:complex(2*r)]; return (np.clip(1-np.hypot(*q),0,1)**2.2)[...,None].astype('f')
B={r:blob(r) for r in(60,150,260)}
def glow(f,x,y,r,c,g):
    b=B[r]; x,y=int(x-r),int(y-r); a,bb,cc,d=max(0,y),min(H,y+2*r),max(0,x),min(W,x+2*r); f[a:bb,cc:d]+=b[a-y:bb-y,cc-x:d-x]*c*g
def ease(x): x=min(1,max(0,x)); return x*x*(3-2*x)
def env(k,t):
    """toe curl 0..1, light level, light colour key"""
    c=0;l=0;q=k
    for n in NOTES:
        if n['lane']!=k: continue
        dt=t-n['t']; du=n['dur'] or .035
        if dt<-.09 or dt>du+.6: continue
        c=max(c, ease((dt+.085)/.09) if dt<.005 else 1 if dt<du else 1-ease((dt-du)/.15))
        e=0 if dt<0 else (1 if dt<du else math.exp(-(dt-du)/.10)); e*=1+.5*math.exp(-max(0,dt)/.05)
        if e>l: l=e;q='P' if n['kind'][0]=='p' else k
    return c,l,q
rng=np.random.default_rng(7)
def flakes(n,rmin,rmax,v): return np.c_[rng.uniform(0,1,(n,2)),rng.uniform(rmin,rmax,n),rng.uniform(.75,1.25,n)*v,rng.uniform(0,6.28,n),rng.uniform(8,30,n)]
SNOW=[flakes(170,1,2.3,95),flakes(75,2.4,4.6,170),flakes(12,9,17,330)]
def snow(f,i,t,op,blur=0,wind=14):
    m=np.zeros((H//2,W//2) if blur else (H,W),'u1'); q=.5 if blur else 1
    for x,y,r,v,p,a in SNOW[i]:
        yy=(y*(H+80)+v*t)%(H+80)-40; xx=(x*(W+80)+wind*t+a*math.sin(t*1.1+p))%(W+80)-40; cv2.circle(m,(int(xx*q*16),int(yy*q*16)),int(r*q*16),255,-1,cv2.LINE_AA,4)
    if blur: m=cv2.resize(cv2.GaussianBlur(m,(0,0),blur),(W,H))
    a=m[...,None].astype('f')*(op/255); f*=1-a; f+=a*np.array((1.0,.97,.93),'f')
yy,xx=np.mgrid[0:H,0:W].astype('f'); VIG=(1-.20*np.clip(((xx-540)/760)**2+((yy-960)/1250)**2-.25,0,1))[...,None]
cs=np.exp(-(((xx[1040:1200,380:700]-541)/92)**2+((yy[1040:1200,380:700]-1122)/15)**2))[...,None]
DITH=rng.uniform(-.5,.5,(H,W,1)).astype('f')
x=np.linspace(0,1,8193); LUT=(np.where(x<.0031308,x*12.92,1.055*x**(1/2.4)-.055)*255).astype('f')
def tone(f):
    np.maximum(f,0,out=f); m=f.max(2,keepdims=True); k=np.where(m>.62,(.62+.38*(1-np.exp(-(m-.62)/.38)))/np.maximum(m,1e-6),1); g=f*k
    ov=np.clip((m-1.1)*.22,0,.6); g+=(k*m-g)*ov           # hot cores drift to white
    return np.clip(LUT[(np.clip(g,0,1)*8192).astype('i4')]+DITH,0,255).astype('u1')
holds=[n for n in NOTES if n['dur']]
def caption(t):
    if t>47.75: return 4,47.75
    for n in holds:
        if n['t']<=t<n['t']+n['dur']+.07: return 2,n['t']
    if t<2.06: return 0,-1
    if 13.55<=t<15.35: return 3,13.55
    return 1,-1
def frame(t):
    f=base.copy(); beat=(t-BP)/BEAT; bp=beat%1
    for i in range(4):
        on=1 if (int(math.floor(beat))+i)%2==0 else 0; f+=tw[i]*(.35+(1.05*math.exp(-bp*2.2) if on else .15))
    E={k:env(k,t) for k in'LR'}
    for k in'LR':
        c,l,q=E[k]
        if l>.01: f+=hit[k]*COL[q]*(l*1.5)
    snow(f,0,t,.85)
    for i,p in enumerate(ch['progress']):
        on=t>=p; s=1+(.9*math.exp(-(t-p)/.12) if on and p>0 else 0); over(f,dots[int(on)],541+(i-2)*30.5-20,490,sc=min(s,1.6))
        if on and p>0 and t-p<1: glow(f,541+(i-2)*30.5,510,60,lin('ffcf3a'),.9*math.exp(-(t-p)/.25))
    # notes, clipped behind the pads
    for n in NOTES:
        yc=PAD_Y-V*(n['t']-t); k=n['lane']; du=n['dur']
        if yc<LT+30 or yc-V*du>PAD_Y+60: continue
        op=ease((yc-LT-30)/40); pk='P' if n['kind'][0]=='p' else k
        if du:
            top=yc-du*V; top=max(top,LT+12); tr=trail[pk]
            over(f,tr[:max(2,int(min(520,yc-top+18)))],CX[k]-70,top-18,op*(1 if t<n['t'] else 1),(LT,PAD_Y+4))
            if t>=n['t']: glow(f,CX[k],PAD_Y-20,150,COL[pk],.5)
        if yc<PAD_Y+60:
            near=ease(1-(PAD_Y-yc)/220); glow(f,CX[k],yc,150,COL[pk],.10+.22*near); over(f,note[k,n['kind']],CX[k]-150,yc-52,op,(LT,PAD_Y+4))
    # pads
    for k in'LR':
        c,l,q=E[k]; x0=0 if k=='L' else 440; a=min(1,l); s=pads['off'][:,x0:x0+440]
        if a>.01: s=s*(1-a)+pads['pink' if q=='P' else 'on'][:,x0:x0+440]*a
        over(f,s,100+x0,980+3*min(1,E[k][0]))
        if l>.01: glow(f,CX[k],1050,260,COL[q],.42*l)
    # shards bursting from the pad
    for n in NOTES:
        dt=t-n['t']
        if 0<=dt<.55:
            k=n['lane']; pk='P' if n['kind'][0]=='p' else k; r=np.random.default_rng(int(n['t']*1000)+(k=='R'))
            for j in range(9):
                vx,vy,sz=r.uniform(-330,330),r.uniform(-620,-260),r.uniform(.12,.3); over(f,spark[pk],CX[k]+vx*dt+r.uniform(-90,90)-40,PAD_Y+vy*dt+1100*dt*dt-40,1-ease(dt/.55),None,sz*(1-dt*.8))
    # snowman (2-beat dance loop)
    ph=(beat%2)/2*NS; i=int(ph)%NS; b=abs(math.sin(math.pi*beat)); f[1040:1200,380:700]*=1-cs*(.5-.2*b); s=sm[i]
    if max(E['L'][1],E['R'][1])>.01:
        s=s.copy(); j=(round(i/4)*4)%NS
        for k in'LR':
            if E[k][1]>.01: s[...,:3]+=np.minimum(smh[j,k][...,:3],s[...,3:]*3)*COL[E[k][2]]*(E[k][1]*1.3)*(s[...,3:]>0)
    over(f,s,400,690)
    # feet
    for k in'LR':
        c,l,q=E[k]; u=min(NF-1,max(0,c*(NF-1))); i=int(round(u)); dy=7*c+1.6*math.sin(math.pi*beat+(k=='R')); X0=FX[k]
        sh=fsh[k,i]; x0=X0-60+10; a,bb=max(0,x0),min(W,x0+sh.shape[1]); f[1078:1920,a:bb]*=sh[:842,a-x0:bb-x0]
        s=foot[k,i]
        if l>.01: s=s.copy(); s[...,:3]+=fhit[k,i][...,:3]*COL[q]*(l*1.6)
        over(f,np.pad(s,((0,10),(0,0),(0,0)),mode='edge'),X0,1120+max(0,dy))
    # star arcs over the toes
    for n in NOTES:
        dt=t-n['t']; k=n['lane']; du=n['dur']
        if 0<=dt<du+.38:
            pk='P' if n['kind'][0]=='p' else k; fade=1-ease((dt-du-.05)/.33); r=1-math.exp(-dt/.05); cx=(290 if k=='L' else 792); 
            for j,a in enumerate(np.linspace(-8,188,8)):
                a=math.radians(a); ra=(118+75*r+28*dt); sc=(.62 if j%2 else .42)*(.4+.6*r)*(1+.18*math.sin(t*22+j*2) if du else 1); x=cx+ra*1.0*math.cos(a); y=1262-ra*.93*math.sin(a)
                over(f,spark[pk],x-40,y-40,fade,None,sc)
            glow(f,cx,1190,260,COL[pk],.16*fade)
    snow(f,1,t,.92)
    ci,ct=caption(t); over(f,caps[ci],140,1670,1,None,1+(.07*math.exp(-(t-ct)/.07) if ct>=0 else 0))
    for i,(s,a) in enumerate(ch['countdown'][:-1]):
        e=ch['countdown'][i+1][1]
        if a<=t<e:
            q=(1+.22*math.exp(-(t-a)/.06)) if a else 1; out=ease((t-e+.1)/.1) if i==4 else 0; over(f,cds[i],252,508,1-out,None,q*(1+.15*out))
    snow(f,2,t,.42,3.2)
    # bloom
    sm4=cv2.resize(f,(W//4,H//4),interpolation=cv2.INTER_AREA); br=np.clip(sm4-.85,0,2.5); g=cv2.GaussianBlur(br,(0,0),4)*.5+cv2.GaussianBlur(br,(0,0),14)*.45; f+=cv2.resize(g,(W,H))
    f*=VIG; pk=max((E[k][1] for k in'LR' if E[k][2]=='P'),default=0); im=tone(f)
    if pk>.02: z=1+.012*min(1,pk); im=cv2.warpAffine(im,np.float32([[z,0,540*(1-z)],[0,z,1050*(1-z)]]),(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    return im
if __name__=='__main__':
    if sys.argv[3]=='--at':
        cv2.imwrite(sys.argv[2],np.hstack([frame(float(x)) for x in sys.argv[4:]])); sys.exit()
    a,b=int(sys.argv[3]),int(sys.argv[4])
    p=subprocess.Popen(f'ffmpeg -v error -y -f rawvideo -pix_fmt bgr24 -s {W}x{H} -r {FPS} -i - -vf scale=out_color_matrix=bt709:out_range=tv -c:v libx264 -threads 2 -preset medium -crf 17 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 {sys.argv[2]}'.split(),stdin=subprocess.PIPE)
    for i in range(a,b): p.stdin.write(frame(i/FPS).tobytes())
    p.stdin.close(); sys.exit(p.wait())
