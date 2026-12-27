"""Toe-tap rhythm reel, modelled entirely in code (Blender/bpy + SDF meshes).
usage: python scene.py OUTDIR job [job...]   (jobs: plate pads notes hud snowman feet stars)
World units: 1 = 100 px on the lane plane (y=0). px(x,y) maps reel pixels to world."""
import bpy, sys, math, os, random
import numpy as np
from mathutils import Matrix, Vector
OUT=sys.argv[1]; JOBS=sys.argv[2:]; Q=float(os.environ.get('Q','1')); os.makedirs(OUT,exist_ok=True)
W,H=1080,1920; CZ=2.6; D=30
def X(px): return (px-540)/100
def Z(py): return (1110-py)/100
def ground(px,py):           # point on the ground seen at pixel -> (x,y,scale px/unit)
    d=CZ*3000/(py-850); return (px-540)*d/3000, d-D, 3000/d
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in(0,2,4)]
    return tuple(((v+.055)/1.055)**2.4 if v>.04045 else v/12.92 for v in c)
LIME,CYAN,PINK=lin('a8f52a'),lin('2fe0ff'),lin('ff35a8'); GOLD=lin('ffcf3a'); NAVY=lin('0d0b35'); CREAM=lin('fff3d6'); RED=lin('d80f3c')

bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'
cy.use_denoising=True; cy.max_bounces=6; cy.diffuse_bounces=3; cy.glossy_bounces=3; cy.transmission_bounces=4; cy.caustics_reflective=cy.caustics_refractive=False
cy.sample_clamp_indirect=4; cy.use_adaptive_sampling=True
sc.render.resolution_x,sc.render.resolution_y=W,H
sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.color_depth='16'
sc.view_settings.view_transform='Standard'; sc.render.use_persistent_data=True
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
cam.sensor_fit='HORIZONTAL'; cam.sensor_width=36; cam.lens=36*D/10.8; cam.shift_y=(1.5-CZ)/10.8; cam.clip_end=1000
co.location=(0,-D,CZ); co.rotation_euler=(math.pi/2,0,0)

# ---------- materials ----------
_m={}
def mat(name,col,rough=.4,emit=0,sss=0,metal=0,coat=0,bump=0,bscale=20,attr=None,alpha=1,spec=.5,tint=None):
    if name in _m: return _m[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    I=b.inputs; I['Base Color'].default_value=(*col,1); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal
    I['Specular IOR Level'].default_value=spec; I['Coat Weight'].default_value=coat; I['Alpha'].default_value=alpha
    if emit: I['Emission Color'].default_value=(*(tint or col),1); I['Emission Strength'].default_value=emit
    if sss: I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(1,.35,.2); I['Subsurface Scale'].default_value=.12
    if attr:
        a=nt.nodes.new('ShaderNodeAttribute'); a.attribute_name=attr; nt.links.new(a.outputs['Color'],I['Base Color'])
    if bump:
        n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=bscale; n.inputs['Detail'].default_value=5
        t=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(t.outputs['Object'],n.inputs['Vector'])
        p=nt.nodes.new('ShaderNodeBump'); p.inputs['Strength'].default_value=bump; p.inputs['Distance'].default_value=.05
        nt.links.new(n.outputs[0],p.inputs['Height']); nt.links.new(p.outputs['Normal'],I['Normal'])
    _m[name]=m; return m
# ---------- geometry helpers ----------
def coll(n):
    c=bpy.data.collections.get(n)
    if not c: c=bpy.data.collections.new(n); sc.collection.children.link(c)
    return c
def obj(name,verts,faces,m,c,smooth=True,loc=(0,0,0),bevel=0,seg=3,col=None):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(map(float,v)) for v in verts] if not isinstance(verts,np.ndarray) else verts.tolist(),[],faces if not isinstance(faces,np.ndarray) else faces.tolist())
    me.update()
    if smooth: me.shade_smooth()
    if col is not None:
        a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[col,np.ones(len(col))].astype('f').ravel())
    if m: me.materials.append(m)
    o=bpy.data.objects.new(name,me); o.location=loc; coll(c).objects.link(o)
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=seg; b.limit_method='ANGLE'
    return o
def prism(name,pts,y0,y1,m,c,bevel=.04,loc=(0,0,0),seg=3):   # polygon in XZ (ccw) extruded in Y
    n=len(pts); v=[(x,y0,z) for x,z in pts]+[(x,y1,z) for x,z in pts]
    f=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    o=obj(name,v,f,m,c,True,loc,bevel,seg); return o
def octo(x0,z0,x1,z1,k): return [(x0+k,z0),(x1-k,z0),(x1,z0+k),(x1,z1-k),(x1-k,z1),(x0+k,z1),(x0,z1-k),(x0,z0+k)]
def tube(name,pts,r,m,c,closed=False):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=4; s=cu.splines.new('POLY'); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q,1)
    s.use_cyclic_u=closed; cu.materials.append(m); o=bpy.data.objects.new(name,cu); coll(c).objects.link(o); return o
def ball(name,loc,r,m,c,scale=(1,1,1),n=32,rot=None):
    import bmesh
    me=bpy.data.meshes.new(name); b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=n,v_segments=n//2,radius=r); b.to_mesh(me); b.free(); me.shade_smooth(); me.materials.append(m)
    o=bpy.data.objects.new(name,me); o.location=loc; o.scale=scale; coll(c).objects.link(o)
    if rot: o.rotation_euler=rot
    return o
def lathe(name,prof,m,c,loc=(0,0,0),n=64,wob=None,col=None):
    v=[];f=[];cc=[]
    for i,(r,z) in enumerate(prof):
        for j in range(n):
            a=2*math.pi*j/n; rr=r*(1+(wob(a,z) if wob else 0)); v.append((rr*math.cos(a),rr*math.sin(a),z))
            if col: cc.append(col(a,z))
    for i in range(len(prof)-1):
        for j in range(n): f.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
    return obj(name,v,f,m,c,True,loc,col=np.array(cc) if col else None)
FONT={k:v.split() for k,v in {
'A':'01110 10001 10001 11111 10001 10001 10001','B':'11110 10001 10001 11110 10001 10001 11110','C':'01111 10000 10000 10000 10000 10000 01111',
'D':'11110 10001 10001 10001 10001 10001 11110','E':'11111 10000 10000 11110 10000 10000 11111','F':'11111 10000 10000 11110 10000 10000 10000',
'G':'01111 10000 10000 10011 10001 10001 01111','H':'10001 10001 10001 11111 10001 10001 10001','I':'11111 00100 00100 00100 00100 00100 11111',
'K':'10001 10010 10100 11000 10100 10010 10001','L':'10000 10000 10000 10000 10000 10000 11111','M':'10001 11011 10101 10101 10001 10001 10001',
'N':'10001 11001 11001 10101 10011 10011 10001','O':'01110 10001 10001 10001 10001 10001 01110','P':'11110 10001 10001 11110 10000 10000 10000',
'R':'11110 10001 10001 11110 10100 10010 10001','S':'01111 10000 10000 01110 00001 00001 11110','T':'11111 00100 00100 00100 00100 00100 00100',
'U':'10001 10001 10001 10001 10001 10001 01110','W':'10001 10001 10001 10101 10101 11011 10001','Y':'10001 10001 01010 00100 00100 00100 00100',
'1':'00100 01100 00100 00100 00100 00100 01110','2':'01110 10001 00001 00110 01000 10000 11111','3':'11110 00001 00001 01110 00001 00001 11110',
'!':'00100 00100 00100 00100 00100 00000 00100','?':'01110 10001 00001 00110 00100 00000 00100','/':'00001 00010 00010 00100 01000 01000 10000',
' ':'000 000 000 000 000 000 000'}.items()}
def text(s,px,py,cell,m,c,y=0,depth=None,gap=.0,bevel=.12):
    """voxel lettering centred at pixel (px,py); cell in px"""
    k=cell/100; dep=(depth or cell)/100; wid=sum(len(FONT[ch][0])+1 for ch in s)-1; x0=X(px)-wid*k/2; z0=Z(py)+3.5*k; v=[];f=[]
    def box(ax,az,w):
        n=len(v); g=k*gap/2; q=k*bevel
        a0,a1,b0,b1=ax+g,ax+w-g,az-k+g,az-g
        # chamfered front
        for yy,i in((y,0),(y-dep+q,0),(y-dep,q)):
            v.extend([(a0+i,yy,b0+i),(a1-i,yy,b0+i),(a1-i,yy,b1-i),(a0+i,yy,b1-i)])
        for r in(0,4):
            for j in range(4): f.append((n+r+j,n+r+(j+1)%4,n+r+4+(j+1)%4,n+r+4+j))
        f.append((n+8,n+9,n+10,n+11))
    for ch in s:
        for r,row in enumerate(FONT[ch]):
            for q,b in enumerate(row):
                if b=='1': box(x0+q*k,z0-r*k,k)
        x0+=(len(FONT[ch][0])+1)*k
    return obj('t_'+s,v,f,m,c,False)
def plus(px,py,s,m,c,y=0,dep=.1,bevel=.03):
    t=s/620;S=s/200; p=[(-t,-S),(t,-S),(t,-t),(S,-t),(S,t),(t,t),(t,S),(-t,S),(-t,t),(-S,t),(-S,-t),(-t,-t)]
    return prism('plus',[(X(px)+a,Z(py)+b) for a,b in p],y-dep,y,m,c,bevel)
# ---------- SDF sculpting ----------
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def grid(lo,hi,s):
    ax=[np.arange(l,h,s,dtype='f') for l,h in zip(lo,hi)]; return np.stack(np.meshgrid(*ax,indexing='ij'),-1)
def cone(P,a,b,ra,rb):
    a=np.array(a,'f');b=np.array(b,'f');d=b-a; t=np.clip(((P-a)@d)/(d@d),0,1); return np.linalg.norm(P-a-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t)
def mesh(F,lo,s):
    from skimage.measure import marching_cubes
    v,f,_,_=marching_cubes(F,0,spacing=(s,)*3); return v+np.array(lo),f[:,::-1]
def snowblob(name,balls,m,c,s=.06,k=.15):
    b=np.array(balls); lo=(b[:,:3]-b[:,3:4]).min(0)-.2; hi=(b[:,:3]+b[:,3:4]).max(0)+.2; P=grid(lo,hi,s); F=np.full(P.shape[:3],9.,'f')
    for x,y,z,r in balls: F=smin(F,np.linalg.norm((P-np.array([x,y,z],'f'))*np.array([1,1,1.5],'f'),axis=-1)-r,k)
    v,f=mesh(F,lo,s); return obj(name,v,f,m,c)

# ---------- lights ----------
def area(name,loc,target,size,power,col,c,shadow=True):
    l=bpy.data.lights.new(name,'AREA'); l.size=size; l.energy=power; l.color=col; o=bpy.data.objects.new(name,l); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); coll(c).objects.link(o); o.visible_glossy=(c!='L_base' or name[:3]=='rim'); return o
area('key',(-9,-16,15),(0,0,0),6,3600,(1,.93,.84),'L_base')
area('fill',(12,-18,4),(0,0,0),10,1100,(.55,.7,1),'L_base')
area('rimL',(-9,7,8),(0,0,0),5,1300,(.5,.65,1),'L_base'); area('rimR',(9,7,8),(0,0,0),5,1300,(.65,.55,1),'L_base')
area('hl',(X(300),-1.6,Z(1050)),(X(300),-3,-3),2.4,150,(1,1,1),'L_hitL'); area('hr',(X(782),-1.6,Z(1050)),(X(782),-3,-3),2.4,150,(1,1,1),'L_hitR')
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; nt=w.node_tree; N=nt.nodes; Lk=nt.links
bgA=next(n for n in N if n.type=='BACKGROUND'); outw=next(n for n in N if n.type=='OUTPUT_WORLD'); bgA.inputs[0].default_value=(.22,.32,.7,1)
bgB=N.new('ShaderNodeBackground'); tc=N.new('ShaderNodeTexCoord'); sp=N.new('ShaderNodeSeparateXYZ'); ra=N.new('ShaderNodeValToRGB'); mx=N.new('ShaderNodeMixShader'); lp=N.new('ShaderNodeLightPath')
Lk.new(tc.outputs['Window'],sp.inputs[0]); Lk.new(sp.outputs['Y'],ra.inputs[0]); Lk.new(ra.outputs[0],bgB.inputs[0]); Lk.new(lp.outputs['Is Camera Ray'],mx.inputs[0]); Lk.new(bgA.outputs[0],mx.inputs[1]); Lk.new(bgB.outputs[0],mx.inputs[2]); Lk.new(mx.outputs[0],outw.inputs[0])
e=ra.color_ramp.elements; e[0].position=.5; e[0].color=(*lin('4a62d8'),1); e[1].position=1; e[1].color=(*lin('0a0626'),1); q=e.new(.75); q.color=(*lin('1c1f72'),1)

# ---------- render ----------
def render(name,cols,box=None,film=True,spp=64,scene_light='base',emission=True):
    """show only `cols`; box=(x0,y0,x1,y1) px; writes OUT/name.exr cropped"""
    for c in sc.collection.children:
        c.hide_render = not (c.name in cols or c.name=='L_'+scene_light)
    k=1 if scene_light=='base' else 0
    bgA.inputs[1].default_value=.55*k; bgB.inputs[1].default_value=1*k
    for m in _m.values():      # light passes contain only their own light
        b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); s=b.inputs['Emission Strength']
        if 'e0' not in m: m['e0']=s.default_value
        g=m.get('grp','base'); s.default_value=m['e0'] if (g==scene_light) else 0
    r=sc.render; r.film_transparent=film; cy.samples=max(8,int(spp*Q)); cy.adaptive_threshold=.02
    r.use_border=r.use_crop_to_border=bool(box)
    if box: r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=box[0]/W,box[2]/W,1-box[3]/H,1-box[1]/H
    r.filepath=f'{OUT}/{name}.exr'; bpy.ops.render.render(write_still=True); print('RENDERED',name,flush=True)

snow=mat('snow',lin('e4f1ff'),.75,sss=.25,bump=.25,bscale=9)
LANES={'L':(138,462,LIME),'R':(620,944,CYAN)}

# ================= environment =================
def build_env():
    rnd=random.Random(4); C='env'
    # snow ground: gentle dunes
    n=150; xs=np.linspace(-1,1,n); ds=np.geomspace(5,160,n); v=[];f=[]
    for d in ds:
        for u in xs:
            x=u*d*.42; h=.10*math.sin(x*1.1+d*.7)*math.cos(d*.45)*min(1,d/14)+ (max(0,d-36)*.032*(1+.45*math.sin(x*.13+1)))
            v.append((x,d-D,h-.05))
    for i in range(n-1):
        for j in range(n-1): f.append((i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j))
    obj('ground',v,f,snow,C)
    # low-poly mountains
    mm=mat('mtn',lin('c4e2ff'),.9,emit=.22,tint=lin('9cc4ff')); 
    for cx,pk,wd,d in((-40,640,340,120),(110,700,260,110),(1000,690,280,110),(1130,630,340,120),(330,740,300,140),(760,745,300,140),(545,700,260,150)):
        s=3000/d; bx=(cx-540)/s; hz=CZ+(850-pk)/s; R=wd/s/1.2; k=11; rr=random.Random(cx); v=[(bx,d-D,hz)]; rings=4
        for r in range(1,rings+1):
            for j in range(k):
                a=2*math.pi*(j+.5*(r%2))/k; q=R*r/rings*(1+rr.uniform(-.16,.16)); v.append((bx+q*math.cos(a),d-D+q*math.sin(a),hz*(1-r/rings)*(1+rr.uniform(-.12,.12))+ -1*(r==rings)))
        f=[(0,1+(j+1)%k,1+j)for j in range(k)]
        for r in range(rings-1):
            for j in range(k):
                a,b=1+r*k+j,1+r*k+(j+1)%k; f+= [(a,b,b+k),(a,b+k,a+k)]
        obj('m',v,f,mm,C,False)
    # trees
    green=mat('tree',lin('156a63'),.7,bump=.6,bscale=14); trunk=mat('trunk',lin('4a2a1c'),.8)
    bm=[mat(f'bau{i}',c,.25,emit=2.2,coat=.5) for i,c in enumerate((LIME,PINK,GOLD,CYAN))]
    for i,m in enumerate(bm): m['grp']=f's{i}'
    def tree(px,py,hp):
        x,y,s=ground(px,py); h=hp/s; T=5; lathe('trunk',[(.07*h,-.05),(.06*h,.2*h)],trunk,C,(x,y,0),12)
        for t in range(T):
            z0=h*(.1+.17*t); R=h*(.34-.055*t); zt=z0+h*.27; ph=rnd.random()*6
            wob=lambda a,z,ph=ph,z0=z0,zt=zt:(.10*math.cos(9*a+ph))*(1-(z-z0)/(zt-z0))
            lathe('tier',[(R*.3,z0+.03*h),(R*.97,z0),(R,z0+.015*h),(R*.55,z0+(zt-z0)*.45),(R*.05,zt)],green,C,(x,y,0),54,wob)
            wob2=lambda a,z,ph=ph,z0=z0,zt=zt:(.10*math.cos(9*a+ph)+.12*math.sin(5*a+ph))*(1-(z-z0)/(zt-z0))
            lathe('cap',[(R*.80,z0+.052*h),(R*.84,z0+.075*h),(R*.72,z0+.115*h),(R*.42,z0+(zt-z0)*.62),(0.001,zt+.01*h)],snow,C,(x,y,0),54,wob2)
            for b in range(5):
                a=-math.pi*(b+rnd.random())/5; r=R*(1+.10*math.cos(9*a+ph)); ball('b',(x+r*math.cos(a),y+r*math.sin(a),z0+.015*h),.021*h,rnd.choice(bm),C,n=16)
        ball('top',(x,y,h*1.06),.035*h,bm[2],C,n=16)
    for a in((40,1135,330),(-15,1330,470),(1045,1135,340),(1100,1330,480),(-28,1700,560),(1108,1700,580),(105,1085,220),(985,1085,230)): tree(*a)
    # stars
    st=mat('star',(1,1,1),emit=1.6)
    for i in range(90): ball('s',((rnd.uniform(0,1080)-540)/15,170,CZ+(850-rnd.uniform(0,680))/15),rnd.choice((.05,.07,.1)),st,C,n=8)
def build_stage():
    C='stage'; rnd=random.Random(2)
    glass=mat('panel',lin('0b0a33'),.18,coat=.6,spec=.4)
    for k,(x0,x1,col) in LANES.items():
        neon=mat('neon'+k,col,.3,emit=1.25)
        a,b=X(x0),X(x1); t,bt=Z(402),Z(1000); prism('panel',octo(a,bt,b,t,.2),0,.35,glass,C,.05)
        tube('fr',[(x,-.05,z) for x,z in octo(a,bt-.2,b,t,.22)],.045,neon,C,True)
        d=mat('dash'+k,col,.4,emit=.55)
        for i in range(21):
            for x in(a+.17,b-.17): prism('d',octo(x-.035,t-.42-i*.265,x+.035,t-.30-i*.265,.01),-.03,0,d,C,0)
        # snow resting on the frame
        snowblob('fs',[(a+.25+i*(b-a-.5)/15,.1,t+.06+rnd.uniform(-.01,.05),rnd.uniform(.13,.23)) for i in range(16)],snow,C,.035)
        # drift at the base
        snowblob('dr',[(a-.25+i*(b-a+.5)/11,.25,-.08,rnd.uniform(.25,.42)) for i in range(12)],snow,C,.06)
    white=mat('title',lin('f2fbff'),.35,emit=.35,coat=.4); shade=mat('titleshade',lin('3b57d6'),.5)
    text('SNOWMAN',541,214,15.4,white,C,y=-.5,depth=26); text('SNOWMAN',541,214,15.4,shade,C,y=-.12,depth=36,bevel=.02)
    prism('ribbon',octo(X(268),Z(357),X(814),Z(283),.13),-.35,-.05,mat('red',RED,.3,coat=.7),C,.05)
    text('SIA',541,320,7.6,mat('cream',CREAM,.35,emit=.3),C,y=-.33,depth=12)
    g=mat('gold',GOLD,.25,emit=.7,metal=.3)
    for x in(206,876): plus(x,320,48,g,C,-.2,.16)
    snowblob('rs',[(X(290)+i*.225,-.2,Z(283)+.0+rnd.uniform(-.01,.02),rnd.uniform(.07,.13)) for i in range(23)],snow,C,.025,.08)
    # top sign and string lights
    prism('sign',octo(X(372),Z(118),X(710),Z(48),.12),-.3,0,mat('ink',lin('0c0524'),.3,coat=.4),C,.04)
    text('TOE TAP',541,83,5.6,mat('cream',CREAM),C,y=-.29,depth=8)
    wire=mat('wire',lin('0a1030'),.6)
    def cat(x0,x1,z0,z1,sag): 
        return [(X(x0+(x1-x0)*t),-.1,Z(z0+(z1-z0)*t+sag*4*t*(1-t))) for t in np.linspace(0,1,25)]
    n=0
    for seg in(cat(-30,372,20,62,58),cat(710,1110,62,20,58)):
        tube('w',seg,.014,wire,C)
        for i in range(2 if seg[0][0]>-3 and seg[-1][0]<3 else 1,24,4 if abs(seg[0][0])>3 or abs(seg[-1][0])>3 else 5):
            x,y,z=seg[i]; m=mat(f'bulb{n%4}',(LIME,PINK,GOLD,CYAN)[n%4],.15,emit=3,coat=.8); m['grp']=f's{n%4}'
            lathe('cap',[(.045,-.02),(.045,.06),(.001,.07)],wire,C,(x,y,z-.07),12)
            ball('bulb',(x,y,z-.21),.125,m,C,(.85,.85,1.2),n=20); n+=1
def build_pads(state):          # state: off,on (lane colour), pink (on), pinkoff
    C='pads_'+state; pink=state.startswith('pink'); lit=state in('on','pink')
    for k,(x0,x1,col) in LANES.items():
        c=PINK if pink else col; nm=('P' if pink else k)+state
        a,b=X(x0-8),X(x1+8); prism('pad',octo(a,Z(1096),b,Z(1004),.17),-.42,-.02,mat('pad'+str(lit),lin('fff4dc') if lit else lin('0e0628'),.35,emit=.85 if lit else 0,coat=.5),C,.05)
        tube('pf',[(x,-.42,z) for x,z in octo(a+.03,Z(1093),b-.03,Z(1007),.17)],.05,mat('padn'+nm,c,.3,emit=1.6 if lit else 1.2),C,True)
        text({'L':'LEFT','R':'RIGHT'}[k],(x0+x1)/2,1050,6.2,mat('ink',lin('0c0524')) if lit else mat('padt'+nm,c,.3,emit=1.7),C,y=-.40,depth=9)

def job_plate(only_base=bool(os.environ.get('BASE'))):
    build_env(); build_stage(); build_pads('off'); base=['env','stage']
    render('plate_base',base,film=False,spp=140)
    if only_base: return
    for s in('hitL','hitR'): render('plate_'+s,base,film=False,spp=70,scene_light=s)
    for i in range(4): render(f'plate_s{i}',base,film=False,spp=70,scene_light=f's{i}')
def job_pads():
    build_stage()
    for s in('off','on','pinkoff','pink'):
        build_pads(s); render('pad_'+s,['pads_'+s],(100,980,980,1120),spp=64)
def job_notes():
    ink=mat('noteink',lin('0c0524'),.4); wh=mat('wh',(1,1,1),.3,emit=.8)
    for k,(x0,x1,col) in LANES.items():
        cx=(x0+x1)/2
        for kind in('tap','hold','ptap','phold'):
            c=PINK if kind[0]=='p' else col; C=f'n{k}{kind}'; m=mat('note'+(k if kind[0]!='p' else 'P'),c,.22,emit=.55,coat=1)
            dark=mat('noted'+(k if kind[0]!='p' else 'P'),tuple(v*.35 for v in c),.3,emit=.2,coat=.6)
            prism('n',octo(X(cx-131),Z(736),X(cx+131),Z(676),.16),-.42,-.12,m,C,.075,seg=5)
            prism('n2',octo(X(cx-131),Z(748),X(cx+131),Z(694),.16),-.30,-.05,dark,C,.06,seg=4)
            prism('hi',octo(X(cx-108),Z(687),X(cx+108),Z(682),.02),-.435,-.40,wh,C,.01)
            if kind=='tap': plus(cx,708,34,ink,C,-.40,.07,.012)
            elif kind=='ptap':
                p=[(.26*math.sin(t)**3*.75,(13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t))/16*.19) for t in np.linspace(0,-2*math.pi,49)[:-1]]
                prism('h',[(X(cx)+a,Z(708)+b) for a,b in p][::-1],-.47,-.38,wh,C,.02)
            else: text('HOLD',cx,708,4.3,ink,C,y=-.41,depth=5)
            render(f'note_{k}_{kind}',[C],(int(cx)-150,660,int(cx)+150,765),spp=64)
    for nm,c in(('L',LIME),('R',CYAN),('P',PINK)):
        C='trail'+nm; prism('tr',octo(X(490),Z(1200),X(590),Z(700),.03),-.2,-.04,mat('tr'+nm,tuple(v*.3 for v in c),.2,emit=.6,coat=.8,alpha=.86,tint=tuple(v*.55 for v in c)),C,.03)
        tube('te',[(X(490),-.2,Z(1200)),(X(490),-.2,Z(702)),(X(590),-.2,Z(702)),(X(590),-.2,Z(1200))],.025,mat('te'+nm,c,.3,emit=1.6),C)
        prism('tc',octo(X(490),Z(706),X(590),Z(698),.02),-.27,-.05,wh,C,.01); render('trail_'+nm,[C],(470,680,610,1200),spp=48)
def job_hud():
    ink=mat('ink',lin('0c0524'),.3,coat=.4); cream=mat('cream',CREAM,.35,emit=.45); gold=mat('goldt',GOLD,.3,emit=.8)
    for i,(s,m) in enumerate((('CURL YOUR TOES',cream),('PINK / BOTH FEET',cream),('HOLD',gold),('GET READY',cream),('PERFECT RUN?',cream))):
        C=f'cap{i}'; prism('b',octo(X(162),Z(1786),X(920),Z(1690),.18),-.35,0,ink,C,.06); text(s,541,1738,6.6,m,C,y=-.33,depth=11); render(f'cap_{i}',[C],(140,1670,942,1806),spp=48)
    for i,s in enumerate(('READY?','3','2','1','GO!')):
        C=f'cd{i}'; w=268 if len(s)>3 else 138; prism('b',octo(X(541-w),Z(708),X(541+w),Z(528),.28),-1.0,-.6,ink,C,.07)
        tube('bf',[(x,-1.0,z) for x,z in octo(X(541-w+9),Z(699),X(541+w-9),Z(537),.24)],.022,mat('goldf',GOLD,.3,emit=1.2),C,True)
        text(s,541,618,13,gold,C,y=-.98,depth=20); render(f'cd_{i}',[C],(252,508,830,730),spp=48)
    for s in(0,1):
        C=f'dot{s}'; prism('d',octo(X(530),Z(521),X(552),Z(499),.03),-.2,0,mat(f'dot{s}',GOLD if s else lin('5a4a92'),.3,emit=1.4 if s else .1),C,.03); render(f'dot_{s}',[C],(521,490,561,530),spp=48)
def job_endcap():
    ink=mat('ink',lin('0c0524'),.3,coat=.4); prism('b',octo(X(162),Z(1786),X(920),Z(1690),.18),-.35,0,ink,'cap4',.06); text('PERFECT RUN?',541,1738,6.6,mat('cream',CREAM,.35,emit=.45),'cap4',y=-.33,depth=11); render('cap_4',['cap4'],(140,1670,942,1806),spp=48)
def job_stars():
    for nm,c in(('L',LIME),('R',CYAN),('P',PINK)):
        m=mat('sp'+nm,c,.2,emit=1.5,coat=.5); o=plus(541,960,60,m,'sp'+nm,0,.2,.05); render('spark_'+nm,['sp'+nm],(501,920,581,1000),spp=48)

# ================= snowman =================
def job_snowman(NP=int(os.environ.get('SMN','32'))):
    C='sm'; root=bpy.data.objects.new('root',None); up=bpy.data.objects.new('up',None); hd=bpy.data.objects.new('hd',None)
    for o in(root,up,hd): coll(C).objects.link(o)
    bx=X(541); root.location=(bx,-1.1,0); up.parent=root; up.location=(0,0,.75); hd.parent=up; hd.location=(0,0,1.18)
    white=mat('smw',lin('f7fbff'),.65,sss=.3,bump=.18,bscale=12); coal=mat('coal',lin('0f0c1c'),.35,coat=.4); knit=mat('knit',lin('e0163f'),.75,bump=.7,bscale=38); fur=mat('fur',lin('fff3da'),.9,bump=.9,bscale=26)
    def P(o,p): o.parent=p; return o
    P(ball('body',(0,0,0),.86,white,C,(1,.95,.93),64),up); P(ball('head',(0,0,0),.60,white,C,(1,.95,.94),64),hd)
    for z in(.22,-.12): P(ball('btn',(0,-.80+abs(z)*.12,z),.075,coal,C,(1,.6,1)),up)
    for s in(-1,1):
        P(ball('eye',(.2*s,-.535,.08),.062,coal,C,(.9,.6,1.35)),hd); P(ball('gl',(.2*s-.02,-.578,.115),.016,mat('wh',(1,1,1),emit=1),C),hd)
        P(ball('ck',(.33*s,-.475,-.07),.075,mat('cheek',lin('ff9db0'),.7),C,(1,.25,.7),rot=(0,0,.6*s)),hd)
    nose=lathe('nose',[(.085,0),(.08,.05),(.05,.25),(.012,.42),(.001,.44)],mat('carrot',lin('ff7a1c'),.5,bump=.3),C,(0,-.53,-.03),24); nose.rotation_euler=(math.pi/2+.1,0,.42); P(nose,hd)
    sm=[(.17*math.sin(a),-.55+.03*abs(math.sin(a)),-.13-.09*math.cos(a)) for a in np.linspace(-1.1,1.1,13)]; P(tube('smile',sm,.018,coal,C),hd)
    # hat
    P(lathe('brim',[(.50,.0),(.585,.02),(.625,.09),(.60,.17),(.50,.20)],fur,C,(0,0,.24),64),hd)
    hat=lathe('hat',[(.555,.0),(.56,.12),(.50,.30),(.36,.45),(.18,.53),(.001,.55)],knit,C,(0,0,.36),72,lambda a,z:.02*math.cos(24*a)); P(hat,hd); pom=P(ball('pom',(.13,-.05,1.0),.165,fur,C),hd)
    # scarf
    v=[];f=[];n,mm=64,16
    for i in range(n):
        a=2*math.pi*i/n
        for j in range(mm):
            b=2*math.pi*j/mm; r=.53+.13*math.cos(b)*(1+.12*math.cos(20*a)); v.append((r*math.cos(a),r*math.sin(a)*.97,.115*math.sin(b)+.02*math.sin(a)))
    for i in range(n):
        for j in range(mm): f.append((i*mm+j,((i+1)%n)*mm+j,((i+1)%n)*mm+(j+1)%mm,i*mm+(j+1)%mm))
    P(obj('scarf',v,f,knit,C,loc=(0,-.02,.70)),up)
    tail=prism('tail',octo(-.12,-.62,.12,.04,.03),-.05,.05,knit,C,.04,seg=4); tail.location=(.27,-.70,.66); tail.rotation_euler=(-.16,-.12,.1); P(tail,up)
    arms=[]
    for s in(-1,1):
        e_=bpy.data.objects.new('arm',None); coll(C).objects.link(e_); P(e_,up); e_.location=(.72*s,-.12,.32)
        P(tube('stick',[(0,0,0),(.17*s,-.1,.12),(.33*s,-.18,.33)],.034,mat('trunk2',lin('5a3420'),.8),C),e_); P(ball('mit',(.36*s,-.2,.43),.135,knit,C,(.9,.8,1.1)),e_); P(ball('th',(.27*s,-.26,.45),.06,knit,C),e_); P(ball('cuff',(.335*s,-.185,.32),.10,fur,C,(1,1,.55)),e_); arms.append((e_,s))
    lo=(400,690,682,1130)
    for i in range(NP):     # loop = 2 beats: bounce each beat, sway alternates
        ph=i/NP; b=abs(math.sin(2*math.pi*ph)); sway=math.cos(2*math.pi*ph); sq=(1-b)
        root.scale=(1+.05*sq,1+.05*sq,1-.07*sq); up.location=(.0,0,.75+.17*b); up.rotation_euler=(0,.07*sway,.10*sway); hd.rotation_euler=(.04*b,.10*sway,.05*sway)
        for a,s in arms: a.rotation_euler=(0,-s*(.45*b-.12),0)
        pom.location=(.13+.05*sway,-.05,1.0-.03*b); tail.rotation_euler=(-.16-.18*b,-.12+.2*sway,.1)
        render(f'sm_{i:02d}',[C],lo,spp=40)
        for s in('hitL','hitR'):
            if i%4==0: render(f'sm_{i:02d}_{s}',[C],lo,spp=24,scene_light=s)

# ================= feet =================
# toes: MTP joint px, tip px, radius (units)
TOES=[((416,1335),(418,1163),.385),((342,1322),(336,1168),.285),((276,1334),(265,1199),.262),((216,1358),(202,1237),.245),((172,1396),(155,1290),.235)]
def foot_mesh(curl,s=.026):
    lo=np.array((X(118),-1.6,Z(1800))); hi=np.array((X(478),2.2,Z(1140))); P=grid(lo,hi,s)   # y axis = away from viewer; w=-y
    ank=np.array((X(297),-.55,Z(1625))); F=np.full(P.shape[:3],9.,'f'); red=np.zeros(P.shape[:3],'f')
    spread=[.34,.12,-.06,-.22,-.36]; nails=[]; toesF=np.full(P.shape[:3],9.,'f')
    def pt(p,y): return np.array((X(p[0]),y,Z(p[1])))
    arch=[-.16,-.24,-.17,-.06,.08]                          # MTP heights towards viewer
    for i,(j,t,r) in enumerate(TOES):
        a=pt(j,arch[i]-.05*curl); b=ank+np.array((spread[i]*1.05,.18*abs(i-1),0)); 
        F=smin(F,cone(P,a,b,r*(1.12 if i==0 else 1.18),.50),.22)
    F=smin(F,cone(P,pt((300,1480),.35),pt((297,1640),.0),1.0,.72),.3)              # sole mass
    F=smin(F,cone(P,pt((420,1372),.10),pt((400,1450),.12),.40,.36),.2)           # ball of big toe
    F=smin(F,cone(P,pt((176,1420),.22),pt((214,1540),.15),.31,.40),.2)           # outer edge
    F=smin(F,cone(P,pt((297,1610),-.30),pt((297,1900),-.10),.80,.82),.3)          # leg
    # tendons
    for i in(1,2,3): 
        T=cone(P,pt(TOES[i][0],arch[i]-.27),ank+np.array((spread[i]*.5,-.42,.25)),.04,.03); F=smin(F,T,.17)
    for i,(j,t,r) in enumerate(TOES):
        a=pt(j,arch[i]); u=np.array((X(t[0])-X(j[0]),0,Z(t[1])-Z(j[1]))); L=np.linalg.norm(u)-r; u/=np.linalg.norm(u); vw=np.array((0,-1.,0))
        L*=1.06; fr=(.46,.30,.24) if i else (.52,.24,.24)
        c=min(1.08,curl*(1+.04*(2-i))); th=[math.radians(8+26*c),math.radians(-4-52*c),math.radians(-14-94*c)]; 
        if i==4: u=u+np.array((.05*c,0,0)); u/=np.linalg.norm(u)
        p=a; ds=[]
        for k in range(3):
            d=u*math.cos(th[k])+vw*math.sin(th[k]); q=p+d*L*fr[k]*(1+.10*c); ds.append((p,q,d)); p=q
        rr=(r*1.0,r*.93,r*.97,r*(.93 if i else 1.0))
        S=smin(smin(cone(P,ds[0][0],ds[0][1],rr[0],rr[1]),cone(P,ds[1][0],ds[1][1],rr[1],rr[2]),.05),cone(P,ds[2][0],ds[2][1],rr[2],rr[3]),.05)
        side=np.cross(u,vw); 
        S=smin(S,np.linalg.norm(P-(ds[0][1]+vw*r*.18).astype('f'),axis=-1)-r*.88,.07)      # knuckle
        toesF=smin(toesF,S,.035)
        red=np.maximum(red,np.exp(-(np.linalg.norm(P-(ds[0][1]+vw*r).astype('f'),axis=-1)/(r*.85))**2)*(.55+.35*c)); red=np.maximum(red,np.exp(-(np.linalg.norm(P-ds[2][1].astype('f'),axis=-1)/(r*1.2))**2)*.75)
        d=ds[2][2]; nrm=np.cross(np.cross(d,vw),d); nrm=vw-d*(vw@d); nrm/=np.linalg.norm(nrm); nails.append((ds[2][1]-d*r*.02+nrm*rr[3]*.80,d,nrm,np.cross(d,nrm),r))
    F=smin(F,toesF,.15); v,f=mesh(F,lo,s); ix=np.clip(((v-lo)/s).astype(int),0,np.array(F.shape)-1); rd=red[tuple(ix.T)][:,None]
    low=np.clip((v[:,2:3]-Z(1620))/(-1.5),0,1); base=np.array(lin('f0a070')); hot=np.array(lin('e0684e')); shade=np.array(lin('d67a4e'))
    edge=np.clip((v[:,1:2]+.1)/.8,0,1); colr=base*(1-rd)+hot*rd; colr=colr*(1-edge*.6)+shade*edge*.6
    return v,f,colr,nails
def build_foot(side,curl,C):
    sg=1 if side=='L' else -1; mir=lambda v:np.c_[(v[:,0]-X(541))*sg+X(541),v[:,1:]]
    skin=mat('skin',(1,1,1),.46,sss=.35,attr='Col',bump=.10,bscale=30,coat=.06); v,f,cl,nails=foot_mesh(curl); v=mir(v); f=f if sg==1 else f[:,::-1]
    obj('foot',v,f,skin,C,col=cl); nm=mat('nail',lin('ffc3a2'),.25,sss=.2,coat=.35)
    for p,d,n,s,r in nails:       # superellipse nail plates curved over the toe tip
        vv=[];ff=[];nu,nv=20,20
        for a in range(nu):
            for b in range(nv):
                x=-1+2*a/(nu-1); y=-1+2*b/(nv-1); 
                k=(abs(x)**3+abs(y)**3)**(1/3) or 1; m_=max(abs(x),abs(y)); x2,y2=x/k*m_,y/k*m_; m4=min(1,m_)
                h=-.42*(x2*.74)**2-.20*max(0,y2)**2-.10*(m4**10); q=p+s*x2*r*.70+d*(y2*r*.68+.02)+n*(h+.235)*r; vv.append(q)
        for a in range(nu-1):
            for b in range(nv-1): ff.append((a*nv+b,a*nv+b+1,(a+1)*nv+b+1,(a+1)*nv+b))
        o=obj('nail',mir(np.array(vv)),ff,nm,C)
def job_feet(NP=13):
    for side in(os.environ.get('SIDE') or 'LR'):
        cx=X(297) if side=='L' else X(785); col=LIME if side=='L' else CYAN; C0='leg'+side
        # ankle band + knitted leg warmer
        lathe('band',[(.90,-.24),(.965,-.25),(.98,-.2),(.98,.2),(.965,.25),(.90,.24)],mat('band'+side,col,.4,emit=.12,coat=.3),C0,(cx,-.36,Z(1637)),96)
        o=text(side,297 if side=='L' else 785,1637,5,mat('ink',lin('0c0524'),.3),C0,y=-1.32,depth=5)
        wc,rc=lin('eee6ee'),lin('a80f34')
        def sc_(a,z): return wc if (z>1.02 or .42<z<.60 or -.18<z<0) else rc
        prof=[(.80,1.17),(.93,1.17),(.97,1.10)]+[(.97,z) for z in np.arange(1.05,-1.0,-.03)]
        wo=lambda a,z:.028*abs(math.cos(17*a))+.006*math.sin(z*60)
        lathe('sock',prof[::-1],mat('sock',(1,1,1),.85,attr='Col',bump=.5,bscale=45),C0,(cx,-.18,Z(1905)),204,wo,sc_)
        box=(100,1120,500,1920) if side=='L' else (582,1120,982,1920)
        for i in range(NP):
            if os.environ.get('POSE') and str(i) not in os.environ['POSE'].split(','): continue
            C=f'foot{side}{i}'; build_foot(side,i/(NP-1),C); render(f'foot_{side}_{i:02d}',[C,C0],box,spp=56); render(f'foot_{side}_{i:02d}_hit',[C,C0],box,spp=32,scene_light='hit'+side)
            for o in list(coll(C).objects): bpy.data.objects.remove(o)
for j in JOBS: globals()['job_'+j]()
