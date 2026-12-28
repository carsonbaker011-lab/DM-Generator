"""Shared helpers for the Blender asset pipeline (run with Blender's Python / the bpy module)."""
import bpy, os, sys, math
import numpy as np
from mathutils import Vector
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets')
TMP = os.environ.get('SKY_TMP', '/tmp/skyglide'); os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'
    return s

class MB:
    """Mesh builder: collects geometry (Z up, metres) with UVs in metres, one material name per face."""
    def __init__(self): self.v=[]; self.f=[]; self.uv=[]; self.m=[]; self.n=0; self.smooth=[]
    def add(self, v, f, uv, mat, smooth=False):
        v=np.asarray(v,float); self.v.append(v)
        for q,u in zip(f,uv):
            self.f.append([i+self.n for i in q]); self.uv.append(u); self.m.append(mat); self.smooth.append(smooth)
        self.n+=len(v)
    def box(self, c, s, mat, rot=0, tilt=0, taper=1.0):
        x,y,z=[d/2 for d in s]
        P=np.array([[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x*taper,-y*taper,z],[x*taper,-y*taper,z],[x*taper,y*taper,z],[-x*taper,y*taper,z]])
        F=[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7),(3,2,1,0)]
        ax=[(0,2),(1,2),(0,2),(1,2),(0,1),(0,1)]
        off=np.random.rand(2)*3
        long=int(np.argmax(s)); uv=[]
        for q,a in zip(F,ax):
            o=[]
            for i in q:
                u,w=P[i][a[0]]+off[0],P[i][a[1]]+off[1]
                o.append((w,u) if a[1]==long else (u,w))   # wood grain runs along the longest side
            uv.append(o)
        if tilt:
            ct,st=math.cos(tilt),math.sin(tilt); P=P@np.array([[ct,0,-st],[0,1,0],[st,0,ct]])
        cr,sr=math.cos(rot),math.sin(rot); P=P@np.array([[cr,sr,0],[-sr,cr,0],[0,0,1]])
        self.add(P+np.array(c),F,uv,mat)
    def tube(self, pts, radii, mat, sides=8, cap=True, vscale=1.0):
        pts=np.asarray(pts,float); k=len(pts); radii=np.broadcast_to(radii,(k,)).astype(float)
        T=np.gradient(pts,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9
        up=np.array([0,0,1.]) if abs(T[0][2])<.9 else np.array([1.,0,0])
        N=np.cross(T[0],up); N/=np.linalg.norm(N); V=[]; L=0; Ls=[]
        for i in range(k):
            N=N-T[i]*N.dot(T[i]); N/=np.linalg.norm(N)+1e-9; B=np.cross(T[i],N)
            a=np.arange(sides)*2*np.pi/sides
            V.append(pts[i]+radii[i]*(np.cos(a)[:,None]*N+np.sin(a)[:,None]*B))
            if i: L+=np.linalg.norm(pts[i]-pts[i-1])
            Ls.append(L)
        V=np.concatenate(V); F=[];U=[]; circ=max(1,round(2*np.pi*radii.max()*vscale))
        for i in range(k-1):
            for j in range(sides):
                j2=(j+1)%sides; F.append((i*sides+j,i*sides+j2,(i+1)*sides+j2,(i+1)*sides+j))
                U.append([(j/sides*circ,Ls[i]*vscale),((j+1)/sides*circ,Ls[i]*vscale),((j+1)/sides*circ,Ls[i+1]*vscale),(j/sides*circ,Ls[i+1]*vscale)])
        if cap:
            F.append(tuple(range(sides))[::-1]); U.append([(0,0)]*sides)
            F.append(tuple((k-1)*sides+j for j in range(sides))); U.append([(0,0)]*sides)
        self.add(V,F,U,mat,True)
    def lathe(self, c, prof, mat, sides=16):
        c=np.array(c,float); a=np.arange(sides)*2*np.pi/sides
        V=np.concatenate([np.stack([r*np.cos(a),r*np.sin(a),np.full(sides,z)],1) for r,z in prof])+c
        F=[];U=[]
        for i in range(len(prof)-1):
            for j in range(sides):
                j2=(j+1)%sides; F.append((i*sides+j,i*sides+j2,(i+1)*sides+j2,(i+1)*sides+j))
                r=max(prof[i][0],prof[i+1][0])*2*np.pi
                U.append([(j/sides*r,prof[i][1]),((j+1)/sides*r,prof[i][1]),((j+1)/sides*r,prof[i+1][1]),(j/sides*r,prof[i+1][1])])
        self.add(V,F,U,mat,True)
    def grid(self, P, mat, uv=None, smooth=True, flip=False):
        P=np.asarray(P,float); a,b=P.shape[:2]
        if uv is None:
            du=np.concatenate([np.zeros((1,b)),np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=2),0)])
            dv=np.concatenate([np.zeros((a,1)),np.cumsum(np.linalg.norm(np.diff(P,axis=1),axis=2),1)],1); uv=np.stack([du,dv],2)
        F=[];U=[]
        for i in range(a-1):
            for j in range(b-1):
                q=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
                if flip:q=q[::-1]
                F.append([x*b+y for x,y in q]); U.append([tuple(uv[x,y]) for x,y in q])
        self.add(P.reshape(-1,3),F,U,mat,smooth)
    def merge(self, o, pos=(0,0,0), rot=0, s=1):
        cr,sr=math.cos(rot),math.sin(rot); R=np.array([[cr,sr,0],[-sr,cr,0],[0,0,1]])
        for v in o.v: self.v.append(v*s@R+np.array(pos))
        self.f+=[[i+self.n for i in q] for q in o.f]; self.uv+=o.uv; self.m+=o.m; self.smooth+=o.smooth; self.n+=o.n
    def tris(self): return sum(len(f)-2 for f in self.f)
    def obj(self, name):
        V=np.concatenate(self.v); me=bpy.data.meshes.new(name); me.from_pydata(V.tolist(),[],self.f)
        ul=me.uv_layers.new(name='UVMap'); ul.data.foreach_set('uv',np.array([c for f in self.uv for p in f for c in p],np.float32))
        names=sorted(set(self.m)); idx={n:i for i,n in enumerate(names)}
        for n in names: me.materials.append(bpy.data.materials.get(n) or bpy.data.materials.new(n))
        me.polygons.foreach_set('material_index',[idx[m] for m in self.m]); me.polygons.foreach_set('use_smooth',self.smooth)
        me.update(); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); return o

def bake_ao(o, samples=48, dist=6.0, glow=None, gamma=1.0, ground=True):
    """Ray-traced ambient occlusion from Cycles into vertex colours. Alpha = lantern glow."""
    s=bpy.context.scene; me=o.data
    ca=me.color_attributes.new('Col','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=ca
    s.cycles.samples=samples
    if s.world is None: s.world=bpy.data.worlds.new('w')
    s.world.light_settings.distance=dist
    g=None
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=400,location=(0,0,-.02)); g=bpy.context.object
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
    if g: bpy.data.objects.remove(g)
    n=len(ca.data); c=np.empty(n*4,np.float32); ca.data.foreach_get('color',c); c=c.reshape(-1,4)
    a=np.clip(c[:,:3],0,1)**gamma; vi=np.empty(n,np.int32); me.loops.foreach_get('vertex_index',vi)
    gl=np.zeros(n)
    if glow is not None and len(glow):
        co=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)[vi]
        for L in glow: gl+=1.0/(1+((co-np.array(L))**2).sum(1)*.35)
    c[:,:3]=a; c[:,3]=np.clip(gl,0,1); ca.data.foreach_set('color',c.ravel()); me.update()

def export(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    p=os.path.join(OUT,name)
    bpy.ops.export_scene.gltf(filepath=p,export_format='GLB',use_selection=True,export_yup=True,export_animations=False,
        export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_materials='EXPORT',export_image_format='NONE')
    print('EXPORT',name,os.path.getsize(p)//1024,'KB',sum(len(o.data.polygons) for o in objs),'polys')

# ---------- noise ----------
def fft_noise(n, beta=2.0, seed=0, lo=1, hi=None, aniso=(1,1)):
    r=np.random.default_rng(seed); fx=np.fft.fftfreq(n)*n; k=np.hypot(fx[:,None]*aniso[0],fx[None]*aniso[1]); k[0,0]=1
    a=k**(-beta/2); a[k<lo]=0
    if hi: a*=np.exp(-(k/hi)**2)
    a[0,0]=0; z=np.fft.ifft2(np.fft.fft2(r.standard_normal((n,n)))*a).real; return (z-z.mean())/z.std()
def worley(n, cells, seed=0, k=2, jitter=1.0, stretch=1):
    from scipy.spatial import cKDTree
    r=np.random.default_rng(seed); g=np.stack(np.meshgrid(np.arange(cells),np.arange(cells),indexing='ij'),-1).reshape(-1,2)
    p=(g+.5+(r.random(g.shape)-.5)*jitter)/cells%1; t=cKDTree(p,boxsize=1)
    y,x=np.mgrid[0:n,0:n]/n; d,i=t.query(np.stack([y,x],-1).reshape(-1,2),k=k,workers=-1); return d.reshape(n,n,k)*cells,i.reshape(n,n,k)
def sstep(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def n01(x): return np.clip((x-np.percentile(x,1))/(np.percentile(x,99)-np.percentile(x,1)),0,1)
def lerp(a,b,t): return a+(b-a)*t
def ramp(t, stops):
    xs=[s[0] for s in stops]; return np.stack([np.interp(t,xs,[s[1][c] for s in stops]) for c in range(3)],-1)
def normal_from_height(h, strength, wrap=True):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))/2*strength; dy=(np.roll(h,-1,0)-np.roll(h,1,0))/2*strength
    n=np.stack([-dx,dy,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
def save_webp(a, path, q=88, lossless=False):
    from PIL import Image
    a=np.clip(a*255+.5,0,255).astype(np.uint8); os.makedirs(os.path.dirname(os.path.join(OUT,path)),exist_ok=True)
    Image.fromarray(a).save(os.path.join(OUT,path),quality=q,lossless=lossless,method=5,exact=True)
def load_img(p):
    from PIL import Image
    return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)/255
