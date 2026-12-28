"""Shape grammar: a plain box (footprint, height, storeys) is rewritten step by step into podium, column bays,
walls, brackets, rafters and curved tiled roofs. Plus torii, bridge, lanterns, koi."""
from common import *
np.random.seed(3)
def roof(mb, hw, hd, z, rise, over, ridge, lift=.55, tiles=True, mat='tile'):
    """Irimoya/hip roof: hw,hd = half wall size, over = eave overhang, ridge = half ridge length."""
    ex,ey=hw+over,hd+over; rows=11
    prof=lambda v:(1-v)**1.55*rise            # concave Japanese curve
    for side in range(4):
        L,D=(ex,ey) if side%2==0 else (ey,ex); top=(ridge if side%2==0 else 0.0); dtop=0.0 if side%2==0 else (ex-(ex-ridge)); 
        run=(D-dtop); n=int(2*L/.30); per=4; U=np.linspace(-1,1,n*per+1); P=np.zeros((rows,len(U),3))
        for i,v in enumerate(np.linspace(0,1,rows)):
            half=lerp(top,L,v); out=dtop+run*v; X=np.clip(U*L,-half,half); cu=np.abs(X)/L
            h=prof(v)+lift*(cu**5)*v**2+ (0.0)
            cor=.045*np.abs(np.cos(U*n*np.pi*.5))**.6*(np.abs(U*L)<half)   # round cover tiles
            P[i]=np.stack([X,np.full_like(X,-out),z+h+cor],1)
        r=side*np.pi/2; c,s=math.cos(r),math.sin(r); Q=P.copy(); Q[...,0]=P[...,0]*c-P[...,1]*s; Q[...,1]=P[...,0]*s+P[...,1]*c
        uv=np.stack([np.broadcast_to(U*L/1.2,(rows,len(U))),np.broadcast_to((np.linspace(0,1,rows)*math.hypot(run,rise)/1.2)[:,None],(rows,len(U)))],2)
        mb.grid(Q,mat,uv,True)
        # eave edge + soffit
        e=Q[-1][::per]; lo=e-[0,0,.16]; inn=e*np.array([.72,.72,1]); inn[:,2]=z-.12
        mb.grid(np.stack([e,lo]),'tile',smooth=False); mb.grid(np.stack([lo,inn]),'wood',smooth=False)
        # rafters
        m=int(2*L/.55)
        for k in range(m):
            x=-L+(k+.5)*2*L/m; 
            if abs(x)>L-over*.55: continue
            y0,y1=D-over*1.0,D-.12; a=math.atan2(.35,y1-y0); cx,cy=x,-(y0+y1)/2; mb.box((cx*c-cy*s,cx*s+cy*c,z-.10),(.09,y1-y0,.13),'redwood',rot=r)
        # hip ridge
        h=[]
        for v in np.linspace(0,1,9): half=lerp(top,L,v); h.append((half,-(dtop+run*v),z+prof(v)+lift*(half/L)**5*v**2+.10))
        h=np.array(h); 
        if side%2==0:
            for sx in (1,-1): g=h*[sx,1,1]; g=np.stack([g[:,0]*c-g[:,1]*s,g[:,0]*s+g[:,1]*c,g[:,2]],1); mb.tube(g,.13,'tile',6)
            
    if ridge>0:
        mb.box((0,0,z+rise+.18),(2*ridge+.5,.34,.46),'tile'); mb.box((0,0,z+rise+.44),(2*ridge+.6,.46,.1),'tile')
        for sx in (1,-1): mb.box((sx*(ridge+.25),0,z+rise+.5),(.18,.6,.9),'tile'); mb.tube([(sx*(ridge+.2),0,z+rise+.8),(sx*(ridge-.1),0,z+rise+1.3),(sx*(ridge+.35),0,z+rise+1.75)],[.17,.13,.04],'gold',6)
def bracket(mb,x,y,z,r):
    # dougong / tokyo: stacked cross arms
    for k in range(3): w=.5+.42*k; mb.box((x,y,z+k*.24),(w,.16,.14),'redwood',rot=r); mb.box((x,y,z+k*.24),(.16,w,.14),'redwood',rot=r); mb.box((x,y,z+k*.24+.11),(w+.1,.24,.08),'wood',rot=r)
def storey(mb, hw, hd, z, h, bays, lit=True, door=True):
    """box -> columns -> wall panels (door | shoji window | plaster) -> beams -> brackets"""
    bx,by=bays
    for side in range(4):
        L,D,n=(hw,hd,bx) if side%2==0 else (hd,hw,by); r=side*np.pi/2; c,s=math.cos(r),math.sin(r); W=lambda x,y:(x*c-y*s,x*s+y*c)
        bw=2*L/n
        for i in range(n):
            x=-L+(i+.5)*bw; mid=abs(i-(n-1)/2)<.6; X,Y=W(x,-D+.10)
            if mid and door:
                mb.box((X,Y,z+h*.42),(bw*.9,.10,h*.84),'wood',rot=r)
                for q in (-1,1): X1,Y1=W(x+q*bw*.22,-D+.02); mb.box((X1,Y1,z+h*.55),(bw*.34,.05,h*.46),'paper',rot=r); 
                for q in np.linspace(-.42,.42,9): X1,Y1=W(x+q*bw,-D-.01); mb.box((X1,Y1,z+h*.55),(.035,.05,h*.48),'wood',rot=r)
                for q in np.linspace(.34,.76,6): X1,Y1=W(x,-D-.01); mb.box((X1,Y1,z+h*q),(bw*.86,.05,.035),'wood',rot=r)
            elif i%2==1 or n<4:
                mb.box((X,Y,z+h*.5),(bw,.12,h),'plaster',rot=r); X1,Y1=W(x,-D+.03); mb.box((X1,Y1,z+h*.56),(bw*.62,.06,h*.42),'paper',rot=r)
                for q in np.linspace(-.3,.3,8): X1,Y1=W(x+q*bw,-D-.02); mb.box((X1,Y1,z+h*.56),(.05,.06,h*.44),'redwood',rot=r)
                for q in (.35,.77): X1,Y1=W(x,-D-.02); mb.box((X1,Y1,z+h*q),(bw*.68,.10,.08),'redwood',rot=r)
            else: mb.box((X,Y,z+h*.5),(bw,.12,h),'plaster',rot=r)
        for i in range(n+1):
            X,Y=W(-L+i*bw,-D)
            if i<n: mb.tube([(X,Y,z),(X,Y,z+h)],.19 if h>2.4 else .15,'redwood',10,cap=False); bracket(mb,X,Y,z+h+.05,r)
        for q,t in ((.12,.16),(.88,.2),(1.0,.22)): X,Y=W(0,-D-.04); mb.box((X,Y,z+h*q),(2*L+.5,.2,t),'redwood',rot=r)
def rail(mb,hw,hd,z):
    for side in range(4):
        L,D=(hw,hd) if side%2==0 else (hd,hw); r=side*np.pi/2; c,s=math.cos(r),math.sin(r)
        for q in (.22,.5,.82): mb.box((D*s,-D*c,z+q),(2*L+.4,.09,.08),'redwood',rot=r)
        for x in np.linspace(-L,L,max(3,int(L*1.3))): mb.box((x*c+D*s,x*s-D*c,z+.45),(.11,.11,.95),'redwood',rot=r)
def podium(mb,hw,hd,h,stairs=True):
    mb.box((0,0,h/2-.3),(2*hw,2*hd,h+.6),'stone'); mb.box((0,0,h),(2*hw+.3,2*hd+.3,.16),'stone')
    if stairs:
        n=max(3,int(h/.18))
        for sg in (-1,1):
            for i in range(n): d=(n-i)*.36; mb.box((0,sg*(hd+d/2),(i+.5)*h/n-.15),(4.2,d,h/n+.3),'stone')
def lantern(mb,p,s=1.0,mat='paper'):
    x,y,z=p; mb.lathe((x,y,z),[(.12*s,-.45*s),(.26*s,-.36*s),(.36*s,-.12*s),(.36*s,.12*s),(.26*s,.36*s),(.12*s,.45*s)],mat,10); mb.lathe((x,y,z),[(.02,.45*s),(.16*s,.43*s),(.16*s,.52*s),(.02,.54*s)],'wood',8); mb.lathe((x,y,z),[(.02,-.52*s),(.14*s,-.5*s),(.14*s,-.43*s),(.02,-.43*s)],'wood',8); mb.tube([(x,y,z+.5*s),(x,y,z+.95*s)],.012,'wood',3)
def stone_lantern(mb,p,s=1.0):
    p=np.array(p); mb.lathe(p,[(.42*s,-.3*s),(.42*s,.14*s),(.26*s,.2*s),(.15*s,.3*s),(.14*s,1.1*s),(.24*s,1.2*s),(.40*s,1.26*s),(.40*s,1.36*s)],'stone',6)
    mb.box(p+[0,0,1.58*s],(.36*s,.36*s,.42*s),'paper')
    for a in range(4): c,q=[(1,1),(1,-1),(-1,1),(-1,-1)][a]; mb.box(p+[c*.2*s,q*.2*s,1.58*s],(.08*s,.08*s,.44*s),'stone')
    mb.lathe(p,[(.62*s,1.80*s),(.60*s,1.86*s),(.30*s,2.04*s),(.12*s,2.14*s),(.14*s,2.24*s),(.02,2.4*s)],'stone',6)
def hall():
    mb=MB(); G=[]; podium(mb,13.5,10.5,1.7); hw,hd=10,7; storey(mb,hw,hd,1.75,4.4,(7,5)); 
    for x in np.linspace(-12,12,8):
        for y in (-9.4,9.4): mb.tube([(x,y,1.7),(x,y,6.6)],.2,'redwood',10,cap=False)
    for y in np.linspace(-9.4,9.4,6)[1:-1]:
        for x in (-12,12): mb.tube([(x,y,1.7),(x,y,6.6)],.2,'redwood',10,cap=False)
    for y in(-9.4,9.4): mb.box((0,y,6.6),(24.6,.24,.3),'redwood')
    for x in(-12,12): mb.box((x,0,6.6),(.24,19.2,.3),'redwood')
    rail(mb,12.9,9.9,1.75) if False else None
    # lower skirt roof then the main sweeping roof
    roof(mb,hw+1.2,hd+1.2,6.95,2.4,3.1,7.2,.7); storey(mb,hw-1.6,hd-1.6,8.6,1.9,(6,4),door=False); roof(mb,hw-1.6,hd-1.6,11.2,5.0,3.4,5.4,.8)
    for x in np.linspace(-10.5,10.5,8):
        for y in(-9.4,): p=(x,y-.05,5.7); lantern(mb,p,.95,'redpaper' if int(x*10)%2 else 'paper'); G.append(p)
    G+= [(0,-9,3),(0,8.5,3),(-9,-8,3),(9,-8,3)]; return mb,G
def pagoda(st=5):
    mb=MB(); G=[]; podium(mb,8.2,8.2,1.4); z=1.45; w=4.9; h=3.5
    for k in range(st):
        storey(mb,w,w,z,h,(3,3)); z+=h+.8; roof(mb,w,w,z,1.75 if k<st-1 else 3.6,2.7-.12*k,0.0,.62)
        for c in((1,1),(1,-1),(-1,1),(-1,-1)): p=(c[0]*(w+2.15-.1*k),c[1]*(w+2.15-.1*k),z-.45); lantern(mb,p,.7); G.append(p)
        for q in((0,-1),(0,1),(1,0),(-1,0)): G.append((q[0]*(w+.6),q[1]*(w+.6),z-2.4))
        if k<st-1: z+=1.0; w*=.875; mb.box((0,0,z-.12),(2*w+2.0,2*w+2.0,.2),'wood'); rail(mb,w+.85,w+.85,z); h=2.5
    z+=3.6; mb.lathe((0,0,z),[(.55,-.2),(.6,.25),(.35,.4),(.16,.5),(.10,.9)],'gold',12)
    for i in range(9): r=.50-.032*i; mb.lathe((0,0,z+1.0+i*.42),[(.06,-.05),(r,-.05),(r,.05),(.06,.05)],'gold',14)
    mb.tube([(0,0,z),(0,0,z+6.2)],[.09,.03],'gold',6); mb.lathe((0,0,z+5.4),[(.02,-.3),(.22,0),(.02,.3)],'gold',10); return mb,G
def gate():
    mb=MB(); G=[]; podium(mb,6.4,3.6,.7); 
    for x in(-4.8,-1.9,1.9,4.8):
        for y in(-2.2,2.2): mb.tube([(x,y,.7),(x,y,5)],.24,'redwood',10,cap=False); bracket(mb,x,y,5.05,0)
    for y in(-2.2,2.2): mb.box((0,y,4.6),(10.6,.26,.34),'redwood'); mb.box((0,y,3.9),(10.4,.16,.2),'redwood')
    for s in(-1,1): mb.box((s*3.35,0,2.5),(2.7,.14,3.7),'plaster')
    roof(mb,5,2.6,5.7,2.6,2.0,3.6,.5); p=(0,-2.2,3.2); lantern(mb,p,1.5,'redpaper'); G.append(p); return mb,G
def tea():
    mb=MB(); G=[]; 
    for x in np.linspace(-4,4,4):
        for y in(-3,0,3): mb.tube([(x,y,-3),(x,y,.7)],.15,'wood',6,cap=False)
    mb.box((0,0,.75),(10.4,8.4,.2),'wood'); storey(mb,3.7,2.8,.85,2.6,(4,3)); roof(mb,3.7,2.8,4.1,2.6,1.7,1.9,.35,mat='straw'); rail(mb,5.0,4.0,.85)
    for x in(-3.4,3.4): p=(x,-3.6,3.1); lantern(mb,p,.7); G.append(p)
    return mb,G
def torii(s=1.0):
    mb=MB()
    for x in(-2.7,2.7): mb.tube([(x*1.06,0,-2.5),(x*1.05,0,0),(x,0,5.6)],[.36,.34,.29],'redwood',14); mb.lathe((x*1.05,0,0),[(.46,-2.5),(.46,.5),(.36,.56)],'tile',14)
    mb.box((0,0,4.5),(7.0,.26,.46),'redwood'); mb.box((0,0,5.15),(.7,.18,.95),'wood')
    for dz,t,m,w in((5.75,.42,'redwood',4.3),(6.12,.30,'tile',4.6)):
        x=np.linspace(-w,w,15); z=dz+.5*np.abs(x/w)**2.6; 
        for sg in(1,): 
            A=np.stack([np.stack([x,np.full(15,-.28),z-t/2],1),np.stack([x,np.full(15,-.32),z+t/2],1),np.stack([x,np.full(15,.32),z+t/2],1),np.stack([x,np.full(15,.28),z-t/2],1),np.stack([x,np.full(15,-.28),z-t/2],1)]); mb.grid(A,m,smooth=False,flip=True)
        for e in(-w,w): zz=dz+.5; mb.box((e,0,zz),(.05,.62,t),m)
    return mb,[]
def bridge():
    mb=MB(); n=25; X=np.linspace(-12,12,n); f=lambda x:3.1*(1-(x/12)**2)+.35
    for i in range(48): x=-11.75+i*.5; t=math.atan2(-2*3.1*x/144,1); mb.box((x,0,f(x)),(.44,3.8,.12),'wood',tilt=-t)
    for y in(-1.95,1.95):
        mb.tube(np.stack([X,np.full(n,y),[f(x)-.25 for x in X]],1),.2,'redwood',6); 
        for q in(.5,1.05): mb.tube(np.stack([X,np.full(n,y),[f(x)+q for x in X]],1),.075,'redwood',6)
        for x in np.linspace(-11.6,11.6,13): mb.tube([(x,y,f(x)-.2),(x,y,f(x)+1.35)],.12,'redwood',8); mb.lathe((x,y,f(x)+1.35),[(.13,0),(.17,.1),(.10,.24),(.01,.34)],'gold',8)
        for x in(-6.5,0,6.5): mb.tube([(x,y,-4),(x,y,f(x)-.1)],.2,'redwood',8,cap=False)
    return mb,[]
def lanterns():
    mb=MB(); stone_lantern(mb,(0,0,0),1.15); return mb,[(0,0,1.8)]
def rocks(seed):
    r=np.random.default_rng(seed); mb=MB(); a=9;b=14; d=r.normal(0,1,(6,3)); d/=np.linalg.norm(d,axis=1)[:,None]; k=r.uniform(.55,.9,6); th=np.linspace(0,np.pi,a); ph=np.linspace(0,2*np.pi,b); T,H=np.meshgrid(th,ph,indexing='ij'); D=np.stack([np.sin(T)*np.cos(H),np.sin(T)*np.sin(H),np.cos(T)],-1); R=np.ones((a,b))
    for q,w in zip(d,k): R=np.minimum(R,w/np.maximum(D@q,1e-3))
    mb.grid(D*R[...,None]*np.array([1.2,1,.8]),'rock',np.stack([H*.6,T*.6],-1),False,True); return mb,[]
def koi():
    mb=MB(); n=13; m=8; t=np.linspace(0,1,n); w=np.interp(t,[0,.05,.18,.38,.7,.9,1],[.01,.06,.105,.125,.075,.03,.022]); h=w*np.interp(t,[0,.4,1],[1,1.15,1.5]); P=[]
    for i in range(n): a=np.linspace(0,2*np.pi,m+1); P.append(np.stack([np.full(m+1,.5-t[i]),np.cos(a)*w[i],np.sin(a)*h[i]],1))
    uv=np.stack(np.meshgrid(t,np.linspace(0,1,m+1),indexing='ij'),-1); mb.grid(np.array(P),'koi',uv)
    def fin(p): mb.add(p,[(0,1,2,3)],[[(1.5,.5)]*4],'koi')
    fin([(-.46,0,.03),(-.72,0,.17),(-.62,0,0),(-.46,0,-.03)]); fin([(-.46,0,.03),(-.62,0,0),(-.72,0,-.15),(-.46,0,-.03)]); fin([(.18,0,.12),(.05,0,.22),(-.15,0,.14),(-.12,0,.10)])
    for s in(-1,1): fin([(.26,s*.09,-.04),(.14,s*.27,-.08),(.06,s*.24,-.08),(.18,s*.10,-.04)])
    return mb,[]
def hut():
    # overwater bungalow, same grammar with a thatch rule
    mb=MB(); G=[]
    for x in(-4,0,4):
        for y in(-4,0,4): mb.tube([(x,y,-6),(x,y,1.6)],.17,'wood',6,cap=False)
    mb.box((0,0,1.65),(10,10,.2),'wood'); mb.box((0,-7,1.35),(5,4,.16),'wood'); storey(mb,3.4,3.4,1.75,2.5,(3,3)); roof(mb,3.4,3.4,4.9,3.6,1.5,.8,.1,mat='straw'); 
    for i in range(6): mb.box((0,-9-i*.3,1.1-i*.28),(1.4,.3,.08),'wood')
    G=[(0,-4,3)]; mb.m=[{'redwood':'wood','tile':'straw','gold':'straw'}.get(m,m) for m in mb.m]; return mb,G
def pier():
    mb=MB()
    for i in range(40): mb.box((0,-i*.5,1.6),(2.2,.44,.1),'wood')
    for i in range(8):
        for x in(-1,1): mb.tube([(x,-i*2.8,-6),(x,-i*2.8,2.3)],.13,'wood',6)
    return mb,[]
def lighthouse():
    mb=MB(); mb.lathe((0,0,0),[(4.6,-3),(4.4,1.2),(3.3,1.4),(3.0,6)],'plaster',28); mb.lathe((0,0,0),[(3.0,6),(2.75,11)],'redwood',28); mb.lathe((0,0,0),[(2.75,11),(2.5,16)],'plaster',28); mb.lathe((0,0,0),[(2.5,16),(2.25,21)],'redwood',28); mb.lathe((0,0,0),[(2.25,21),(2.1,23.4),(3.1,23.8),(3.1,24.1),(1.5,24.12)],'plaster',28)
    mb.lathe((0,0,0),[(1.45,24.1),(1.45,26.6)],'lamp',16); mb.lathe((0,0,0),[(1.9,26.6),(1.8,26.9),(.5,28.1),(.12,28.4),(.05,30)],'redwood',20)
    for k in range(16): a=k*np.pi/8; mb.tube([(2.95*np.cos(a),2.95*np.sin(a),24.1),(2.95*np.cos(a),2.95*np.sin(a),25.2)],.04,'tile',4)
    a=np.linspace(0,2*np.pi,25)
    for q in(24.6,25.2): mb.tube(np.stack([2.95*np.cos(a),2.95*np.sin(a),np.full(25,q)],1),.04,'tile',4,cap=False)
    mb.box((0,-4.6,2.4),(1.6,.9,2.6),'wood')
    for z in(5,10,15,20): mb.box((0,-2.85+z*.028,z),(.7,.5,1.1),'glass')
    return mb,[]
def boat():
    mb=MB(); n=15; t=np.linspace(0,1,n); w=1.55*np.sin(np.pi*np.clip(t*.80+.2,0,1))**.65; k=-.75+.5*np.abs(t*2-1)**3*(t>.5); g=.75+.75*np.maximum(t-.3,0)**1.6*1.4; x=lerp(-4.6,5.2,t); P=[]
    for i in range(n): P.append([(x[i],-w[i],g[i]),(x[i],-w[i]*.86,(g[i]+k[i])/2-.1),(x[i],0,k[i]),(x[i],w[i]*.86,(g[i]+k[i])/2-.1),(x[i],w[i],g[i])])
    mb.grid(np.array(P),'plaster'); mb.grid(np.array([[(p[0][0],p[0][1]*.94,p[0][2]-.12),(p[4][0],p[4][1]*.94,p[4][2]-.12)] for p in P]),'wood',flip=False)
    mb.box((-1.4,0,1.35),(2.5,1.8,1.4),'plaster',taper=.88); mb.box((-1.4,0,1.55),(2.55,1.86,.5),'glass',taper=.94); mb.box((-1.4,0,2.1),(3.0,2.1,.1),'wood'); mb.tube([(.8,0,.6),(.7,0,6.8)],[.07,.04],'wood',6); mb.tube([(-4.4,0,3.4),(.75,0,6.4)],.02,'tile',3); mb.tube([(5.1,0,2),(.75,0,6.6)],.02,'tile',3); return mb,[]
JOBS={'forest':[hall,pagoda,gate,tea,torii,bridge,lanterns,lambda:rocks(1),lambda:rocks(2),koi],'island':[hut,pier,lighthouse,boat,lambda:rocks(1),lambda:rocks(2),koi]}
NAMES={'forest':['hall','pagoda','gate','tea','torii','bridge','slantern','rock0','rock1','koi'],'island':['hut','pier','lighthouse','boat','rock0','rock1','koi']}
if __name__=='__main__':
    w=sys.argv[1]; reset(); objs=[]
    for f,n in zip(JOBS[w],NAMES[w]):
        mb,G=f(); print(n,mb.tris()); o=mb.obj(n); bake_ao(o,32,5.0,G,ground=n not in('koi',)); o.hide_render=True; objs.append(o)
    export(objs,f'props_{w}.glb'); bpy.ops.wm.save_as_mainfile(filepath=f'{TMP}/props_{w}.blend')
