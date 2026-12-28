"""Worlds: heightmaps with erosion, baked sun shadow/AO, vegetation scatter, prop and city layout."""
from common import *
import json, gzip
from scipy.ndimage import gaussian_filter, map_coordinates, zoom, distance_transform_edt
which=sys.argv[1]; S=8192.; N=2048; C=S/N
ax=(np.arange(N)+.5)*C-S/2; X,Z=np.meshgrid(ax,ax)              # row = z, col = x
rg=np.random.default_rng({'forest':1,'island':2,'city':3}[which])
def nz(b,sd,lo=1,hi=None): return fft_noise(N,b,sd,lo,hi)
def erode(h,cell,drops=70000,batches=6,life=56,seed=0):
    r=np.random.default_rng(seed); n=h.shape[0]; h=h.astype(np.float64).copy(); 
    for _ in range(batches):
        p=r.random((drops,2))*(n-3)+1; d=np.zeros((drops,2)); w=np.ones(drops); sp=np.ones(drops); sd=np.zeros(drops)
        gy,gx=np.gradient(h)
        for _ in range(life):
            i=p.astype(int); f=p-i; a,b=i[:,0],i[:,1]; g=np.stack([gy[a,b],gx[a,b]],1); d=d*.35-g*.65/(cell*.5); L=np.linalg.norm(d,axis=1)+1e-6; d=d/L[:,None]
            q=np.clip(p+d,1,n-3); j=q.astype(int); dh=h[j[:,0],j[:,1]]-h[a,b]; cap=np.maximum(-dh,.02*cell)*sp*w*1.6; dep=np.where(dh>0,np.minimum(dh,sd),np.where(sd>cap,(sd-cap)*.25,0)); ero=np.where((dh<=0)&(sd<=cap),np.minimum((cap-sd)*.22,-dh),0)
            h+=np.clip(np.bincount(a*n+b,dep-ero,n*n).reshape(n,n),-.5,.5); sd=sd+ero-dep; sp=np.sqrt(np.clip(sp*sp-dh*.12/cell*4,.05,9)); w*=.975; p=q
        h=gaussian_filter(h,.55)
    return h
def bake(h,el,trees=None):
    gz,gx=np.gradient(h,C); n=np.stack([-gx,np.ones_like(h),-gz],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    ao=np.ones_like(h)
    for s,k in((3,.10),(10,.035),(40,.010)): ao*=np.clip(1-np.maximum(gaussian_filter(h,s)-h,0)*k,.35,1)
    sh=np.zeros_like(h); t=math.tan(math.radians(el))*C; cur=h[0].copy()          # sun is toward -z (row 0)
    for r in range(1,N): cur=np.maximum(cur-t,h[r]); sh[r]=np.clip((cur-h[r])/2.5,0,1)
    return n,ao,1-gaussian_filter(sh,1.2)
def pack_h(h,name):
    lo,hi=h.min()-1,h.max()+1; q=(np.round((h-lo)/(hi-lo)*16383)*4).astype(np.int32); d=q.copy(); d[:,1:]-=q[:,:-1]; d[1:,0]-=q[:-1,0]; d=(d&0xffff).astype(np.uint16); b=np.concatenate([(d&255).astype(np.uint8).ravel(),(d>>8).astype(np.uint8).ravel()]).tobytes()
    p=f'{OUT}/world'; os.makedirs(p,exist_ok=True); open(f'{p}/{name}_h.gz.bin','wb').write(gzip.compress(b,9)); return [float(lo),float(hi)]
def at(h,x,z):
    r=map_coordinates(h,[np.atleast_1d((np.asarray(z,float)+S/2)/C-.5),np.atleast_1d((np.asarray(x,float)+S/2)/C-.5)],order=1,mode='nearest'); return float(r[0]) if np.ndim(x)==0 else r
def flat(h,x,z,r,y,f=1.8): k=sstep(r*f,r,np.hypot(X-x,Z-z)); return lerp(h,y,k)
def scatter(sp,jit=.9):
    n=int(S/sp); g=(np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2)+.5+(rg.random((n*n,2))-.5)*jit)*sp-S/2; return g[:,0],g[:,1]
def write_trees(T,name):
    # x,z:u16 y:f32 scale,rot,type,tint:u8, sorted into 128 m cells
    x,z,y,s,t=T; ci=((z+S/2)//128).astype(int)*64+((x+S/2)//128).astype(int); o=np.argsort(ci,kind='stable'); x,z,y,s,t=x[o],z[o],y[o],s[o],t[o]; n=len(x)
    b=((x+S/2)/S*65535).astype('<u2').tobytes()+((z+S/2)/S*65535).astype('<u2').tobytes()+y.astype('<f4').tobytes()+np.clip(s*100,0,255).astype(np.uint8).tobytes()+rg.integers(0,256,n).astype(np.uint8).tobytes()+t.astype(np.uint8).tobytes()+rg.integers(0,256,n).astype(np.uint8).tobytes()
    open(f'{OUT}/world/{name}_t.gz.bin','wb').write(gzip.compress(b,9)); print('trees',n,np.bincount(t.astype(int))); return n
def cover(x,z,s,r=5.):
    im=np.zeros((N,N)); np.add.at(im,(np.clip(((z+S/2)/C).astype(int),0,N-1),np.clip(((x+S/2)/C).astype(int),0,N-1)),s*s*r*r*3.1/(C*C)); return im
def shot(rgb,name): 
    from PIL import Image
    Image.fromarray((np.clip(rgb,0,1)*255).astype(np.uint8)).resize((1024,1024)).save(f'{TMP}/map_{name}.png')
J=dict(size=S,n=N,props=[])
def prop(n,x,z,y=None,ry=0,s=1): J['props'].append(dict(n=n,x=float(x),y=float(at(h,x,z) if y is None else y),z=float(z),ry=float(ry),s=float(s)))

if which=='forest':
    EL=15; rx=lambda z:620*np.sin(z/1150+.5)+260*np.sin(z/520)-330; dr=np.abs(X-rx(Z)+60*nz(2,1)*.4)*.88; w=34+16*nz(2,2,2,8)*.5
    lake=np.hypot((X)/1.25,(Z)/1.0)+34*nz(2,3,3,40); dw=np.minimum(dr-w,lake-330); dw=np.where((dr-w<200)&(lake-330<200),-np.log(np.exp(-(dr-w)/30)+np.exp(-(lake-330)/30))*30,dw)
    rid=1-np.abs(nz(2.3,4,1,60)); m=sstep(180,2300,dw); hills=gaussian_filter(nz(2.4,5,2,50),2)
    h=np.where(dw>0,np.minimum(dw*.075,7)+sstep(60,900,dw)*42*(1+.55*hills),0)+m*(330+260*rid+190*nz(2.2,6,1,40))*1.0+sstep(1500,3800,np.hypot(X,Z))*260*m
    h=np.maximum(h,dw.clip(0)*.05); hs=zoom(h,.5,order=1); hs=erode(hs,C*2,seed=1); h=lerp(h,zoom(hs,2,order=1),sstep(20,160,dw)); h+=nz(1.6,7,20)*.35*sstep(5,60,dw)+rid*9*m*nz(1.9,8,8)
    bed=-np.minimum(-dw.clip(max=0)*.085,3.4)-.45*sstep(0,-30,dw)+nz(1.8,9,8)*.18*sstep(0,-20,dw); h=np.where(dw<=0,bed,h+.02)
    # lake islands and terraces for the buildings
    for x,z,r,y in((95,-70,34,1.5),(-150,120,20,1.2)): h=np.maximum(h,(y+1.4)-((np.hypot(X-x,Z-z)/r)**2)*2.6+nz(1.8,12,10)*.25)
    HALL=(560,-20); PAG=(-470,-330); h=flat(h,*HALL,58,15.0,2.1); h=flat(h,PAG[0],PAG[1],30,58.,3.6); h=flat(h,455,-20,14,9.5,2.2); h=np.maximum(h,np.minimum(h,h))
    EV=[(x,z) for x,z in((-900,-1700),(1100,1500),(-1500,900),(1500,-1300))]
    for x,z in EV: h=flat(h,x,z,24,float(at(h,x,z))+4,2.4)
    n,ao,sh=bake(h,EL); slope=1-n[...,1]
    fld=nz(2,20,3,40); 
    # path: gate -> hall -> shore
    path=np.zeros_like(h)
    def road(p,w=2.6):
        global path
        p=np.array(p,float); t=np.concatenate([np.linspace(a,b,60) for a,b in zip(p[:-1],p[1:])]); t[:,0]=gaussian_filter(t[:,0],8,mode='nearest'); t[:,1]=gaussian_filter(t[:,1],8,mode='nearest')
        im=np.ones((N,N),bool); im[((t[:,1]+S/2)/C).astype(int),((t[:,0]+S/2)/C).astype(int)]=False; d=distance_transform_edt(im)*C; path=np.maximum(path,sstep(w+3.5,w,d)); return t
    P1=road([(560,-20),(500,-20),(455,-20),(424,-25),(300,-62),(125,-70)]); P2=road([(500,-10),(470,90),(330,240),(80,372),(-200,360),(-420,180),(-455,-60),(-430,-230),(-470,-300)]); P3=road([(560,30),(640,230),(820,420),(1000,900),(1100,1460)])
    L=[]
    for P in(P1,P2,P3): 
        for q in P[5::9]:
            for s in(-1,1):
                x,z=q+np.array([s*3.4,s*2.4]); 
                if at(h,x,z)>.6: L.append((x,z))
    # scatter
    A=[scatter(12.2),scatter(17.)]; x=np.concatenate([a[0] for a in A]); z=np.concatenate([a[1] for a in A]); ic=np.concatenate([np.zeros(len(A[0][0])),np.ones(len(A[1][0]))]); y=at(h,x,z); r=np.hypot(x,z); d=at(dw,x,z); sl=at(slope,x,z); f=at(fld,x,z); rr0=r+at(nz(2,33,3,60),x,z)*260+rg.normal(0,170,len(x))
    k=(y>.9)&(sl<.30)&np.where(ic==0,rr0<1750,rr0>=1750)&(at(path,x,z)<.05)&(np.hypot(x-HALL[0],z-HALL[1])>30)&(np.hypot(x-PAG[0],z-PAG[1])>15)&(np.hypot(x-452,z+20)>12)&(f+rg.normal(0,.35,len(x))>-1.25)&(rg.random(len(x))<np.where(d<900,1,np.where(y<520,.8,0)*sstep(3600,1800,d)+.12))&(np.abs(x)<4000)&(np.abs(z)<4000)
    for ex,ez in EV: k&=np.hypot(x-ex,z-ez)>13
    x,z,y,d,f,r=[q[k] for q in(x,z,y,d,f,r)]; pc=np.clip(1.12-sstep(120,900,y*2.0+d*.35)*.95-.35*sstep(.4,1.4,f)*(d>120),.03,1); che=rg.random(len(x))<pc; t=np.where(che,rg.integers(0,2,len(x)),2); s=np.where(che,rg.uniform(.85,1.4,len(x)),rg.uniform(.75,1.35,len(x)))
    J['trees']=write_trees((x,z,y-.15,s,t),which); J['treeTypes']=['cherry0','cherry1','cedar0']
    pink=gaussian_filter(cover(x[che],z[che],s[che]),2.0); cov=gaussian_filter(cover(x,z,s),1.1); csh=np.roll(cov,int(5/math.tan(math.radians(EL))/C*.6),0); sh*=1-.72*np.clip(csh,0,1); ao*=1-.45*np.clip(cov,0,1)
    R=np.clip(pink*1.15,0,1); 
    prop('hall',*HALL,ry=-np.pi/2); prop('pagoda',*PAG,ry=.9); prop('gate',455,-20,ry=-np.pi/2); [prop('bridge',x,z,y=.3,ry=-np.radians(a),s=1.2) for x,z,a in((332,422,120),(266,398,150),(-364,-334,120))]; prop('torii',40,25,y=.6,ry=-1.2,s=1.7); prop('torii',418,-27,ry=-np.pi/2,s=1.15); prop('tea',95,-78,y=1.9,ry=2.6); prop('tea',-205,290,y=.9,ry=-2.4)
    for i in range(9): q=P1[150+i*7]; prop('torii',q[0],q[1],ry=-np.pi/2,s=.8) if at(h,*q)>.8 else None
    for q,ry in zip(EV,(0.3,2.,1.2,4.)): prop('pagoda',*q,ry=ry,s=.85)
    for q in L: prop('slantern',*q,ry=rg.uniform(0,3))
    for i in range(420):
        a=rg.uniform(0,6.28); q=np.array([np.cos(a)*1.25,np.sin(a)])*330*rg.uniform(.9,1.05); 
        if -1.6<at(h,*q)<1.4: prop(f'rock{i%2}',*q,y=float(at(h,*q))-.1,ry=rg.uniform(0,6),s=rg.uniform(.5,2.3))
    J.update(start=dict(x=-420,y=95,z=820,h=.50),sun=[0,math.sin(math.radians(EL)),-math.cos(math.radians(EL))],koi=[[150,-20,120,60],[60,-120,80,50],[-170,130,70,40]],intro=[[330,7,40],[95,6,-70]])
    G=path; col=lerp(np.stack([.2+0*h,.3+0*h,.12+0*h],-1),np.array([.95,.7,.78]),R[...,None]); col[h<0]=(.1,.3,.35)
elif which=='island':
    EL=38; r=np.hypot(X,Z); th=np.arctan2(Z,X); wob=nz(2.2,1,1,30); R0=1450+210*wob+160*np.cos(2*th+.6)
    d=r-R0; vx,vz=-150,250; rv=np.hypot(X-vx,Z-vz)+90*nz(2.2,2,2,40); cone=np.maximum(0,1-rv/1500)**1.75*760; cr=np.hypot(X-vx,Z-vz); cone=np.where(cr<190,np.minimum(cone,lerp(430,640,sstep(20,190,cr))),cone)
    rid=1-np.abs(nz(2.1,3,2,70)); sec=np.maximum(0,1-np.hypot(X-620,Z+520)/800)**1.6*330
    h=sstep(0,-260,d)*(14+20*np.clip(wob,-.6,2))+(cone+sec)*sstep(60,-420,d)+sstep(-120,-700,d)*rid*75; hs=erode(zoom(h,.5,order=1),C*2,batches=9,seed=2); h=lerp(h,zoom(hs,2,order=1),sstep(-90,-260,d))
    h=np.minimum(h,np.where(cr<330,lerp(545,680,sstep(40,190,cr))+14*rid,9e3))
    h=np.where(d>-60,np.minimum(h,(-d)*.045+.15),h); reef=2350+170*nz(2.1,5,2,20); lag=-1.2-4.6*sstep(0,320,d)*(1-.0)+1.3*nz(1.9,6,6)*sstep(20,200,d); rf=np.exp(-((r-reef)/95)**2)*5.0; out=-sstep(60,900,r-reef)*70
    h=np.where(d>0,np.maximum(np.minimum(lag+rf,-1.0+.35*nz(1.9,16,10)),-90)+out-0*d,h); h=np.where((d>0)&(d<60),lerp(.15-d*.045,h,sstep(0,60,d)),h)
    patch=nz(1.5,7,14); coral=sstep(.55,1.3,patch)*sstep(80,300,d)*sstep(300,0,r-reef); h+=coral*1.6*(h<-1.5)
    IS=[(-2150,-900,230,16),(-1500,-1950,170,10),(500,-2330,260,14),(2280,-450,200,11),(2050,1150,240,15),(-2300,700,150,8)]
    for x,z,q,y in IS: k=np.hypot((X-x)*1.0,(Z-z)*1.25)+26*nz(1.9,8,6); h=np.maximum(h,(1-(k/q)**2)*5.0-.6)
    LH=(-2900,-2300); k=np.hypot(X-LH[0],Z-LH[1])/210+.10*nz(1.9,9,5); h=np.maximum(h,np.where(k<1,38*sstep(1,.62,k)+7*nz(1.8,10,8)*.3*sstep(1,.8,k)-1,-90)); h=flat(h,*LH,16,41,1.8)
    B2=(3150,-2500); k=np.hypot(X-B2[0],Z-B2[1])/520+.13*nz(2.1,11,4); h=np.maximum(h,np.where(k<1,240*np.maximum(0,1-k)**1.4*(.6+.5*rid)+2,-90)); h+=nz(1.6,12,24)*.3*sstep(4,14,h)
    n,ao,sh=bake(h,EL); slope=1-n[...,1]; sand=sstep(4.6,2.6,h+nz(1.8,13,10)*.7); rockm=sstep(.16,.30,slope)*sstep(3,9,h)
    x1,z1=scatter(11.5); x2,z2=scatter(9.5); x=np.concatenate([x1,x2]); z=np.concatenate([z1,z2]); p=np.concatenate([np.zeros(len(x1)),np.ones(len(x2))]); y=at(h,x,z); sl=at(slope,x,z); f=at(nz(2,14,4,60),x,z)
    k=np.where(p==0,(y>5.5)&(sl<.43)&(f>-1.1)&(y<560),(y>1.5)&(y<7.5)&(rg.random(len(x))<.55)&(sl<.15)); k&=np.hypot(x-LH[0],z-LH[1])>22; x,z,y,p=x[k],z[k],y[k],p[k]; mix=(p==0)&(y<70)&(rg.random(len(x))<.28); t=np.where((p==1)|mix,rg.integers(0,2,len(x)),2); s=np.where(t<2,rg.uniform(.75,1.25,len(x)),rg.uniform(.6,1.15,len(x)))
    J['trees']=write_trees((x,z,y-.15,s,t),which); J['treeTypes']=['palm0','palm1','broad0']; cov=gaussian_filter(cover(x,z,s,4.5),1.1); ao*=1-.5*np.clip(cov,0,1); sh*=1-.55*np.clip(np.roll(cov,2,0),0,1)
    a0=.35
    for ring in range(2):
        for i in range(9):
            a=a0+i*.052+ring*.02; q=1.0; rr=1450+60*ring
            for _ in range(200):
                hx,hz=np.cos(a)*rr,np.sin(a)*rr
                if at(h,hx,hz)<-1.4: break
                rr+=8
            rr+=60+45*ring; prop('hut',np.cos(a)*rr,np.sin(a)*rr,y=0,ry=np.pi/2-a+np.pi if ring else np.pi/2-a+np.pi)
    prop('lighthouse',*LH,ry=1.)
    for x_,z_ in((1180,1300),(-1700,250)):
        a=math.atan2(z_,x_); rr=1000
        while at(h,np.cos(a)*rr,np.sin(a)*rr)>.7: rr+=4
        for j in range(3): prop('pier',np.cos(a)*(rr-4+j*20),np.sin(a)*(rr-4+j*20),y=0,ry=-a+np.pi/2+np.pi)
    for i in range(26):
        a=rg.uniform(0,6.28); rr=rg.uniform(1750,2900); q=(np.cos(a)*rr,np.sin(a)*rr); prop('boat',*q,y=0,ry=rg.uniform(0,6),s=rg.uniform(.9,1.6)) if at(h,*q)<-2.5 else None
    for i in range(700):
        a=rg.uniform(0,6.28); rr=rg.uniform(1200,1800) if i%2 else rg.uniform(170,240); c=(0,0) if i%2 else LH; q=(c[0]+np.cos(a)*rr,c[1]+np.sin(a)*rr)
        if -1.5<at(h,*q)<2.2 and at(nz(2,14,4,60),*q)>.3: prop(f'rock{i%2}',*q,ry=rg.uniform(0,6),s=rg.uniform(.8,3.6))
    J.update(start=dict(x=1750,y=110,z=2250,h=.62),sun=[0,math.sin(math.radians(EL)),-math.cos(math.radians(EL))],koi=[],intro=[]); R=sand; G=np.clip(coral*(h<-.8)+rockm*(h>0),0,1)
    col=lerp(np.stack([.12+0*h,.3+0*h,.08+0*h],-1),np.array([.9,.82,.62]),R[...,None]); col=lerp(col,np.array([.4,.37,.33]),(rockm*(h>0))[...,None]); u=h<0; col[u]=lerp(np.array([.02,.15,.35]),np.array([.25,.8,.8]),np.exp(h[u]/9)[...,None])
else:
    # ---------------- city ----------------
    PX,PZ=112.,86.; riv=lambda z:-620+420*np.sin(z/1700+.4)+120*np.sin(z/600); rw=95.; coast=lambda x:2650+160*np.sin(x/900)+70*np.sin(x/310)
    inw=np.minimum(np.abs(X-riv(Z))-rw,coast(X)-Z); isl=np.hypot((X-900)/1.5,(Z-3150))-230; inw=np.maximum(inw,-isl); h=lerp(-7.,3.,sstep(-3,3,inw)); wat=lambda x,z:max(min(abs(x-riv(z))-rw,coast(x)-z),-(math.hypot((x-900)/1.5,z-3150)-230))
    CC=[(250,-250,900,300),(-1700,700,520,170),(1900,-1500,600,200),(1500,1500,480,150),(-1900,-1900,500,140)]; parks=[(-150,980,4,4),(1050,-760,3,3),(-2300,-500,3,4)]
    B=[];lights=[];signs=[]; hv=lambda x,z:max(a*math.exp(-((x-cx)**2+(z-cz)**2)/(r*r)) for cx,cz,r,a in CC)
    def park(x,z): return any(abs(x-(round(px/PX)*PX))<PX*n/2 and abs(z-(round(pz/PZ)*PZ))<PZ*m/2 for px,pz,n,m in parks)
    T=(round(-150/PX)*PX,round(980/PZ)*PZ); rwid=lambda i:14. if i%4==0 else 8.
    def tower(x,z,w,d,H):
        """grammar: lot -> podium? -> setbacks -> crown -> roof gear"""
        st=int(rg.integers(0,6)); sd=rg.random(); y=3.; lim=float(rg.random())
        def box(x,z,y,w,d,hh,s=None): B.append((x,y,z,w,hh,d,st if s is None else s,sd))
        if H>70 and rg.random()<.75: p=rg.uniform(12,24); box(x,z,y,w,d,p); y+=p; w*=rg.uniform(.68,.86); d*=rg.uniform(.68,.86); H-=p
        k=1 if H<60 else int(rg.integers(1,4)); 
        for i in range(k):
            hh=H/k*(rg.uniform(.85,1.15) if k>1 else 1); box(x,z,y,w,d,hh); y+=hh
            if i<k-1: w*=rg.uniform(.72,.92); d*=rg.uniform(.72,.92)
        box(x,z,y,w*1.0,d*1.0,1.0,8)
        for _ in range(rg.integers(1,4)): a,b=rg.uniform(.12,.3)*w,rg.uniform(.12,.3)*d; box(x+rg.uniform(-.28,.28)*w,z+rg.uniform(-.28,.28)*d,y,a,b,rg.uniform(2,5),8)
        if y>150 and rg.random()<.65: hh=rg.uniform(14,46); box(x,z,y,1.0,1.0,hh,8); lights.append((x,y+hh,z,0)); 
        elif y>90: lights.append((x+w*.45,y+1.5,z+d*.45,0))
        if H>50 and rg.random()<.30: signs.append((x,y-3.5,z+d/2+.3,min(w*.8,22),4.5,0,float(rg.random()),1))
        return y
    ni,nj=int(S/PX/2),int(S/PZ/2)
    for i in range(-ni,ni):
        for j in range(-nj,nj):
            x0,x1=i*PX+rwid(i)+3.5,(i+1)*PX-rwid(i+1)-3.5; z0,z1=j*PZ+rwid(j)+3.5,(j+1)*PZ-rwid(j+1)-3.5; cx,cz=(x0+x1)/2,(z0+z1)/2
            if min(wat(x0,z0),wat(x1,z0),wat(x0,z1),wat(x1,z1),wat(cx,cz))<12 or park(cx,cz) or abs(cx)>4050 or abs(cz)>4050: continue
            if (cx-900)**2/2.25+(cz-3150)**2<240**2: continue
            D=hv(cx,cz); nx=int(rg.choice([1,2,2,3])) if D<110 else int(rg.choice([1,1,2])); nz_=int(rg.choice([1,2,2])) if D<110 else 1
            for a in range(nx):
                for b in range(nz_):
                    if rg.random()<.05: continue
                    w,d=(x1-x0)/nx,(z1-z0)/nz_; x,z=x0+(a+.5)*w,z0+(b+.5)*d; base=rg.lognormal(2.95,.42); H=max(9,base+D*rg.beta(2.2,1.7)*1.05); top=tower(x,z,(w-4)*rg.uniform(.86,1),(d-4)*rg.uniform(.86,1),H)
                    if D>45 and rg.random()<.55:
                        f=int(rg.integers(0,4)); yy=rg.uniform(9,26); hh=rg.uniform(6,16); 
                        if yy+hh<top: ww=(w-4)*.5 if f<2 else (d-4)*.5; signs.append((x+(ww+.6)*(1 if f==0 else -1 if f==1 else 0),yy,z+(ww+.6)*(1 if f==2 else -1 if f==3 else 0),rg.uniform(3,9),hh,[1,3,0,2][f],float(rg.random()),0))
    # roads cut at water unless they are avenues (which get a bridge)
    seg=[]
    def runs(f,lo,hi,maj):
        t=np.arange(lo,hi,12.); ok=np.array([f(q)>4 for q in t]); 
        if maj: ok=np.array([ok[max(0,i-30):i+1].any() and ok[i:i+30].any() for i in range(len(t))])
        o=[];s0=None
        for q,k in zip(t,ok):
            if k and s0 is None: s0=q
            if not k and s0 is not None: o.append((s0,q)); s0=None
        if s0 is not None:o.append((s0,hi))
        return [(a,b) for a,b in o if b-a>60]
    for i in range(-ni,ni+1):
        for a,b in runs(lambda q:wat(i*PX,q),-4000,4000,False): seg.append((1,i*PX,a,b,rwid(i)))
    for j in range(-nj,nj+1):
        maj=j%4==0
        for a,b in runs(lambda q:wat(q,j*PZ),-4000,4000,maj): 
            seg.append((0,j*PZ,a,b,rwid(j)))
            if maj:
                for q in np.arange(a,b,12.):
                    if wat(q,j*PZ)<8: B.append((q,1.2,j*PZ,12.2,1.85,2*rwid(j)+3,9,0)); 
                    if wat(q,j*PZ)<-4 and int(q/12)%4==0: B.append((q,-7,j*PZ,3,8.4,2*rwid(j),8,0)); lights.append((q,9.5,j*PZ-rwid(j)-1,1)); lights.append((q,9.5,j*PZ+rwid(j)+1,1))
    # park trees
    x,z=scatter(9.); k=np.array([park(a,b) and wat(a,b)>8 and math.hypot(a-T[0],b-T[1])>75 for a,b in zip(x,z)])&(rg.random(len(x))<.6); k|=((x-900)**2/2.25+(z-3150)**2<200**2)&(rg.random(len(x))<.45)&(np.hypot(x-900,z-3150)>70); x,z=x[k],z[k]; J['trees']=write_trees((x,z,np.full(len(x),2.9),rg.uniform(.55,.95,len(x)),np.zeros(len(x))),which); J['treeTypes']=['broad0']
    def road_mask():
        m=np.zeros((N,N))
        for ax_,c0,a,b,w in seg:
            if ax_: m[np.ix_(np.abs(ax-0)<9e9,np.abs(ax-c0)<w)]=np.maximum(m[np.ix_(np.abs(ax-0)<9e9,np.abs(ax-c0)<w)],((ax>a)&(ax<b))[:,None])
            else: m[np.ix_(np.abs(ax-c0)<w,np.abs(ax-0)<9e9)]=np.maximum(m[np.ix_(np.abs(ax-c0)<w,np.abs(ax-0)<9e9)],((ax>a)&(ax<b))[None])
        return m
    rm=road_mask(); pk=np.array([[1.0*park(a,b) for a in ax[::8]] for b in ax[::8]]); pk=np.repeat(np.repeat(pk,8,0),8,1); n,ao,sh=bake(h,50)
    dens=np.zeros((N,N)); [np.add.at(dens,(np.clip(int((b[2]+S/2)/C),0,N-1),np.clip(int((b[0]+S/2)/C),0,N-1)),b[3]*b[5]*min(b[4],80)/800) for b in B if b[6]<8]; glow=gaussian_filter(dens,14); glow=np.clip(glow/np.percentile(glow,99),0,1)
    R=rm; G=pk; sh=glow
    Bn=np.array(B,np.float32); open(f'{OUT}/world/city_b.gz.bin','wb').write(gzip.compress(Bn.T.astype('<f4').tobytes(),9)); print('boxes',len(B),'signs',len(signs),'lights',len(lights),'seg',len(seg),'max h',Bn[:,1].max())
    J.update(boxes=len(B),signs=[[round(float(q),2) for q in s] for s in signs],lights=[[round(float(q),1) for q in s] for s in lights],seg=[[int(s[0])]+[round(float(q),1) for q in s[1:]] for s in seg],grid=[PX,PZ],start=dict(x=-250,y=150,z=3050,h=-.12),sun=[.5316,.6591,-.5316],koi=[],intro=[])
    prop('tower',*T,y=3); prop('wheel',900,3150,y=3,ry=.25); zz=1330.; j4=round(zz/(PZ*4))*PZ*4; bx=float(riv(np.array(-2100.))); prop('susp',bx,round(-2100/(PZ*4))*PZ*4,y=3)
    col=np.stack([rm*.8,rm*.6+pk*.4,glow],-1); col[h<0]=(.05,.1,.3)
J['h']=pack_h(h,which)
# integer sRGB data textures (no alpha, no colour profile)
save_webp(np.stack([n[...,0]*.5+.5,n[...,2]*.5+.5,ao],-1),f'world/{which}_n.webp',92); save_webp(np.stack([R,G,sh],-1),f'world/{which}_m.webp',90)
imp={}
for t in J['treeTypes']: imp[t]=json.load(open(f'{TMP}/imp_{t}.json'))
J['imp']=imp; json.dump(J,open(f'{OUT}/world/{which}.json','w'),separators=(',',':')); print(which,'h',h.min(),h.max(),'props',len(J['props'])); shot(col*(.35+.65*np.clip(n@np.array([-.5,.7,-.5]),0,1))[...,None]*1.2,which)
