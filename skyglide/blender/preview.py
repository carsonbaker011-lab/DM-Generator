"""Quick Cycles look at exported props."""
from common import *
f,n,dist,out=sys.argv[1],sys.argv[2].split(','),float(sys.argv[3]),sys.argv[4]
bpy.ops.wm.open_mainfile(filepath=f); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=24; s.cycles.use_denoising=False; s.view_settings.view_transform='AgX'; s.view_settings.exposure=.4
T={'paper':None,'redpaper':None,'gold':None,'glass':None,'koi':None,'lamp':None}
for m in bpy.data.materials:
    m.use_nodes=True; nt=m.node_tree; b=[x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'][0]
    p=f'{OUT}/tex/{m.name}_a.webp'
    if os.path.exists(p): i=nt.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(p,check_existing=True); nt.links.new(i.outputs[0],b.inputs['Base Color'])
    else:
        c={'paper':(1,.6,.25),'redpaper':(1,.15,.05),'gold':(.8,.55,.15)}.get(m.name,(.6,.6,.6)); b.inputs['Base Color'].default_value=(*c,1)
        if 'paper' in m.name: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=1.5
x=0
for o in list(bpy.data.objects):
    if o.name in n: o.hide_render=False; o.location.x=n.index(o.name)*float(sys.argv[5] if len(sys.argv)>5 else 25)
    else: o.hide_render=True
bpy.ops.mesh.primitive_plane_add(size=900); bpy.ops.object.light_add(type='SUN',rotation=(.9,.2,.6)); bpy.context.object.data.energy=4
s.world=bpy.data.worlds.new('p'); s.world.use_nodes=True; s.world.node_tree.nodes['Background'].inputs[0].default_value=(.5,.65,.9,1); s.world.node_tree.nodes['Background'].inputs[1].default_value=.8
cx=(len(n)-1)*float(sys.argv[5] if len(sys.argv)>5 else 25)/2; h=dist*.2
bpy.ops.object.camera_add(location=(cx+dist*.45,-dist,h+dist*.32)); c=bpy.context.object; c.rotation_euler=(Vector(c.location)-Vector((cx,0,h*.9))).to_track_quat('Z','Y').to_euler(); s.camera=c; s.render.resolution_x=1200; s.render.resolution_y=750; s.render.filepath=out; bpy.ops.render.render(write_still=True)
