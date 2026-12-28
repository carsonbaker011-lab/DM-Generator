"""Skies: Blender's physical atmosphere plus ray-traced volumetric clouds, rendered to 360 panoramas."""
from common import *
which=sys.argv[1]; W=int(sys.argv[2]); SPP=int(sys.argv[3])
CFG={'forest':dict(el=15,cov=.515,dens=.03,base=1700,th=900,scale=1500,sun=(1.0,.70,.42),k=5.5,seed=11.3),
     'island':dict(el=38,cov=.515,dens=.05,base=1300,th=1100,scale=1350,sun=(1,.95,.86),k=6.5,seed=23.7),
     'city':dict(el=-4.5,cov=.515,dens=.012,base=2300,th=600,scale=1900,sun=(.35,.45,.75),k=.05,seed=4)}
c=CFG[which]; s=reset(); s.render.resolution_x=W; s.render.resolution_y=W//2; s.cycles.samples=SPP; s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=.03; s.cycles.use_denoising=True; s.cycles.volume_bounces=14; s.cycles.max_bounces=16
for k,v in(('volume_biased',True),('volume_max_steps',160),('volume_step_rate',1.0)):
    if hasattr(s.cycles,k): setattr(s.cycles,k,v)
w=bpy.data.worlds.new('w'); w.use_nodes=True; s.world=w; nt=w.node_tree; sk=nt.nodes.new('ShaderNodeTexSky'); sk.sky_type='MULTIPLE_SCATTERING'; sk.sun_disc=False; sk.sun_elevation=math.radians(c['el']); sk.sun_rotation=0; sk.altitude=50
if hasattr(sk,'aerosol_density'): sk.aerosol_density={'forest':1.6,'island':.7,'city':1.5}[which]
nt.links.new(sk.outputs[0],nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value=1
E=math.radians(max(c['el'],25 if which=='city' else 0)); d=Vector((0,math.cos(E),math.sin(E)))   # sun sits toward +Y (three.js -Z)
if which=='city': d=Vector((.5,.5,.62)).normalized()   # moonlight on the clouds
bpy.ops.object.light_add(type='SUN'); L=bpy.context.object; L.rotation_euler=d.to_track_quat('Z','Y').to_euler(); L.data.energy=c['k']; L.data.color=c['sun']; L.data.angle=.01
if len(sys.argv)<=5:
    z0,z1=c['base'],c['base']+c['th']; bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,(z0+z1)/2)); o=bpy.context.object; o.scale=(52000,52000,c['th'])
    m=bpy.data.materials.new('cl'); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); N=n.nodes.new; K=n.links.new; out=N('ShaderNodeOutputMaterial'); v=N('ShaderNodeVolumeScatter'); v.inputs['Anisotropy'].default_value=.55; v.inputs['Color'].default_value=(1,1,1,1); K(v.outputs[0],out.inputs['Volume'])
    g=N('ShaderNodeNewGeometry'); big=N('ShaderNodeTexNoise'); big.noise_dimensions='4D'; big.inputs['W'].default_value=c['seed']; big.inputs['Scale'].default_value=1/c['scale']; big.inputs['Detail'].default_value=9; big.inputs['Roughness'].default_value=.60; K(g.outputs['Position'],big.inputs['Vector'])
    sp=N('ShaderNodeSeparateXYZ'); K(g.outputs['Position'],sp.inputs[0]); mr=N('ShaderNodeMapRange'); mr.inputs[1].default_value=z0; mr.inputs[2].default_value=z1; K(sp.outputs[2],mr.inputs[0])
    cr=N('ShaderNodeValToRGB'); e=cr.color_ramp.elements; e[0].position=0; e[0].color=(0,)*3+(1,); e[1].position=1; e[1].color=(0,)*3+(1,); 
    for p,q in((.10,1),(.35,.93),(.75,.72)): x=cr.color_ramp.elements.new(p); x.color=(q,q,q,1)
    K(mr.outputs[0],cr.inputs[0]); mu=N('ShaderNodeMath'); mu.operation='MULTIPLY'; K(big.outputs[0],mu.inputs[0]); K(cr.outputs[0],mu.inputs[1])
    r=N('ShaderNodeMapRange'); r.inputs[1].default_value=c['cov']; r.inputs[2].default_value=c['cov']+.07; r.inputs[3].default_value=0; r.inputs[4].default_value=c['dens']; K(mu.outputs[0],r.inputs[0]); K(r.outputs[0],v.inputs['Density']); o.data.materials.append(m)
bpy.ops.object.camera_add(location=(0,0,150),rotation=(math.pi/2,0,0)); cam=bpy.context.object; cam.data.type='PANO'
try: cam.data.panorama_type='EQUIRECTANGULAR'
except Exception: cam.data.cycles.panorama_type='EQUIRECTANGULAR'
cam.data.clip_end=1e6; s.camera=cam; s.render.image_settings.file_format='HDR'; s.render.filepath=f'{TMP}/sky_{which}.hdr'; bpy.ops.render.render(write_still=True)
im=bpy.data.images.load(s.render.filepath); a=np.empty(W*(W//2)*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(W//2,W,4)[::-1,:,:3]; np.save(f'{TMP}/sky_{which}.npy',a); print('sky',which,a.mean((0,1)),a.max(),'argmax',np.unravel_index(a.sum(2).argmax(),a.shape[:2]))
# encode: upper hemisphere + 6 degrees, sqrt-encoded range 0..16 for day (real highlights), 0..1 for the night city (keeps dark tones smooth)
RNG=1 if which=='city' else 16
from PIL import Image
g={'forest':.12,'island':.11,'city':3.0}[which]; H=W//2; a=np.clip(a*g,0,RNG); hz=int(H*.5); a[hz:]=a[hz-2]            # hide the black ground
im=Image.fromarray((np.sqrt(a[:int(H*.5333)]/RNG)*255+(np.random.rand(int(H*.5333),W,1)-.5)*(RNG>1)).clip(0,255).astype(np.uint8)); os.makedirs(OUT+'/sky',exist_ok=True); im.save(f'{OUT}/sky/{which}.webp',quality=97 if RNG==1 else 93,method=5); print('saved',im.size)
