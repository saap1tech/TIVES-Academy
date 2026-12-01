"""Generate reusable bench props. Run with Blender --background --python."""
import math
from pathlib import Path
import bpy

ASSETS=Path(__file__).resolve().parent.parent/'web/assets'
if bpy.app.background:
    bpy.ops.wm.read_factory_settings(use_empty=True)
else:
    for old in list(bpy.context.scene.objects):
        bpy.data.objects.remove(old, do_unlink=True)
    bpy.context.view_layer.update()

def material(name,color,metal=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*color,1)
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=.42
    return m

metal=material('Brushed aluminum',(.45,.54,.60),.7)
dark=material('Graphite powder coat',(.05,.09,.10),.32)
brass=material('Machined brass',(.68,.43,.21),.7)
white=material('Label',(.91,.96,.89))
teal=material('Teal polymer',(.06,.37,.33))
glass=material('Glass slide',(.25,.58,.65),.26)
colors=[material('Hydrogen',(.24,.47,.65)),material('Argon',(.22,.42,.28)),material('Methane',(.66,.28,.16))]

def finish(name,m):
    obj=bpy.context.object
    obj.name=name
    obj.data.materials.append(m)
    return obj

def box(name,at,dim,m,bevel=.012):
    bpy.ops.mesh.primitive_cube_add(size=1,location=at)
    ob=finish(name,m)
    ob.dimensions=dim
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=ob.modifiers.new('Rounded corners','BEVEL');b.width=bevel;b.segments=3
    ob.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return ob

def tube(name,at,rad,depth,m,front=False):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=rad,depth=depth,location=at,rotation=(math.pi/2 if front else 0,0,0))
    obj=finish(name,m)
    for face in obj.data.polygons: face.use_smooth=abs(face.normal.z)<.5
    return obj

def label(text,at,size):
    bpy.ops.object.text_add(location=at,rotation=(math.pi/2,0,0))
    obj=finish(text+' label',white)
    obj.data.body=text
    obj.data.size=size
    obj.data.align_x='CENTER'
    bpy.ops.object.convert(target='MESH')

def export(name):
    bpy.ops.export_scene.gltf(filepath=str(ASSETS/(name+'.glb')),export_format='GLB',export_animations=False,use_active_scene=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

for i,gas in enumerate(['H2','Ar','CH4']):
    x=i*.30
    tube('Cylinder '+gas,(x,0,.40),.092,.8,colors[i])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=.091,location=(x,0,.795))
    finish('Shoulder '+gas,colors[i]).scale.z=.65
    tube('Regulator '+gas,(x,0,.865),.037,.08,brass)
    tube('Cylinder_'+gas+'_Knob',(x,-.045,.92),.043,.034,dark,True)
    tube('Gauge '+gas,(x-.055,-.041,.875),.030,.022,white,True)
    box('Cylinder base '+gas,(x,0,.035),(.23,.22,.06),dark)
    label(gas,(x,-.094,.48),.043)
box('Cylinder restraint',(.3,.006,.68),(.82,.035,.11),metal)
export('gas_cylinders')

box('Prep mat',(0,0,.015),(.56,.38,.03),dark)
tube('Powder holder',(0,0,.045),.095,.034,metal)
tube('Powder well',(0,0,.065),.064,.012,teal)
box('Glass_Slide',(.035,-.15,.073),(.24,.055,.016),glass,.004)
export('powder_prep')

box('PPE backing',(0,0,.26),(.31,.042,.50),dark)
for x in [-.09,.09]:
    tube('Hook',(x,-.034,.32),.014,.10,metal,True)
    box('Glove cuff',(x,-.075,.20),(.083,.034,.078),teal)
    box('Glove palm',(x,-.08,.14),(.090,.035,.07),teal)
    for part in range(4):
        box('Glove finger',(x-.034+part*.022,-.08,.088+part*.004),(.016,.028,.08),teal,.007)
label('PPE',(0,-.026,.385),.07)
export('ppe_hook')

for x in [-.93,.93]: box('Hood support',(x,0,.65),(.12,.68,1.30),metal)
box('Ventilation housing',(0,0,1.31),(1.98,.69,.33),dark)
box('Back panel',(0,.31,.61),(1.86,.04,1.23),metal)
for i in range(9): box('Vent baffle',(-.73+i*.18,-.35,1.33),(.10,.017,.045),metal)
label('EXTRACTION',(0,-.352,1.21),.065)
export('fume_hood')

box('Sample cabinet back',(0,.105,.177),(.94,.045,.355),dark)
box('Vial shelf',(0,-.028,.027),(.94,.35,.053),metal)
for x in (-.455,.455):
    box('Sample cabinet end',(x,-.015,.17),(.032,.32,.33),dark)
box('Sample cabinet top',(0,-.015,.343),(.94,.32,.033),metal)
box('Vial shelf lip',(0,-.199,.062),(.91,.027,.045),dark)
export('sample_cabinet')

for sign in (-1,1):
    blade=box('Tweezers blade',(0,sign*.014,.013),(.19,.011,.011),metal,.004)
    blade.rotation_euler.z=sign*.085
box('Tweezers hinge',(-.087,0,.014),(.027,.046,.015),teal,.006)
export('tweezers')
