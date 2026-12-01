"""Blender assembly and millimetre STL exports for the Fahim Mirage PLA prototype."""
import importlib.util
import math
import struct
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('mirage_optics', OUT / 'optics.py')
optics = importlib.util.module_from_spec(spec)
spec.loader.exec_module(optics)
LENS_D = 40.0
LENS_EDGE = 2.2                    # Measure the rim, away from the centre bulge.
CLEAR_D = 36.5                     # Use a smaller stop for a smaller donor lens.
LENS_Y = 40.0
AXIS = optics.AXIS_Z
FRONT = optics.FRONT_Y

scene = bpy.data.scenes.new('Fahim Mirage')
bpy.context.window.scene = scene
# Run in a new file or a disposable copy. Keep the exported assembly self-contained.
for other in list(bpy.data.scenes):
    if other != scene:
        bpy.data.scenes.remove(other)
bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=False, do_recursive=True)
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = .001
scene.unit_settings.length_unit = 'MILLIMETERS'


def focus(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)


def cube(name, dim, pos, radius=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    o = bpy.context.view_layer.objects.active
    o.name, o.dimensions = name, dim
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
    if radius:
        bevel = o.modifiers.new('Soft edges', 'BEVEL')
        bevel.width, bevel.segments = radius, 5
        bpy.ops.object.modifier_apply(modifier=bevel.name)
    return o


def tube(name, diameter, depth, pos, along_y=True, sides=96):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=diameter/2, depth=depth,
                                        location=pos, rotation=(math.pi/2 if along_y else 0,0,0))
    o = bpy.context.view_layer.objects.active
    o.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def combine(o, tool, operation='DIFFERENCE'):
    focus(o)
    modifier = o.modifiers.new(operation, 'BOOLEAN')
    modifier.operation, modifier.solver, modifier.object = operation, 'EXACT', tool
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def cut(o, dim, pos, radius=0):
    combine(o,cube('Clearance',dim,pos,radius))


def join(o, dim, pos, radius=0):
    combine(o,cube('Feature',dim,pos,radius),'UNION')


def mill(o, diameter, depth, pos, axis=True, sides=96):
    combine(o,tube('Bore',diameter,depth,pos,axis,sides))


lower = cube('01_Wrist_chassis',(52,82,22),(0,-12,11),2.2)
cut(lower,(47.7,79,25.6),(0,-12,15.2),.8)
cut(lower,(47.7,7,27),(0,29,16),.7)
for side in (-1,1):
    x = side*26.6
    join(lower,(10.8,28,4.1),(x,-4.5,2.05),1.35)
    cut(lower,(3.3,22,7),(side*28.1,-4.5,2.05),.68)
    for y in (-40,21):
        join(lower,(7.9,8.4,7),(side*27.6,y,18.5),1.0)
        mill(lower,2.0,7.2,(side*28.2,y,20.4),False,36)
for x in (-12,12):
    for y in (-41,-17):
        join(lower,(4.0,4.0,1.5),(x,y,2.8),.32)
cut(lower,(8,8,5.4),(-9,-53,5.1),.8)
# Two half apertures join at the case seam. Their edge thickness suppresses glancing light.
join(lower,(48.9,2.7,19.7),(0,optics.BAFFLE_Y,12.15),.36)
mill(lower,optics.BAFFLE_DIAMETER,4.5,(0,optics.BAFFLE_Y,AXIS))
cut(lower,(47.45,38.1,44.9),(0,10.5,25),.45)

upper = cube('02_Light_shroud',(52,82,27),(0,-12,35.5),2.2)
cut(upper,(47.7,79,27.1),(0,-12,33.65),.8)
cut(upper,(47.7,7,26.6),(0,29,33.9),.65)
for side in (-1,1):
    for y in (-40,21):
        join(upper,(7.9,8.4,4.3),(side*27.6,y,24.15),.92)
        mill(upper,2.75,6,(side*28.2,y,24.15),False,36)
join(upper,(48.9,2.7,23.5),(0,optics.BAFFLE_Y,34),.36)
mill(upper,optics.BAFFLE_DIAMETER,4.5,(0,optics.BAFFLE_Y,AXIS))
# M3 clamp sits beyond the light trap and contacts the sliding sleeve roof.
combine(upper,tube('Clamp boss',8,4.2,(0,22,48.9),False,48),'UNION')
mill(upper,2.5,9,(0,22,48.0),False,36)
cut(upper,(47.45,38.1,44.9),(0,10.5,25),.45)
# Normally open buttons fit to the top of a thin ledge. Insulate the wire joints.
join(upper,(8.6,8.4,2.55),(16,-37,46.9),.55)
cut(upper,(6.6,6.6,4.8),(16,-37,49.2),.3)
for y in (-39.25,-34.75):
    cut(upper,(5.8,1.15,8),(16,y,47.2),.2)
# The shallow folds echo Fahim's scarf and run away from the user controls.
for i in range(3):
    accent = cube('Scarf relief',(31-4*i,1.8,.60),(0,0,0),.26)
    accent.matrix_world = Matrix.Translation((-2+i,-4.0+3.8*i,49.20)) @ Matrix.Rotation(-.19,4,'Z')
    combine(upper,accent,'UNION')

# Sleeve is defined about its own lens plane. Translate to Y=40 for the reference setup.
sleeve = cube('03_Focus_sleeve',(46.6,41.5,44),(0,-16.25,AXIS),1.4)
mill(sleeve,optics.BAFFLE_DIAMETER,45,(0,-18,AXIS))
# Lens sits on a back shoulder; removable front ring compresses three soft edge pads.
seat_y = -LENS_EDGE/2-.10
mill(sleeve,LENS_D+.45,6-seat_y,(0,(6+seat_y)/2,AXIS))
# A matte slit reads across the printed witness marks at the body lip.
for i in range(6):
    length = 6 if i in (0,2,5) else 3.3
    cut(sleeve,(length,.58,.6),(10-length/2,-1-5*i,47.03),.1)

ring = tube('04_Lens_retainer',LENS_D+.16,3.85,(0,.26,0))
combine(ring,tube('Colour rim',max(LENS_D+4,44),1.9,(0,2.62,0),True,72),'UNION')
mill(ring,CLEAR_D,8,(0,0,0))
# Finger flats let the ring be pulled out without a tool near the lens.
for side in (-1,1):
    cut(ring,(2.5,1.3,9),(side*(LENS_D/2+1.9),2.15,0),.25)

# A removable sleeve cap covers the complete lens rim during storage.
cap = cube('05_Opaque_cap',(48.8,8.4,46.2),(0,3.0,0),1.5)
cut(cap,(47.10,6.8,44.55),(0,.5,0),1.20)
for i,d in enumerate((18,14,10)):
    cut(cap,(d,2,1.2),(-2+i*2,7.5,4-i*4),.3)

# 45° mirror cradle, printed on end for low supports. The mirror mounts
# against side rails with its coated surface facing the OLED and the lens.
def prism(name,x,w,yz):
    n=len(yz)
    vertices=[(sx,y,z) for sx in (x-w/2,x+w/2) for y,z in yz]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    return obj


cradle = cube('06_Fold_mirror_cradle',(41.6,5,2.5),(0,-48.0,3.65),.35)
for x in (-19.05,19.05):
    cheek = prism('45° cheek',x,3.5,[(-50.5,2.40),(-50.5,22),(-29.8,41),(-15.22,40.2),
                                    (-46.52,8.90),(-46.52,2.40)])
    combine(cradle,cheek,'UNION')
# Align and tape the loose cradle against the rear and side wall before closing.

def export(o, rotation=Matrix.Identity(4)):
    bm=bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00003)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    assert all(e.is_manifold for e in bm.edges), o.name
    visited=set()
    todo=[next(iter(bm.verts))]
    while todo:
        vert=todo.pop()
        if vert in visited:
            continue
        visited.add(vert)
        todo.extend(edge.other_vert(vert) for edge in vert.link_edges)
    assert len(visited)==len(bm.verts), (o.name,len(visited),len(bm.verts))
    volume=bm.calc_volume(signed=True)
    assert volume>0,o.name
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    verts=[rotation@v.co for v in bm.verts]
    z0=min(v.z for v in verts)
    with (OUT/(o.name+'.stl')).open('wb') as f:
        f.write(b'Fahim Mirage | millimetres'.ljust(80,b' '))
        f.write(struct.pack('<I',len(bm.faces)))
        for face in bm.faces:
            a,b,c=[rotation@v.co-Vector((0,0,z0)) for v in face.verts]
            f.write(struct.pack('<12fH',*(b-a).cross(c-a).normalized(),*a,*b,*c,0))
    print(o.name,round(volume/1000,2),'cm³',len(bm.faces),'triangles')
    bm.free()


Rx=lambda angle: Matrix.Rotation(math.radians(angle),4,'X')
for obj, rot in [(lower,Matrix.Identity(4)),(upper,Rx(180)),(sleeve,Rx(90)),
                 (ring,Rx(90)),(cap,Rx(-90)),(cradle,Matrix.Identity(4))]:
    export(obj,rot)


def material(name,color,metal=0,roughness=.4):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF')
    n.inputs['Base Color'].default_value=(*color,1)
    n.inputs['Metallic'].default_value=metal
    n.inputs['Roughness'].default_value=roughness
    return m


coal=material('Graphite PLA',(.031,.044,.061))
blue=material('Fahim lapis PLA',(.019,.109,.37),.08)
turquoise=material('Turquoise bezel',(.018,.46,.48),.25)
rubber=material('Dark woven strap',(.01,.019,.025))
silver=material('Coated mirror face',(.51,.68,.77),.97,.08)
glass=material('Salvaged lens reference',(.23,.63,.79),.3,.12)
plunger=material('Fahim switch',(.21,.57,.84),.17)
board=material('OLED PCB',(.025,.14,.095),.05)
for o,mat in [(lower,coal),(upper,blue),(sleeve,coal),(ring,turquoise),(cap,blue),(cradle,coal)]:
    o.data.materials.clear()
    o.data.materials.append(mat)
    for poly in o.data.polygons:
        poly.material_index=0
upper.data.materials.append(turquoise)
for poly in upper.data.polygons:
    if poly.center.z > 49.24 and -21 < poly.center.x < 18 and -9 < poly.center.y < 10:
        poly.material_index=1
sleeve.location.y=LENS_Y
ring.location=(0,LENS_Y+LENS_EDGE/2+1.78,AXIS)
cap.location=(0,LENS_Y+3,AXIS)
cap.hide_set(True)
cap.hide_render=True

ref=bpy.data.collections.new('Optics and hardware references')
scene.collection.children.link(ref)
def attach(o,mat):
    for collection in list(o.users_collection):
        collection.objects.unlink(o)
    ref.objects.link(o)
    o.data.materials.clear()
    o.data.materials.append(mat)
    return o

mirror=attach(cube('39 × 43 mm front-surface mirror',(39,43,1),(0,0,0),.28),silver)
mirror.matrix_world=Matrix.Translation((0,-29.30,25.30))@Rx(45)
lens=attach(tube('Donor lens · envelope',LENS_D,LENS_EDGE,(0,LENS_Y,AXIS)),glass)
oled=attach(cube('28 mm OLED PCB',(28,28,1.2),(0,-29,3.55),.4),board)
active=attach(cube('OLED active area',(21.75,10.9,.37),(0,-29,4),.2),rubber)
attach(cube('6 × 6 button reference',(6,6,3.25),(16,-37,48.45),.22),rubber)
attach(tube('Switch plunger',3.45,1.65,(16,-37,50.50),False,48),plunger)
# Animate lens travel for inspection. No optical element moves inside the chamber.
for obj in (sleeve,ring,lens):
    datum=obj.location.y
    for f,s in [(1,80),(26,90),(51,105)]:
        obj.location.y=datum+(s-optics.OPTICAL_OFFSET-LENS_Y)
        obj.keyframe_insert(data_path='location',frame=f)
scene.frame_start, scene.frame_end=1,51
scene.timeline_markers.new('80 mm',frame=1)
scene.timeline_markers.new('90 mm nominal',frame=26)
scene.timeline_markers.new('105 mm',frame=51)
scene.frame_set(26)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.shading.color_type='MATERIAL'
            v.overlay.show_overlays=False
            v.region_3d.view_location=(0,-1,20)
            v.region_3d.view_distance=185
            v.region_3d.view_rotation=Vector((.9,.83,.63)).to_track_quat('Z','Y')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Fahim_Mirage.blend'))
