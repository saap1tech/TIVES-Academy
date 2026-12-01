"""Fahim Shuttle / revision B. Open the external script in Blender Text Editor.
Run in a NEW empty file and a writable folder. Replaces generated outputs there.
Coordinates are millimetres. X is shuttle travel, Y is forearm, Z is outward.
"""
import bpy,bmesh,math,json,struct
from pathlib import Path
from mathutils import Vector
from math import sin,cos,radians
OUT=Path(__file__).resolve().parent
# Adjustable fit and joint settings. Width/depth are the inside wrist ellipse.
wrist_width=66.0
wrist_depth=46.0
opening_angle=52.0
side_clearance=0.30
assert 58<=wrist_width<=80 and 38<=wrist_depth<=56
assert 36<=opening_angle<=85 and 0.2<=side_clearance<=0.55
a,b=wrist_width/2,wrist_depth/2
top=b+6
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=0.001
scene.unit_settings.length_unit='MILLIMETERS'
def mat(name, color):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); return m
shellmat=mat('PETG shell',(0.21,0.25,0.28)); lidmat=mat('Lid',(0.45,0.50,0.54))
refmat=mat('Reference electronics not for printing',(0.15,0.55,0.45))

def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o

def bevel(o, r, seg=4):
    active(o); m=o.modifiers.new('Edge rounding','BEVEL'); m.width=r; m.segments=seg
    bpy.ops.object.modifier_apply(modifier=m.name)

def cube(name, dims, loc, rounding=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object; o.name=name
    o.dimensions=dims; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if rounding: bevel(o,rounding)
    return o

def cyl(name,r,depth,loc,axis='Z'):
    bpy.ops.mesh.primitive_cylinder_add(vertices=192,radius=r,depth=depth,location=loc)
    o=bpy.context.object; o.name=name
    if axis=='Y': o.rotation_euler.x=math.pi/2
    if axis=='X': o.rotation_euler.y=math.pi/2
    active(o); bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    return o

def boolean(o,c,op='DIFFERENCE'):
    active(o); m=o.modifiers.new(op,'BOOLEAN'); m.operation=op; m.solver='EXACT'; m.object=c
    bpy.ops.object.modifier_apply(modifier=m.name); bpy.data.objects.remove(c,do_unlink=True)

def clean(o):
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=0.00001)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces)); bm.to_mesh(o.data); bm.free(); o.data.update()

def export_stl(o,path):
    # Deterministic unitless STL, explicitly interpreted as mm in the slicer.
    o.data.calc_loop_triangles()
    with open(path,'wb') as f:
        f.write(b'Fahim Shuttle B millimetres'.ljust(80,b' ')); f.write(struct.pack('<I',len(o.data.loop_triangles)))
        for tri in o.data.loop_triangles:
            pts=[o.matrix_world@o.data.vertices[i].co for i in tri.vertices]
            n=(pts[1]-pts[0]).cross(pts[2]-pts[0]).normalized()
            f.write(struct.pack('<12fH',*n,*pts[0],*pts[1],*pts[2],0))


# Closed cross sections swept around an open ellipse, with a tangent deck and
# softly widening crown. Model the complete cuff as one solid before machining.
verts=[]; faces=[]
for i in range(201):
    angle=radians(-90+opening_angle/2+(360-opening_angle)*i/200)
    x,z=a*cos(angle),b*sin(angle)
    ox,oz=(a+3.0)*cos(angle),(b+3.0)*sin(angle)
    blend=max(0,min(1,(30-abs(ox))/9)) if z>0 else 0
    blend=blend*blend*(3-2*blend)
    oz=oz+(top-oz)*blend
    width=10+10*blend
    verts.extend([(x,-width/2,z),(x,width/2,z),(ox,width/2,oz),(ox,-width/2,oz)])
    if i:
        for k in range(4):
            j=4*(i-1)+k; q=4*(i-1)+(k+1)%4
            faces.append((j,q,q+4,j+4))
faces.extend([(3,2,1,0),(800,801,802,803)])
mesh=bpy.data.meshes.new('Swept PETG cuff');mesh.from_pydata(verts,[],faces);mesh.update()
cuff=bpy.data.objects.new('01_Cuff',mesh);scene.collection.objects.link(cuff);clean(cuff)
# Round the skin edges by hand after the fit print.
# Tapered almond opening, machined from top to bottom.
lens=cyl('lens',1,30,(0,-0.6,top-7))
lens.scale.x=19; lens.scale.y=3.5;active(lens)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);boolean(cuff,lens)
def pocket(o,title,x,y,z,l,w,h):
    boolean(o,cube(title,(l,w,h),(x,y,z)))
# Key is 4.0 mm long; 28 mm slot fixes 24 mm total travel.
cut=cube('guide cutter',(28,3.8+2*side_clearance,12),(0,6,top+2))
boolean(cut,cube('race cutter',(31.8,7.4,18),(0,6,top-2.4-9)),'UNION')
boolean(cuff,cut)
for x in (-12,12):
    pocket(cuff,'sensor recess',x,-6.7,top-1.2-9,10,3.8,18)
    # notch for insulated leads to outer axial edge
    pocket(cuff,'wire exit',x,-9.5,top-3.5-7,3.2,3.5,14)
boolean(cuff,cyl('lamp bore',1.7,30,(18.7,5.4,top-5)))
# Shallow tapered crest relief follows the two outer elliptical arms.
for side in (-1,1):
    verts=[];faces=[];segments=64;around=14
    for j in range(segments+1):
        t=j/segments;angle=radians(-36+70*t)
        taper=.12+.88*(math.sin(math.pi*t)**.65)
        center=Vector((side*(a+3)*cos(angle),-2.8+5.6*t+1.55*math.sin(2*math.pi*t),(b+3)*sin(angle)))
        normal=Vector((side*cos(angle)/(a+3),0,sin(angle)/(b+3))).normalized()
        for k in range(around):
            phase=2*math.pi*k/around
            v=center+Vector((0,1,0))*(1.30*taper*math.cos(phase))+normal*(.88*taper*math.sin(phase))
            verts.append(tuple(v))
    for j in range(segments):
        for k in range(around):
            q=(k+1)%around;faces.append((j*around+k,j*around+q,(j+1)*around+q,(j+1)*around+k))
    faces.extend([tuple(range(around-1,-1,-1)),tuple(segments*around+k for k in range(around))])
    m=bpy.data.meshes.new('Crest sweep');m.from_pydata(verts,[],faces);m.update()
    ribbon=bpy.data.objects.new('Crest sweep',m);scene.collection.objects.link(ribbon);clean(ribbon)
    boolean(cuff,ribbon,'UNION')
cuff.data.materials.append(shellmat)
shuttle=cube('02_Shuttle',(9.6,19.0,4.8),(0,0,top+0.35+2.4),0.85)
# A shallow transverse saddle provides a tactile thumb rest at midspan.
saddle=cyl('thumb saddle',16,14,(0,0,top+0.35+4.8+16-0.95),axis='X')
boolean(shuttle,saddle)
boolean(shuttle,cube('key',(4,3.8,3.4),(0,6,top+0.35-1.4),0.16),'UNION')
pocket(shuttle,'magnet seat',0,-6.7,top+0.35+1.52,6.4,4.4,3.45)
boolean(shuttle,cyl('M2 pilot',0.85,6.8,(0,6,top-0.15)))
for x in (-2.25,2.25):
    cutter=cyl('oval eye engraving',1,2,(x,.7,top+3.95))
    cutter.scale.x=.70;cutter.scale.y=1.4;active(cutter)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);boolean(shuttle,cutter)
blue=mat('Cobalt PETG',(0.015,0.055,0.42));shuttle.data.materials.append(blue)
# Removable off-wrist enclosure; USB and harness openings in opposite walls.
case=cube('03_Bench_case',(37,29,14),(60,0,7),1.3)
pocket(case,'cavity',60,0,11,33.4,25.4,18)
pocket(case,'plug entry',42,0,8,8,15,8)
pocket(case,'harness',78,0,9,8,7,7)
case.data.materials.append(shellmat)
lid=cube('04_Case_lid',(37,29,1.8),(60,0,14.9),0.55)
lip=cube('rim',(32.8,24.8,2.0),(60,0,13.25),0.6)
pocket(lip,'hollow rim',60,0,13.25,30.4,22.4,5)
boolean(lid,lip,'UNION');lid.data.materials.append(lidmat)
qa={}
for obj in (cuff,shuttle,case,lid):
    clean(obj);bm=bmesh.new();bm.from_mesh(obj.data)
    print(obj.name, bm.calc_volume(signed=True), [(len(e.link_faces),[tuple(v.co) for v in e.verts]) for e in bm.edges if not e.is_manifold][:18])
    assert all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True)>0,obj.name
    bm.free()
    export_stl(obj,OUT/(obj.name+'.stl'))
    qa[obj.name]=[round(float(v),2) for v in obj.dimensions]
(OUT/'dimensions_mm.json').write_text(json.dumps(qa,indent=2))
from mathutils import Euler
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            reg=area.spaces.active.region_3d
            reg.view_location=(22,0,4);reg.view_distance=140
            reg.view_rotation=Euler((radians(65),0,radians(-15))).to_quaternion()
            area.spaces.active.shading.color_type='MATERIAL'
active(cuff)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Fahim_Crest.blend'))
print(qa)
