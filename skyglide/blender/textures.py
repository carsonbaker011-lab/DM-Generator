"""Procedural PBR texture sets: albedo (rgb) + roughness (a) and normal (rg) + height (b)."""
from common import *
N=1024
def put(name, alb, rough, h, ns):
    # RGB only (alpha can be premultiplied by browsers): n = normal.x, normal.y, roughness
    nn=normal_from_height(h,ns)
    save_webp(np.clip(alb,0,1),f'tex/{name}_a.webp',86); save_webp(np.stack([nn[...,0]*.5+.5,nn[...,1]*.5+.5,rough],-1),f'tex/{name}_n.webp',90)
y,x=np.mgrid[0:N,0:N]/N
def wood(name,c,seed):
    g=fft_noise(N,2.2,seed,2,None,(1,14)); fib=fft_noise(N,.9,seed+1,8,None,(1,30)); 
    ring=np.sin((x*14+g*.35)*2*np.pi)*.5+.5; crack=sstep(1.6,2.6,fib)
    t=n01(ring*.35+fib*.16+g*.2); a=ramp(t,[(0,np.array(c)*.45),(.5,np.array(c)),(1,np.array(c)*1.35)])*(1-crack[...,None]*.5)
    put(name,a,np.clip(.62+.16*fib*.4+crack*.2,0,1),t*.5-crack*.6+fib*.12,5)
def stone():
    d,i=worley(N,5,3); e=d[...,1]-d[...,0]; w=fft_noise(N,1.7,4); fine=fft_noise(N,.9,5,16)
    joint=1-sstep(.03,.12,e+w*.012); tone=np.random.default_rng(1).random(99)[i[...,0]]
    base=.36+.12*(tone-.5)+w*.03+fine*.03; a=np.stack([base*1.02,base,base*.95],-1); moss=sstep(.2,1.4,w)*.55+joint*.5
    a=lerp(a,np.array([.17,.22,.09])*(1+.25*fine[...,None]),np.clip(moss,0,1)[...,None]*.7); a*=1-.4*joint[...,None]
    put('stone',a,np.clip(.85-.05*fine,0,1),-joint*1.4+w*.12+fine*.13+tone*.25,4)
def rock():
    w=fft_noise(N,2.1,11,1,None,(1,2.2)); f=fft_noise(N,1.2,12,10); r=1-np.abs(fft_noise(N,1.9,13,3)); d,_=worley(N,9,14); c=sstep(.0,.16,d[...,1]-d[...,0]+f*.02)
    h=w*.5+r*.4+f*.12+c*.35; t=n01(h); a=ramp(t,[(0,(.10,.095,.09)),(.45,(.30,.285,.265)),(1,(.52,.50,.47))])*(1+.09*f[...,None]); put('rock',a,.9-.1*t,h,7)
def grass():
    f=fft_noise(N,.55,21,24); m=fft_noise(N,1.8,22,2); s=fft_noise(N,.8,23,20,None,(1,3)); t=n01(f*.6+s*.5+m*.3)
    a=ramp(t,[(0,(.045,.07,.018)),(.5,(.13,.20,.045)),(1,(.30,.37,.11))]); br=sstep(.6,1.8,m)[...,None]; a=lerp(a,a[...,[0,0,0]]*np.array([1.7,1.35,.7]),br*.45)
    put('grass',a,.93-.08*t,f*.5+s*.6+m*.2,3.2)
def petals():
    # fallen blossom carpet
    r=np.random.default_rng(5); f=fft_noise(N,.7,31,20); g=ramp(n01(f),[(0,(.07,.09,.03)),(1,(.22,.24,.10))]); h=f*.2
    m=fft_noise(N,1.8,32,2)
    for _ in range(9500):
        cx,cy=r.integers(0,N,2)
        if m[cy,cx]<r.normal(-.5,.6): continue
        L=r.uniform(6,10); W=L*.62; a=r.uniform(0,6.28); R=11; yy,xx=np.mgrid[-R:R+1,-R:R+1]; u=xx*np.cos(a)+yy*np.sin(a); v=-xx*np.sin(a)+yy*np.cos(a)
        k=((u/L)**2+(v/W)**2<1)&~((u>L*.6)&(np.abs(v)<(u-L*.6)*.8)); Y=(cy+yy)%N; X=(cx+xx)%N
        c=np.array([.93,.70,.76])*r.uniform(.75,1.05)+np.array([0,r.uniform(0,.1),r.uniform(0,.08)]); sh=(.85+.25*u/L)[...,None]
        g[Y[k],X[k]]=(c*sh)[k]; h[Y[k],X[k]]=h[Y,X][k]*.3+1+.4*(v/W)[k]**2
    put('petals',g,np.full((N,N),.8),h,1.2)
def sand():
    f=fft_noise(N,.3,41,60); w=fft_noise(N,2,42,1); rp=np.sin((y*22+w*.55)*2*np.pi)*.5+.5; t=n01(f*.5+rp*.8+w*.2)
    put('sand',ramp(t,[(0,(.60,.50,.36)),(1,(.86,.78,.63))]),.95-.05*t,rp*.8+f*.14+w*.3,3)
def tile():
    # clay kawara: courses every 1/4 of the tile in v
    c=(y*4)%1; f=fft_noise(N,1.2,51,6); m=fft_noise(N,2,52); u=(x*4)%1
    lip=sstep(.0,.05,c); base=.115+.035*m*.6+.02*f; a=np.stack([base*.98,base*1.03,base*1.12],-1)*(.45+.55*lip[...,None]); mo=sstep(1.0,2.2,m)[...,None]
    a=lerp(a,np.array([.14,.17,.08])*(1+.2*f[...,None]),mo*.6); put('tile',a,np.clip(.42+.08*f+mo[...,0]*.3,0,1),(1-c)*1.2+f*.05,14)
def plaster():
    f=fft_noise(N,1.5,61); g=fft_noise(N,.8,62,20); b=.80+.035*f+.015*g; put('plaster',np.stack([b,b*.965,b*.89],-1),np.clip(.88+.03*g,0,1),f*.15+g*.1,2)
def bark():
    f=fft_noise(N,1.6,71,2,None,(3.2,1)); g=fft_noise(N,.9,72,10,None,(2,1)); l=sstep(.9,1.8,fft_noise(N,1.6,73,3,None,(5,.8))); t=n01(f*.7+g*.35)
    a=ramp(t,[(0,(.055,.040,.036)),(.6,(.19,.145,.125)),(1,(.34,.285,.25))]); a=lerp(a,np.array([.42,.35,.30]),l[...,None]*.5); put('bark',a,.9-.12*l,f*.7+g*.3-l*.4,5)
def canvas():
    wv=np.sin(x*2*np.pi*256)*np.sin(y*2*np.pi*256); f=fft_noise(N,2,81); b=.95+.025*f+.01*wv; put('canvas',np.stack([b]*3,-1),np.clip(.55+.05*f,0,1),wv*.05+f*.1,2)
def straw():
    s=fft_noise(N,.7,91,10,None,(1,26)); c=(y*3)%1; t=n01(s); a=ramp(t,[(0,(.20,.14,.07)),(1,(.62,.50,.29))])*(.55+.45*sstep(0,.25,c))[...,None]; put('straw',a,np.full((N,N),.95),s*.6+(1-c)*1.5,5)
def noise():
    # tiling helper: r low-frequency, g mid, b fine
    save_webp(np.stack([n01(fft_noise(512,2.2,101)),n01(fft_noise(512,1.6,102,4)),n01(fft_noise(512,1,103,16))],-1),'tex/noise.webp',95)
    h=fft_noise(512,2.6,104,3,60)+.5*fft_noise(512,1.8,105,8,90); nn=normal_from_height(h,3.0); save_webp(nn*.5+.5,'tex/water_n.webp',95)
wood('wood',(.23,.13,.075),1); wood('redwood',(.52,.085,.04),7); stone(); rock(); grass(); petals(); sand(); tile(); plaster(); bark(); canvas(); straw(); noise()
if __name__=='__main__':
    from PIL import Image
    names=['wood','redwood','stone','rock','grass','petals','sand','tile','plaster','bark','canvas','straw']; S=Image.new('RGB',(4*384,3*384))
    for i,n in enumerate(names): S.paste(Image.open(f'{OUT}/tex/{n}_a.webp').convert('RGB').resize((384,384)),((i%4)*384,i//4*384))
    S.save(TMP+'/tex.png')
