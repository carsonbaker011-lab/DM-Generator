"""Space-colonised trees with blossom cards, rendered card textures and view-angle impostor atlases (Cycles)."""
from common import *
from scipy.spatial import cKDTree
import json
which=sys.argv[1] if len(sys.argv)>1 else 'all'

# ---------------- card textures rendered from real geometry ----------------
def emis(name,col,vcol=False,normal=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); e=nt.nodes.new('ShaderNodeEmission'); nt.links.new(e.outputs[0],o.inputs[0])
    if normal:
        g=nt.nodes.new('ShaderNodeNewGeometry'); a=nt.nodes.new('ShaderNodeVectorMath'); a.operation='MULTIPLY_ADD'; a.inputs[1].default_value=(.5,.5,.5); a.inputs[2].default_value=(.5,.5,.5)
        nt.links.new(g.outputs['Normal'],a.inputs[0]); nt.links.new(a.outputs[0],e.inputs[0])
    elif vcol:
        v=nt.nodes.new('ShaderNodeVertexColor'); v.layer_name='C'; nt.links.new(v.outputs[0],e.inputs[0])
    else: e.inputs[0].default_value=(*col,1)
    return m
class CB:  # coloured mesh
    def __init__(s): s.v=[];s.f=[];s.c=[];s.n=0
    def add(s,v,f,c):
        s.v.append(np.asarray(v,float)); s.f+=[[i+s.n for i in q] for q in f]; s.c.append(np.broadcast_to(c,(len(v),3))); s.n+=len(v)
    def obj(s,mat):
        me=bpy.data.meshes.new('c'); me.from_pydata(np.concatenate(s.v).tolist(),[],s.f); ca=me.color_attributes.new('C','FLOAT_COLOR','POINT'); c=np.concatenate(s.c); ca.data.foreach_set('color',np.concatenate([c,np.ones((len(c),1))],1).astype(np.float32).ravel())
        me.materials.append(mat); o=bpy.data.objects.new('c',me); bpy.context.collection.objects.link(o); return o
def rot(n,roll):
    n=n/np.linalg.norm(n); a=np.cross([0,0,1.],n); a=a/np.linalg.norm(a) if np.linalg.norm(a)>1e-4 else np.array([1.,0,0]); b=np.cross(n,a); c,s=np.cos(roll),np.sin(roll)
    return np.stack([a*c+b*s,-a*s+b*c,n])
def flower(cb,p,n,r,rg):
    R=rot(np.array(n,float),rg.uniform(0,6.28)); base=np.array([1.0,.80,.86])*rg.uniform(.86,1.04); base=lerp(base,np.array([1,.93,.95]),rg.uniform(0,.7)); cup=rg.uniform(.15,.6)
    for k in range(5):
        a=k*2*np.pi/5; L=np.linspace(0,1,7); W=np.array([.04,.24,.40,.47,.44,.32,.15])
        V=[];C=[]
        for l,w in zip(L,W):
            for u in (-1,-.5,0,.5,1):
                ll=l*(1-.0*abs(u))-(.13 if l==1 and u==0 else 0); q=np.array([ll,u*w,cup*ll**1.6-.10*(1-u*u)*l]); V.append([q[0]*np.cos(a)-q[1]*np.sin(a),q[0]*np.sin(a)+q[1]*np.cos(a),q[2]])
                C.append(lerp(np.array([.80,.28,.42]),base,sstep(0,.45,l))*(1-.10*abs(u)))
        F=[(i*5+j,(i+1)*5+j,(i+1)*5+j+1,i*5+j+1) for i in range(6) for j in range(4)]; cb.add(np.array(V)*r@R+p,F,np.array(C))
    for k in range(9):
        a=rg.uniform(0,6.28); q=np.array([np.cos(a)*.28,np.sin(a)*.28,.42]); e=np.array([-np.sin(a),np.cos(a),0])*.02
        cb.add(np.array([-e*.6,e*.6,q+e,q-e])*r@R+p,[(0,1,2,3)],np.array([.93,.62,.66])); t=np.array([[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]])*.05+q; cb.add(t*r@R+p,[(0,1,2,3)],np.array([.95,.72,.25]))
def leaf(cb,p,d,n,L,W,col,fold=.25,rg=None):
    d=d/np.linalg.norm(d); s=np.cross(n,d); s/=np.linalg.norm(s)+1e-9; n=np.cross(d,s); V=[];C=[]
    for l,w in ((0,.05),(.2,.7),(.45,1),(.75,.65),(1,.02)):
        for u in (-1,0,1): V.append(p+d*l*L+s*u*w*W+n*(abs(u)*w*W*fold-.12*L*l*l)); C.append(np.array(col)*(1.0+.18*(u==0)-.1*(l>.7)))
    cb.add(V,[(i*3+j,(i+1)*3+j,(i+1)*3+j+1,i*3+j+1) for i in range(4) for j in range(2)],np.array(C))
def twig(cb,a,b,r,col):
    d=b-a; s=np.cross(d,[0,0,1.]); s/=np.linalg.norm(s)+1e-9; t=np.cross(s,d); t/=np.linalg.norm(t)+1e-9
    R=[np.array([np.cos(k*np.pi/2)*s+np.sin(k*np.pi/2)*t for k in range(4)])*q for q in (r,r*.6)]; cb.add(np.concatenate([a+R[0],b+R[1]]),[(k,(k+1)%4,4+(k+1)%4,4+k) for k in range(4)],np.array(col))
def ray_shade(cb):
    # approximate depth shading: things deep inside the cluster are darker
    v=np.concatenate(cb.v); z=v[:,2]; return .55+.45*sstep(np.percentile(z,3),np.percentile(z,75),z)
def cards(kind):
    out=[]
    for i in range(4):
        reset(); s=bpy.context.scene; s.render.film_transparent=True; s.cycles.samples=24; s.cycles.use_denoising=False; s.render.resolution_x=s.render.resolution_y=512; s.cycles.filter_width=1.0
        rg=np.random.default_rng(i*7+{'blossom':1,'green':50,'cedar':90}[kind]); cb=CB()
        if kind=='blossom':
            for _ in range(7):
                a=rg.uniform(0,6.28); twig(cb,np.array([0,0,-.15]),np.array([np.cos(a)*.75,np.sin(a)*.75,rg.uniform(-.2,.1)]),.016,(.16,.10,.09))
            for _ in range(95):
                q=rg.normal(0,1,3); q/=np.linalg.norm(q); q[2]=abs(q[2])*.8-.15; p=q*np.array([.78,.78,.4])*rg.uniform(.3,1.0)**.5; flower(cb,p,q+np.array([0,0,.6])+rg.normal(0,.3,3),rg.uniform(.125,.175),rg)
            for _ in range(9):
                a=rg.uniform(0,6.28); d=np.array([np.cos(a),np.sin(a),.3]); leaf(cb,d*rg.uniform(.45,.7),d,np.array([0,0,1.]),.24,.055,(.30,.17,.09))
        elif kind=='green':
            for _ in range(8):
                a=rg.uniform(0,6.28); twig(cb,np.array([0,0,-.2]),np.array([np.cos(a)*.7,np.sin(a)*.7,0]),.018,(.12,.09,.06))
            for _ in range(130):
                a=rg.uniform(0,6.28); d=np.array([np.cos(a),np.sin(a),rg.uniform(-.3,.4)]); p=d*rg.uniform(.05,.68)+np.array([0,0,rg.uniform(-.25,.3)]); g=np.array([.10,.21,.035])*rg.uniform(.6,1.5)+np.array([.05,.03,0])*rg.uniform(0,1.2); leaf(cb,p,d+rg.normal(0,.3,3),np.array([0,0,1.])+rg.normal(0,.35,3),rg.uniform(.22,.34),rg.uniform(.055,.09),g)
        else:
            for b in range(9):
                a=-np.pi/2+(b-4)*.30+rg.normal(0,.08); d=np.array([np.cos(a),np.sin(a),0]); o=np.array([0,.85,0]); L=rg.uniform(1.2,1.7); twig(cb,o,o+d*L,.014,(.13,.08,.05))
                for k in range(60):
                    t=k/60; p=o+d*L*t; 
                    for sg in (-1,1):
                        q=np.array([d[0]*np.cos(sg*.9)-d[1]*np.sin(sg*.9),d[0]*np.sin(sg*.9)+d[1]*np.cos(sg*.9),rg.uniform(-.3,.5)]); leaf(cb,p,q,np.array([0,0,1.]),(1-t*.7)*.26,.014,np.array([.045,.095,.032])*rg.uniform(.6,1.6))
        sh=ray_shade(cb); c=np.concatenate(cb.c)*sh[:,None]; cb.c=[c]
        o=cb.obj(emis('a',None,vcol=True)); bpy.ops.object.camera_add(location=(0,0,5)); cam=bpy.context.object; cam.data.type='ORTHO'; cam.data.ortho_scale=2.0; s.camera=cam
        r=[]
        for nm in ('a','n'):
            if nm=='n': o.data.materials[0]=emis('n',None,normal=True)
            s.render.filepath=f'{TMP}/card_{kind}_{i}_{nm}.png'; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; bpy.ops.render.render(write_still=True); r.append(load_img(s.render.filepath))
        out.append(r)
    A=np.zeros((1024,1024,4),np.float32); M=np.zeros((1024,1024,4),np.float32)
    for i,(a,n) in enumerate(out):
        y,x=i//2*512,i%2*512; A[y:y+512,x:x+512]=a; M[y:y+512,x:x+512]=n
    return A,M
def dilate(a,it=24):
    # bleed colour under transparent texels to stop dark mip halos
    from scipy.ndimage import distance_transform_edt
    m=a[...,3]>.35; i=distance_transform_edt(~m,return_distances=False,return_indices=True); r=a.copy(); r[...,:3]=a[i[0],i[1],:3]; return r
def do_cards():
    for k in ('blossom','green','cedar'):
        A,M=cards(k); A=dilate(A); M[...,3]=A[...,3]*0+M[...,3]; M=dilate(M); save_webp(A,f'tree/{k}_a.webp',90); save_webp(M[...,:3],f'tree/{k}_n.webp',85)
    # palm frond card: one frond along +v
    reset(); s=bpy.context.scene; s.render.film_transparent=True; s.cycles.samples=24; s.render.resolution_x=256; s.render.resolution_y=1024; rg=np.random.default_rng(4); cb=CB(); twig(cb,np.array([0,-2,0]),np.array([0,1.98,0]),.03,(.36,.33,.14))
    for k in range(95):
        t=k/95; y=-1.72+3.6*t; L=.62*np.sin(np.pi*(t*.86+.12))**.7+.03
        for sg in (-1,1):
            an=.95-.5*t+rg.normal(0,.05); d=np.array([sg*np.sin(an),np.cos(an),rg.uniform(-.1,.25)]); leaf(cb,np.array([0,y,.01*(k%5)]),d,np.array([0,0,1.]),L*rg.uniform(.85,1.1),.026,lerp(np.array([.11,.20,.03]),np.array([.30,.34,.07]),rg.uniform(0,.6)*t+.1)*rg.uniform(.75,1.2),.5)
    o=cb.obj(emis('a',None,vcol=True)); bpy.ops.object.camera_add(location=(0,0,5)); c=bpy.context.object; c.data.type='ORTHO'; c.data.ortho_scale=4; s.camera=c; s.render.image_settings.color_mode='RGBA'; s.render.filepath=TMP+'/frond.png'; bpy.ops.render.render(write_still=True)
    save_webp(dilate(load_img(TMP+'/frond.png')),'tree/frond_a.webp',90)

# ---------------- space colonisation ----------------
def colonise(attr, trunk, step=.24, infl=3.2, kill=.42, it=260, rg=None, trop=(0,0,.05)):
    P=[np.array(p,float) for p in trunk]; par=[-1]+list(range(len(trunk)-1)); A=attr.copy()
    for _ in range(it):
        if not len(A): break
        t=cKDTree(np.array(P)); d,i=t.query(A); k=d<infl
        if not k.any(): infl*=1.3; continue
        D={}
        for a,j in zip(A[k],i[k]): v=a-P[j]; D.setdefault(j,np.zeros(3)); D[j]+=v/np.linalg.norm(v)
        new=0
        for j,v in D.items():
            v=v/(np.linalg.norm(v)+1e-9)+np.array(trop)+rg.normal(0,.10,3); q=P[j]+v/np.linalg.norm(v)*step
            if t.query(q)[0]<step*.45: continue
            P.append(q); par.append(j); new+=1
        d,_=cKDTree(np.array(P)).query(A); A=A[d>kill]
        if not new: break
    return np.array(P),np.array(par)
def radii(P,par,tip,e=2.4,r0=None):
    n=len(P); ch=np.zeros(n); r=np.zeros(n); kids=[[] for _ in range(n)]
    for i in range(n-1,0,-1): 
        if not kids[i]: r[i]=tip
        else: r[i]=sum(r[k]**e for k in kids[i])**(1/e)+.0012
        kids[par[i]].append(i)
    r[0]=sum(r[k]**e for k in kids[0])**(1/e); return r,kids
def branches(mb,P,par,r,kids,minr,sides=lambda r:8 if r>.16 else 5 if r>.05 else 3, thin=1):
    # follow the thickest child so every limb is one continuous tube
    st=[(0,None)]
    while st:
        i,p0=st.pop(); ch=[p0] if p0 is not None else []; ch.append(i)
        while kids[i]:
            ks=sorted(kids[i],key=lambda k:-r[k]); 
            for k in ks[1:]:
                if r[k]>=minr: st.append((k,i))
            if r[ks[0]]<minr: break
            i=ks[0]; ch.append(i)
        if len(ch)<2: continue
        c=ch if len(ch)<4 else [ch[0]]+ch[1:-1][::thin]+[ch[-1]]
        R=r[c].copy(); 
        if p0 is not None: R[0]=min(R[0],R[1]*1.25)
        R[-1]*=.6
        mb.tube(P[c],R,'bark',sides(R.max()),cap=False,vscale=.6)
def cardset(P,sel,size,rg,center,flat=.5):
    """returns per-card centre, normal-ish orientation, size, atlas tile"""
    out=[]
    for i in sel:
        n=(P[i]-center); n=n/(np.linalg.norm(n)+1e-9)+rg.normal(0,.55,3)+np.array([0,0,flat]); out.append((P[i]+rg.normal(0,size*.12,3),n/np.linalg.norm(n),size*rg.uniform(.8,1.25),rg.integers(0,4)))
    return out
def add_cards(mb,cs,mat,rg,hang=False):
    for p,n,s,t in cs:
        R=rot(n,rg.uniform(0,6.28)) if not hang else hang_rot(n,rg); q=np.array([[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]])*s*.5; u0,v0=(t%2)*.5,(1-t//2)*.5
        # bend: raise the middle a little with 2 crossed triangles is not worth the vertices
        mb.add(q@R+p,[(0,1,2,3)],[[(u0,v0),(u0+.5,v0),(u0+.5,v0+.5),(u0,v0+.5)]],mat)
def hang_rot(n,rg):
    h=np.array([n[0],n[1],0]); h/=np.linalg.norm(h)+1e-9; out=h*.8+np.array([0,0,-.62]); out/=np.linalg.norm(out); y=-out; x=np.cross([0,0,1.],h); z=np.cross(x,y); return np.stack([x,y,z])
def spec(kind,seed):
    rg=np.random.default_rng(seed)
    def fill(n,f):
        o=[]; 
        while len(o)<n:
            p=rg.uniform(-1,1,3); 
            if f(p): o.append(p)
        return np.array(o)
    if kind=='cherry':
        H=rg.uniform(7.4,9.2); W=rg.uniform(5.2,6.4); lobes=[np.array([*(rg.uniform(-.55,.55,2)),rg.uniform(-.35,.45)]) for _ in range(8)]
        a=fill(3200,lambda p: any(((p-l)**2/np.array([.22,.22,.13])).sum()<1 for l in lobes) and p[2]>-.62-.1*np.hypot(p[0],p[1])); a=a*np.array([W,W,3.7])+np.array([0,0,H-3.3])
        ln=rg.uniform(-.5,.5,2); tr=[(ln[0]*z**1.4*.25,ln[1]*z**1.4*.25,z) for z in np.arange(0,1.6,.24)]
        return a,tr,dict(tip=.011,mat='blossom',c=np.array([0,0,H-4.2]),size=(1.08,2.3),n=(1050,210),R=None)
    if kind=='broad':
        H=rg.uniform(11,14); W=5.4; lobes=[np.array([*(rg.uniform(-.5,.5,2)),rg.uniform(-.5,.5)]) for _ in range(9)]
        a=fill(2800,lambda p: any(((p-l)**2/np.array([.2,.2,.12])).sum()<1 for l in lobes))*np.array([W,W,4.6])+np.array([0,0,H-4.4]); tr=[(.1*np.sin(z),.1*np.cos(z),z) for z in np.arange(0,H-8.6,.35)]
        return a,tr,dict(tip=.013,mat='green',c=np.array([0,0,H-5]),size=(1.7,3.1),n=(1000,200))
    if kind=='cedar':
        H=rg.uniform(16,20); a=fill(2400,lambda p:np.hypot(p[0],p[1])<(1-(p[2]+1)/2)**.8*.95+.04)*np.array([2.7,2.7,H*.42])+np.array([0,0,H*.56]); tr=[(.05*np.sin(z),0,z) for z in np.arange(0,H*.93,.4)]
        return a,tr,dict(tip=.011,mat='cedar',c=np.array([0,0,H*.35]),size=(2.0,3.3),n=(780,190),hang=True)
def palm(seed,lod):
    rg=np.random.default_rng(seed); mb=MB(); H=rg.uniform(8.5,12); ln=rg.uniform(1.5,3.2); a=rg.uniform(0,6.28); z=np.linspace(0,1,14 if lod==0 else 6); pts=np.stack([np.cos(a)*ln*z**1.8,np.sin(a)*ln*z**1.8,H*z],1); r=np.interp(z,[0,.06,.2,1],[.34,.22,.17,.12]); mb.tube(pts,r,'palmbark',8 if lod==0 else 4,vscale=.8); top=pts[-1]
    nf=30 if lod==0 else 16
    for k in range(nf):
        az=k*2.39996+rg.normal(0,.1); el=lerp(1.25,-.75,(k/nf)**.9)+rg.normal(0,.06); L=rg.uniform(3.6,4.6)*(1 if k>3 else .7); seg=8 if lod==0 else 4; d=np.array([np.cos(az),np.sin(az),0]); s=np.array([-np.sin(az),np.cos(az),0]); p=top.copy(); rows=[];uv=[]; W=.62 if lod==0 else .8
        for i in range(seg+1):
            t=i/seg; e=el-1.35*t**1.4; dr=d*np.cos(e)+np.array([0,0,np.sin(e)])
            if i: p=p+dr*L/seg
            up=np.cross(s,dr)*-1; up=up if up[2]>0 else -up
            rows.append([p-s*W+up*-.16,p.copy(),p+s*W+up*-.16]); uv.append([(0,t),(.5,t),(1,t)])
        mb.grid(np.array(rows),'frond',np.array(uv))
    if lod==0:
        for k in range(5): b=k*1.256; mb.lathe(top+np.array([np.cos(b)*.24,np.sin(b)*.24,-.35]),[(.02,-.17),(.13,-.06),(.14,.04),(.02,.17)],'coco',6)
    return mb,top-np.array([0,0,1.5])
def build(kind,seed):
    """returns MB for LOD0 and LOD1 and the crown centre"""
    if kind=='palm': a,c=palm(seed,0); b,_=palm(seed,1); return a,b,c
    rg=np.random.default_rng(seed+99); A,tr,sp=spec(kind,seed); P,par=colonise(A,tr,rg=rg); r,kids=radii(P,par,sp['tip']); r[:3]*=[1.55,1.2,1.05]; out=[]
    tips=np.where((r<.035)&(P[:,2]>tr[-1][2]*.6))[0] if kind!='cedar' else np.where((r<.05)&(np.hypot(P[:,0],P[:,1])>.5))[0]
    for lod in (0,1):
        mb=MB(); branches(mb,P,par,r,kids,.018 if lod==0 else .055,(lambda q:9 if q>.16 else 5 if q>.05 else 3) if lod==0 else (lambda q:5 if q>.12 else 3),1 if lod==0 else 3)
        n=min(sp['n'][lod],len(tips)); add_cards(mb,cardset(P,rg.choice(tips,n,replace=False),sp['size'][lod],rg,sp['c'],.5 if kind=='cherry' else .7),sp['mat'],rg,sp.get('hang',False)); out.append(mb); print(kind,seed,'lod',lod,'tris',mb.tris(),'nodes',len(P))
    return out[0],out[1],sp['c']

def finish(mb,name,c):
    """soft round normals on foliage + baked crown occlusion in vertex colour"""
    o=mb.obj(name); me=o.data; n=len(me.loops); vi=np.empty(n,np.int32); me.loops.foreach_get('vertex_index',vi); co=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); nr=np.empty(n*3); me.loops.foreach_get('normal',nr); nr=nr.reshape(-1,3)
    mi=np.empty(len(me.polygons),np.int32); me.polygons.foreach_get('material_index',mi); lt=np.empty(len(me.polygons),np.int32); me.polygons.foreach_get('loop_total',lt); lm=np.repeat(mi,lt); fol=np.isin(lm,[i for i,m in enumerate(me.materials) if m.name not in('bark','palmbark','coco')]); p=co[vi]; d=p-c; ex=np.abs(co[np.unique(vi[fol])]-c).max(0); q=np.linalg.norm(d/ex,axis=1); dn=d/(np.linalg.norm(d,axis=1)[:,None]+1e-9); dn[:,2]=dn[:,2]*.8+.25
    nr[fol]=nr[fol]*(np.sign((nr[fol]*dn[fol]).sum(1))[:,None])*.35+dn[fol]; nr/=np.linalg.norm(nr,axis=1)[:,None]; me.normals_split_custom_set(nr.tolist())
    ao=np.where(fol,.42+.58*sstep(.15,.95,q)*(.75+.25*sstep(-.6,.5,d[:,2]/ex[2])),np.where(p[:,2]<c[2],.85,.45)); ca=me.color_attributes.new('Col','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=ca; ca.data.foreach_set('color',np.stack([ao,ao,ao,fol.astype(float)],1).astype(np.float32).ravel()); return o

TREES={'cherry0':('cherry',3),'cherry1':('cherry',14),'cedar0':('cedar',5),'palm0':('palm',2),'palm1':('palm',9),'broad0':('broad',6)}
CARD={'blossom':'blossom_a','green':'green_a','cedar':'cedar_a','frond':'frond_a'}
def impostor(name,o,res=256):
    s=bpy.context.scene; co=np.array([v.co for v in o.data.vertices]); lo,hi=co.min(0),co.max(0); C=np.array([0,0,(hi[2]+lo[2])/2]); R=np.linalg.norm(co-C,axis=1).max()*1.01
    s.render.film_transparent=True; s.cycles.samples=20; s.cycles.use_denoising=False; s.cycles.transparent_max_bounces=48; s.render.resolution_x=s.render.resolution_y=res; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    bark={'bark':'bark_a','palmbark':'bark_a'}
    def mats(normal):
        for m in o.data.materials:
            m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); N=nt.nodes.new; L=nt.links.new; out=N('ShaderNodeOutputMaterial'); e=N('ShaderNodeEmission'); img=None; f=(CARD.get(m.name) and 'tree/'+CARD[m.name]) or (m.name in bark and 'tex/bark_a')
            if f: img=N('ShaderNodeTexImage'); img.image=bpy.data.images.load(f'{OUT}/{f}.webp',check_existing=True); img.image.colorspace_settings.name='Non-Color'; img.image.alpha_mode='CHANNEL_PACKED'
            if normal: g=N('ShaderNodeNewGeometry'); a=N('ShaderNodeAttribute'); a.attribute_name='NN'; L(a.outputs['Color'],e.inputs[0])
            elif img: a=N('ShaderNodeVertexColor'); a.layer_name='Col'; mx=N('ShaderNodeVectorMath'); mx.operation='MULTIPLY'; L(a.outputs[0],mx.inputs[0]); L(img.outputs[0],mx.inputs[1]); L(mx.outputs[0],e.inputs[0])
            else: e.inputs[0].default_value=(.2,.13,.06,1)
            if m.name in CARD: t=N('ShaderNodeBsdfTransparent'); mix=N('ShaderNodeMixShader'); gt=N('ShaderNodeMath'); gt.operation='GREATER_THAN'; gt.inputs[1].default_value=.4; L(img.outputs[1],gt.inputs[0]); L(gt.outputs[0],mix.inputs[0]); L(t.outputs[0],mix.inputs[1]); L(e.outputs[0],mix.inputs[2]); L(mix.outputs[0],out.inputs[0])
            else: L(e.outputs[0],out.inputs[0])
    me=o.data; n=len(me.loops); nr=np.empty(n*3); me.loops.foreach_get('normal',nr); ca=me.color_attributes.new('NN','FLOAT_COLOR','CORNER'); ca.data.foreach_set('color',np.concatenate([nr.reshape(-1,3)*.5+.5,np.ones((n,1))],1).astype(np.float32).ravel())
    bpy.ops.object.camera_add(); cam=bpy.context.object; cam.data.type='ORTHO'; cam.data.ortho_scale=2*R; cam.data.clip_end=500; s.camera=cam; AT=[np.zeros((3*res,8*res,4),np.float32) for _ in range(2)]
    for w in (0,1):
        mats(w)
        for e,el in enumerate((6,34,68)):
            for a in range(8):
                az=a*math.pi/4; E=math.radians(el); d=Vector((math.cos(az)*math.cos(E),math.sin(az)*math.cos(E),math.sin(E))); cam.location=Vector(C)+d*100; cam.rotation_euler=(d).to_track_quat('Z','Y').to_euler(); s.render.filepath=f'{TMP}/imp_{name}.png'; bpy.ops.render.render(write_still=True); AT[w][e*res:(e+1)*res,a*res:(a+1)*res]=load_img(s.render.filepath)
    al=AT[0][...,3].copy(); A=dilate(AT[0]); A[...,3]=al; M=dilate(AT[1]); save_webp(A,f'tree/imp_{name}_a.webp',84); save_webp(M[...,:3],f'tree/imp_{name}_n.webp',78); return dict(R=float(R),cz=float(C[2]))
if which=='cards': do_cards()
elif which!='all':
    reset(); kind,seed=TREES[which]; a,b,c=build(kind,seed); oa=finish(a,which+'_0',c); ob=finish(b,which+'_1',c); export([oa,ob],f'tree/{which}.glb'); ob.hide_render=True
    json.dump(impostor(which,oa),open(f'{TMP}/imp_{which}.json','w'))
