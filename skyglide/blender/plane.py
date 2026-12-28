import sys
"""1930s open-cockpit biplane, nose along +Y (three.js -Z)."""
from common import *
def se(n,a,b,z,y,p=2.3):
    t=np.linspace(0,2*np.pi,n+1); c,s=np.cos(t),np.sin(t); return np.stack([a*np.sign(c)*np.abs(c)**(2/p),np.full(n+1,y),z+b*np.sign(s)*np.abs(s)**(2/p)],1)
def airfoil(n=11,t=.115,camber=.045):
    x=(1-np.cos(np.linspace(0,np.pi,n)))/2; y=5*t*(.2969*np.sqrt(x)-.126*x-.3516*x**2+.2843*x**3-.1036*x**4); c=camber*4*x*(1-x)
    up=np.stack([x,c+y],1); lo=np.stack([x,c-y],1)[::-1]; return np.concatenate([up,lo[1:]])
AF=airfoil()
def wing(mb,span0,span1,chord,yle,z,dih,mat,ribs=.30,cut=None,tip=True,t0=1.0):
    xs=np.unique(np.concatenate([np.arange(span0,span1,ribs/2),[span1]])) if not tip else np.concatenate([np.arange(span0,span1-.75,ribs/2),span1-.75+.75*np.sin(np.linspace(0,np.pi/2,9))])
    P=[]
    for i,x in enumerate(xs):
        k=1.0; f=0
        if tip and x>span1-.75: q=(x-(span1-.75))/.75; k=max(.12,math.sqrt(max(0,1-q*q))); f=(1-k)*.42
        th=t0*(1.0 if i%2==0 else .93); c=chord*k; a=AF.copy(); 
        if cut: a[:,0]=lerp(cut[0],cut[1],a[:,0]) if False else a[:,0]
        P.append(np.stack([np.full(len(a),x),yle-chord*f-a[:,0]*c,z+x*dih+a[:,1]*c*th],1))
    P=np.array(P); uv=np.stack([P[...,0]*.6,P[...,1]*.6],-1)
    for sx in(1,-1): Q=P*[sx,1,1]; mb.grid(Q,mat,uv,True,flip=sx<0)
def surf(mb,pts,th,mat,axis):
    """flat tail surface with rounded section from outline pts (closed)"""
    pts=np.array(pts,float); c=pts.mean(0); n=len(pts); e=np.zeros(3); e[axis]=1; inn=c+(pts-c)*.86; V=np.concatenate([pts,inn+e*th/2,inn-e*th/2,[c+e*th*.6],[c-e*th*.6]]); F=[]
    for i in range(n): j=(i+1)%n; F+=[(i,j,n+j,n+i),(j,i,2*n+i,2*n+j),(n+i,n+j,3*n),(2*n+j,2*n+i,3*n+1)]
    a=[k for k in range(3) if k!=axis]; mb.add(V,F,[[(V[q][a[0]]*.6,V[q][a[1]]*.6) for q in f] for f in F],mat,True)
def ell(cx,cy,rx,ry,a0,a1,n): t=np.linspace(a0,a1,n); return np.stack([cx+rx*np.cos(t),cy+ry*np.sin(t)],1)
def body():
    mb=MB(); st=[(2.25,.47,.47,.02),(1.9,.50,.51,.02),(1.35,.50,.55,.02),(.7,.47,.58,.04),(0,.45,.58,.05),(-.9,.41,.52,.06),(-1.8,.31,.42,.09),(-2.8,.20,.31,.14),(-3.7,.09,.21,.20),(-4.15,.03,.12,.24)]
    S=[se(28,a,b,z,y,2.5 if y<1.5 else 2.05) for y,a,b,z in st]; S=np.array(S); S=S[:,::-1]
    # cream belly/red top split: belt colours by height
    uv=np.stack([S[...,1]*.6,np.broadcast_to(np.linspace(0,3,29),S.shape[:2])*.6],-1); half=[(i,j) for i in range(len(st)-1) for j in range(28)]
    for i,j in half:
        q=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]; zc=np.mean([S[p][2]-st[p[0]][3] for p in q])/st[i][2]; m='pl_metal' if i<2 else 'pl_red' if zc>-.12 else 'pl_cream'
        mb.add([S[p] for p in q],[(0,1,2,3)],[[tuple(uv[p]) for p in q]],m,True)
    # cowling ring + engine
    prof=[(.50,2.18),(.60,2.24),(.655,2.42),(.655,2.78),(.60,2.93),(.52,2.97),(.50,2.92),(.55,2.78),(.55,2.3),(.42,2.2)]
    a=np.linspace(0,2*np.pi,33); mb.grid(np.array([[(r*np.cos(t),y,.02+r*np.sin(t)) for t in a] for r,y in prof]),'pl_red'); mb.grid(np.array([[(r*np.cos(t),y,.02+r*np.sin(t)) for t in a] for r,y in((.5,2.3),(.02,2.32))]),'pl_dark')
    mb.lathe((0,0,0),[(.01,0)],'pl_dark',3) if False else None
    for k in range(9):
        t=k*2*np.pi/9; d=np.array([np.cos(t),0,np.sin(t)]); mb.tube([d*.16+[0,2.6,.02],d*.5+[0,2.6,.02]],.085,'pl_dark',8)
        for q in np.linspace(.24,.48,6): mb.tube([d*q+[0,2.6,.02],d*(q+.012)+[0,2.6,.02]],.115,'pl_metal',10)
        mb.tube([d*.18+[0,2.8,.02],d*.5+[0,2.72,.02]],.014,'pl_metal',4)
    mb.grid(np.array([[(r*np.cos(t),y,.02+r*np.sin(t)) for t in a[::2]] for r,y in((.19,2.4),(.19,2.72),(.12,2.86),(.05,2.9))]),'pl_metal')
    mb.tube([(.38,2.3,-.42),(.44,1.7,-.52),(.46,.6,-.55),(.50,.35,-.6)],.055,'pl_dark',8)
    # wings
    wing(mb,0,4.75,1.42,1.62,1.42,.022,'pl_red'); wing(mb,.32,4.25,1.32,.92,-.36,.045,'pl_red')
    # struts and wires
    def strut(a,b,r=.034): mb.tube([a,b],r,'wood' if r>.03 else 'pl_metal',6 if r>.03 else 3)
    for s in(1,-1):
        for yu,yl in((1.35,.65),(.5,-.15)): strut((s*3.3,yu,1.50),(s*3.0,yl,-.20)); strut((s*.62,yu,1.44),(s*.42,yu-.1,.42))
        strut((s*3.3,.5,1.50),(s*3.0,.65,-.20),.02)
        for a,b in(((s*.45,.9,-.3),(s*3.3,1.3,1.5)),((s*.45,.8,-.3),(s*3.3,.55,1.5)),((s*.62,1.2,1.45),(s*3.0,.6,-.2)),((s*.62,.5,1.45),(s*3.0,-.1,-.2)),((s*.1,-3.5,1.0),(s*1.2,-3.5,.3))): strut(a,b,.008)
        # gear with spats
        strut((s*.36,1.5,-.35),(s*.95,1.35,-1.18),.045); strut((s*.36,.5,-.45),(s*.95,1.2,-1.18),.04); c=np.array([s*1.0,1.3,-1.22])
        t=np.linspace(0,2*np.pi,21); mb.grid(np.array([[c+[x,r*np.cos(q),r*np.sin(q)] for q in t] for x,r in((-.09,.14),(-.10,.26),(-.05,.335),(.05,.335),(.10,.26),(.09,.14))]),'pl_rubber'); mb.grid(np.array([[c+[x,r*np.cos(q),r*np.sin(q)] for q in t] for x,r in((-.10,.0),(-.085,.2),(.085,.2),(.10,.0))]),'pl_cream')
        L=np.linspace(0,1,12); sp=np.array([[c+[.155*np.cos(q)*w,.47-1.25*l,.13*w*1.35*np.sin(q)+.13] for q in np.linspace(0,2*np.pi,13)] for l,w in zip(L,np.sin(np.pi*np.clip(L*.86+.12,0,1))**.6+.02)]); mb.grid(sp,'pl_red')
    strut((-.95,1.3,-1.2),(.95,1.3,-1.2),.03); mb.tube([(0,-3.7,.02),(0,-4.1,-.32)],.03,'pl_metal',5); mb.lathe((0,-4.1,-.36),[(.02,-.07),(.07,0),(.02,.07)],'pl_rubber',8)
    # cockpit, windscreen, pilot
    a=np.linspace(0,2*np.pi,25)
    for y0 in(-.35,): 
        mb.grid(np.array([[(r*np.cos(t)*.9,y0+r*1.25*np.sin(t),.60+dz-.10*(np.cos(t)*1.05)**2) for t in a] for r,dz in((.33,-.35),(.33,.01),(.36,.05),(.39,.0))]),'leather'); mb.grid(np.array([[(r*np.cos(t)*.9,y0+r*1.25*np.sin(t),.38) for t in a] for r in(.33,.01)]),'pl_dark',flip=True)
        w=np.linspace(-1.05,1.05,9); mb.grid(np.array([[(.30*np.sin(q)*(1-.12*h),y0+.50-.22*(1-np.cos(q))*2-.16*h,.57+.32*h*np.cos(q*.75)) for q in w] for h in(0,1)]),'glass'); mb.tube([(.30*np.sin(q)*.88,y0+.34-.22*(1-np.cos(q))*2,.57+.32*np.cos(q*.75)) for q in w],.011,'pl_metal',4)
    head=np.array([0,-.42,.92]); u,v=np.meshgrid(np.linspace(0,np.pi,11),np.linspace(0,2*np.pi,17),indexing='ij'); sph=lambda c,r:np.stack([c[0]+r[0]*np.sin(u)*np.cos(v),c[1]+r[1]*np.sin(u)*np.sin(v),c[2]+r[2]*np.cos(u)],-1)
    mb.grid(sph(head,(.115,.13,.15)),'leather',flip=False); mb.grid(sph(head+[0,.035,-.03],(.09,.105,.11)),'skin')
    for s in(1,-1): mb.grid(sph(head+[s*.048,.125,.03],(.045,.02,.038)),'glass')
    mb.tube([(-.118,-.42,.96),(-.08,-.30,.96),(.08,-.30,.96),(.118,-.42,.96)],.012,'pl_dark',4)
    mb.grid(sph((0,-.46,.60),(.25,.17,.20)),'leather'); mb.grid(sph((0,-.45,.785),(.11,.12,.05)),'pl_cream')
    x=np.linspace(0,1,14); mb.grid(np.array([[(.05+.02*np.sin(9*t),-.56-1.15*t,.79+.10*np.sin(7*t)*t+w) for w in(-.05*(1-.3*t),.05*(1-.3*t))] for t in x]),'pl_cream'); 
    hr=np.linspace(0,1,8); mb.grid(np.array([[(.17*np.sqrt(1-h)*np.cos(t),-.78-1.5*h,.52+.27*(1-h)**1.2*np.sin(t)) for t in np.linspace(0,np.pi,9)] for h in hr]),'pl_red',flip=False)
    # fixed fin + tailplane
    surf(mb,[(0,-3.1,.42),(0,-3.45,.85),(0,-3.72,.98),(0,-3.72,.26),(0,-3.2,.3)],.07,'pl_cream',0)
    p=[(1.5*np.cos(t)+0,-3.58+.62*abs(np.sin(t))**.8,.27) for t in np.linspace(0,np.pi,15)]; surf(mb,p,.07,'pl_red',2)
    return mb
def movable():
    out=[]
    m=MB(); p=np.concatenate([ell(0,0,1.52,.62,np.pi,2*np.pi,19)]); p=[(x,y,0) for x,y in p]; p[9]=(0,-.42,0); surf(m,p,.055,'pl_cream',2); out.append((m,'elevator',(0,-3.60,.27)))
    m=MB(); surf(m,[(0,0,.74),(0,-.2,.86),(0,-.42,.80),(0,-.62,.5),(0,-.62,.12),(0,-.42,-.12),(0,0,-.10)],.06,'pl_red',0); out.append((m,'rudder',(0,-3.74,.26)))
    for s,n in((1,'aileronR'),(-1,'aileronL')):
        m=MB(); q=[(-.62,0,0),(-.7,-.16,0),(-.66,-.27,0),(.66,-.27,0),(.72,-.14,0),(.62,0,0)]; surf(m,[(x*1.15,y,z) for x,y,z in q],.05,'pl_cream',2); out.append((m,n,(s*3.35,.23,1.492)))
    m=MB(); 
    for k in range(2):
        t=np.linspace(0,1,14); P=[]
        for q in t:
            r=.05+1.12*q; c=.10+.13*math.sin(math.pi*min(1,q*.86+.1))**.8*(1 if q<.95 else .6); an=math.atan2(.55,r*1.0+.12); th=.05*(1-q)+.012; sec=np.array([(-c,0),(-c*.3,th),(c*.6,th*.7),(c,0),(c*.6,-th*.3),(-c*.3,-th*.3),(-c,0)]); ca,sa=math.cos(an),math.sin(an); P.append([(r,(x*sa+y*ca),(x*ca-y*sa)) for x,y in sec])
        P=np.array(P); 
        if k: P=P*[-1,1,-1]
        m.grid(P,'wood',np.stack(np.meshgrid(t*1.2,np.linspace(0,.3,7),indexing='ij'),-1)[...,::-1])
    a=np.linspace(0,2*np.pi,17); m.grid(np.array([[(r*np.cos(t),y,r*np.sin(t)) for t in a] for r,y in((.14,-.10),(.14,.04),(.10,.16),(.04,.24),(.002,.26))]),'pl_metal'); out.append((m,'prop',(0,3.05,.02)))
    return out
def clean(o):
    """merge seams and point every face outward, so light and baked shading land on the right side"""
    import bmesh; bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.update()
if __name__=='__main__':
    reset(); b=body(); print('tris',b.tris()); o=b.obj('body'); clean(o); bake_ao(o,64,1.6,ground=False); o.hide_render=True; L=[o]
    for m,n,p in movable(): q=m.obj(n); clean(q); bake_ao(q,16,.6,ground=False); q.location=p; q.hide_render=True; L.append(q)
    export(L,'plane.glb'); bpy.ops.wm.save_as_mainfile(filepath=TMP+'/plane.blend')
    import os
    if os.environ.get('NOPREVIEW'): sys.exit()
    # studio preview
    s=bpy.context.scene; s.cycles.samples=32; s.view_settings.view_transform='AgX'; C={'pl_red':(.55,.02,.015),'pl_cream':(.8,.72,.55),'pl_metal':(.7,.7,.72),'pl_dark':(.03,.03,.03),'pl_rubber':(.03,.03,.03),'leather':(.16,.07,.03),'skin':(.6,.35,.25),'wood':(.25,.12,.05),'glass':(.7,.8,.85)}
    for m in bpy.data.materials: m.use_nodes=True; b=[x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'][0]; b.inputs['Base Color'].default_value=(*C.get(m.name,(1,0,1)),1); b.inputs['Roughness'].default_value=.3; b.inputs['Metallic'].default_value=float(m.name=='pl_metal')
    for o in L: o.hide_render=False
    s.world=bpy.data.worlds.new('p'); s.world.use_nodes=True; s.world.node_tree.nodes['Background'].inputs[0].default_value=(.5,.65,.9,1)
    bpy.ops.object.light_add(type='SUN',rotation=(.7,.3,.4)); bpy.context.object.data.energy=4; s.render.resolution_x=900;s.render.resolution_y=600
    for i,p in enumerate([(6,9,3.2),(-3.5,-10,3.5)]):
        bpy.ops.object.camera_add(location=p); c=bpy.context.object; c.data.lens=42; c.rotation_euler=(Vector(p)-Vector((0,-.3,.2))).to_track_quat('Z','Y').to_euler(); s.camera=c; s.render.filepath=f'{TMP}/pl{i}.png'; bpy.ops.render.render(write_still=True)
