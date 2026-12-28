"""City landmarks: lattice tower, ferris wheel, suspension bridge."""
from common import *
def beam(mb,a,b,t,mat='steel'): 
    a,b=np.array(a,float),np.array(b,float); mb.tube([a,b],t*.707,mat,4,cap=False)
def tower():
    mb=MB(); H=255; f=lambda z:3.0+37*(1-z/210)**2.3 if z<210 else 3.0*(1-(z-210)/60)+.6
    zs=[0]; 
    while zs[-1]<205: zs.append(zs[-1]+max(5.5,f(zs[-1])*.62))
    zs[-1]=210; C=[(1,1),(1,-1),(-1,-1),(-1,1)]
    for z0,z1 in zip(zs[:-1],zs[1:]):
        a,b=f(z0),f(z1); t=.35+.9*(a/40)
        for i in range(4):
            p,q=np.array(C[i]),np.array(C[(i+1)%4]); beam(mb,(*p*a,z0),(*p*b,z1),t)
            if z0<28 : beam(mb,(*p*b,z1),(*q*b,z1),t*.6); beam(mb,(*(p*a),z0),(*((p+q)/2*b),z1),t*.4); beam(mb,(*(q*a),z0),(*((p+q)/2*b),z1),t*.4); continue
            beam(mb,(*p*a,z0),(*q*b,z1),t*.45); beam(mb,(*q*a,z0),(*p*b,z1),t*.45); beam(mb,(*p*b,z1),(*q*b,z1),t*.5)
    for z,w,h in((118,13,9),(186,7.5,6)): mb.box((0,0,z),(2*w,2*w,h),'deck'); mb.box((0,0,z),(2*w+.6,2*w+.6,h*.45),'lamp'); mb.box((0,0,z+h/2+.5),(2*w+1.6,2*w+1.6,1),'steel'); mb.box((0,0,z-h/2-.5),(2*w+1.6,2*w+1.6,1),'steel')
    mb.tube([(0,0,205),(0,0,228),(0,0,H)],[1.5,.8,.25],'steelw',8); mb.box((0,0,4),(34,34,8),'deck'); mb.box((0,0,5),(34.5,34.5,2.4),'lamp')
    G=[(0,0,z) for z in(10,60,118,150,186,215)]; return mb,G
def wheel():
    mb=MB(); R=52; c=np.array([0,0,60.]); a=np.linspace(0,2*np.pi,61); 
    for y in(-2.2,2.2):
        for r,t in((R,.5),(R-4,.3)): mb.tube(np.stack([r*np.cos(a),np.full(61,y),c[2]+r*np.sin(a)],1),t,'neon',5,cap=False)
        for k in range(30): q=k*2*np.pi/30; beam(mb,(0,y*.7,60),((R-4)*np.cos(q),y,60+(R-4)*np.sin(q)),.22,'neon' if k%2 else 'steelw')
    for k in range(30): 
        q=k*2*np.pi/30; p=c+[(R+2.2)*np.cos(q),0,(R+2.2)*np.sin(q)]; mb.lathe(p-[0,0,1.2],[(.3,-1.5),(1.5,-1.1),(1.7,0),(1.5,1.2),(.2,1.7)],'lamp' if k%3==0 else 'steelw',8)
        beam(mb,(R*np.cos(q),-2.2,60+R*np.sin(q)),(R*np.cos(q),2.2,60+R*np.sin(q)),.3,'steelw')
    for s in(-1,1):
        for x in(-22,22): mb.tube([(x,s*9,0),(0,s*3.4,60)],[1.1,.7],'steelw',8)
    mb.tube([(0,-5,60),(0,5,60)],2.4,'steelw',14); mb.box((0,0,2),(56,24,4),'deck'); mb.box((0,0,2.6),(56.4,24.4,1.2),'lamp'); return mb,[(0,0,60),(0,0,4)]
def susp():
    mb=MB(); T=62; Hh=78
    for x in(-T,T):
        for y in(-18,18): mb.box((x,y,Hh/2-6),(4.2,3.4,Hh+12),'steelw',taper=.72)
        for z in(20,46,72): mb.box((x,0,z),(3,36,3.2),'steelw')
    X=np.linspace(-165,165,67); f=lambda x:6+(Hh-7)*(x/T)**2 if abs(x)<T else max(1.5,(Hh-1)*(1-(abs(x)-T)/103))
    for y in(-18,18):
        z=np.array([f(x) for x in X]); mb.tube(np.stack([X,np.full(67,y),z],1),.42,'neon',5,cap=False)
        for x,q in zip(X[::2],z[::2]): beam(mb,(x,y,0),(x,y,q),.14,'steelw'); mb.box((x,y,1.6),(.7,.7,.7),'lamp')
    return mb,[(x,y,z) for x in(-T,T) for y in(-18,18) for z in(5,30,60)]
reset(); L=[]
for f in(tower,wheel,susp):
    mb,G=f(); print(f.__name__,mb.tris()); o=mb.obj(f.__name__); bake_ao(o,16,8.,G,ground=False); o.hide_render=True; L.append(o)
export(L,'props_city.glb')
