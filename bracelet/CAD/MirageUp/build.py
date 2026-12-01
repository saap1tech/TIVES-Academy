"""Blender assembly and millimetre STL exports for the Fahim Mirage Up PLA prototype."""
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
EXIT = optics.MIRROR_Y[1]
LENS_Z = optics.BASE_LENS_Z + 6

scene = bpy.data.scenes.new('Fahim Mirage Up')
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


case=cube('01_Wrist_chassis',(52,92,21),(0,0,10.5),2)
cut(case,(47.7,87.4,20),(0,0,12.3),.8)
for side in (-1,1):
    join(case,(10.8,28,4.1),(side*26.6,0,2.05),1.35)
    cut(case,(3.3,22,7),(side*28.1,0,2.05),.68)
    for y in (-34,34):
        join(case,(7.9,8.4,7),(side*27.35,y,17.5),1.0)
        mill(case,2,7,(side*28.05,y,18.6),False,36)
cut(case,(8,8,5.7),(0,-46,5.2),.65)
for x in (-12,12):
    for y in (-35,-11):
        join(case,(3.8,3.8,1.3),(x,y,2.75),.34)
# The light trap is split at the seam. Its centre follows the folded horizontal segment.
join(case,(48.5,2.2,18.8),(0,0,11.6),.31)
mill(case,optics.BAFFLE_APERTURE,4.6,(0,0,22),True)
for x in (-19.35,19.35):
    cut(case,(5.0,5.4,3.7),(x,0,3.92),.14)

hood=cube('02_Upward_shroud',(52,92,19),(0,0,30.5),2)
cut(hood,(47.7,87.4,20.0),(0,0,29.0),.7)
for side in (-1,1):
    for y in (-34,34):
        join(hood,(7.9,8.4,4.1),(side*27.35,y,23.05),.88)
        mill(hood,2.75,6,(side*28.05,y,23.1),False,36)
join(hood,(48.5,2.2,17.6),(0,0,29.9),.31)
mill(hood,optics.BAFFLE_APERTURE,4.6,(0,0,22),True)
mill(hood,38.5,8,(0,EXIT,40),False)
# Opposed screw towers keep the spacer stack registered over the top aperture.
for side in (-1,1):
    x=side*22.3
    join(hood,(6.1,7.4,6.1),(x,EXIT,37.25),.66)
    mill(hood,2.45,8,(x,EXIT,37.9),False,40)
# Pocket for a 6 × 6 mm normally-open momentary button.
join(hood,(8.4,8.5,2.9),(0,-29,37.8),.46)
cut(hood,(6.6,6.6,3.6),(0,-29,39.45),.20)
for y in (-31.25,-26.75):
    cut(hood,(5.8,1.15,7),(0,y,38),.12)
for i in range(3):
    accent=cube('Scarf relief',(22-3*i,1.7,.55),(0,0,0),.22)
    accent.matrix_world=Matrix.Translation((-1+i,-16+3.7*i,40.17))@Matrix.Rotation(-.21,4,'Z')
    combine(hood,accent,'UNION')

# The two mirrors are parallel. The second mirror is supported from the opposite face.
cradle=cube('03_Double_mirror_cradle',(42.6,5.8,2.15),(0,-40.0,3.44),.32)
for side in (-1,1):
    x=side*19.35
    join(cradle,(3.8,77.5,2.15),(x,0,3.44),.32)
    # Behind the first reflecting plane, z-y = 46.42.
    rear=prism('First mirror rails',x,3.8,[(-42.2,3.20),(-42.2,19.5),(-24,36.6),(-7.9,38.52),
                                             (-40.0,6.42),(-40.0,3.20)])
    combine(cradle,rear,'UNION')
    # Below the second reflecting plane, z-y = -2.42.
    front=prism('Second mirror rails',x,3.8,[(8.9,3.2),(8.9,6.48),(39.1,36.68),(40.4,36.68),(40.4,3.2)])
    combine(cradle,front,'UNION')

# Lens cell starts at its mating surface. Seat depth follows measured donor rim thickness.
def flange(name,height):
    obj=tube(name,45.8,height,(0,0,height/2),False,96)
    for x in (-22.3,22.3):
        join(obj,(6.2,8.0,height),(x,0,height/2),.55)
        mill(obj,3.2,height+3,(x,0,height/2),False,48)
    return obj

cell=flange('04_Lens_cell',4.5)
mill(cell,CLEAR_D,9,(0,0,2),False)
lens_seat=2-LENS_EDGE/2-.1
mill(cell,LENS_D+.45,6-lens_seat,(0,0,(6+lens_seat)/2),False)
retainer=flange('07_Lens_retainer',1.5)
retainer_drop=4.5-(2+LENS_EDGE/2)-.14
if retainer_drop>0:
    combine(retainer,tube('Retaining lip',LENS_D+.12,retainer_drop+.25,
                          (0,0,(.25-retainer_drop)/2),False),'UNION')
mill(retainer,CLEAR_D,12,(0,0,0),False)
rings={}
for size in optics.SPACERS:
    ring=flange(f'05_Spacer_{size:02}mm',size)
    mill(ring,optics.BAFFLE_APERTURE,size+4,(0,0,size/2),False)
    rings[size]=ring

cap=cube('06_Opaque_lens_cap',(53,48,7.2),(0,0,3.6),1.22)
# Slip the cap over the whole cell and its screw heads. Tape shims tune grip.
cut(cap,(51.3,46.4,8.5),(0,0,.95),.75)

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
        f.write(b'Fahim Mirage Up | millimetres'.ljust(80,b' '))
        f.write(struct.pack('<I',len(bm.faces)))
        for face in bm.faces:
            a,b,c=[rotation@v.co-Vector((0,0,z0)) for v in face.verts]
            f.write(struct.pack('<12fH',*(b-a).cross(c-a).normalized(),*a,*b,*c,0))
    print(o.name,round(volume/1000,2),'cm³',len(bm.faces),'triangles')
    bm.free()


def material(name,color,metal=0,roughness=.4):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF')
    n.inputs['Base Color'].default_value=(*color,1)
    n.inputs['Metallic'].default_value=metal
    n.inputs['Roughness'].default_value=roughness
    return m


Rx=lambda angle: Matrix.Rotation(math.radians(angle),4,'X')
parts=[case,hood,cradle,cell,*rings.values(),cap,retainer]
for obj in parts:
    export(obj,Rx(180) if obj in (hood,cap) else Matrix.Identity(4))

coal=material('Graphite PLA',(.031,.044,.061))
blue=material('Fahim lapis PLA',(.019,.109,.37),.08)
aqua=material('Turquoise lens bezel',(.018,.46,.48),.25)
fabric=material('Dark woven strap',(.021,.031,.043))
silver=material('Optical mirror',(.55,.70,.80),.95)
glass=material('Donor lens reference',(.12,.45,.68),.20,.16)
pcb=material('OLED PCB',(.02,.16,.11),.05)
for obj in parts:
    obj.data.materials.clear()
    obj.data.materials.append(blue if obj in (hood,cap) else aqua if obj in (cell,retainer) else coal)
    for poly in obj.data.polygons:
        poly.material_index=0
hood.data.materials.append(aqua)
for poly in hood.data.polygons:
    if poly.center.z>40.14 and -21<poly.center.y<-4:
        poly.material_index=1

refs=bpy.data.collections.new('Hardware references')
scene.collection.children.link(refs)

def attach(obj,mat):
    for collection in list(obj.users_collection):
        collection.objects.unlink(obj)
    refs.objects.link(obj)
    obj.data.materials.append(mat)
    return obj

mirrors=[]
for offset,y in [(.31,-23),(-.31,23)]:
    mirror=attach(cube('45° mirror',(39,43,1),(0,0,0),.12),silver)
    mirror.matrix_world=Matrix.Translation((0,y-offset,22+offset))@Rx(45)
    mirrors.append(mirror)
lens=attach(tube('Donor lens',LENS_D,LENS_EDGE,(0,EXIT,LENS_Z),False),glass)
board=attach(cube('OLED board',(28,28,1.2),(0,-23,3.55),.32),pcb)
screen=attach(cube('OLED active area',(21.75,10.9,.35),(0,-23,4.0),.15),coal)
button=attach(tube('Wrist button',3.45,1.45,(0,-29,41.9),False,48),aqua)
cell.location=(0,EXIT,46)
retainer.location=(0,EXIT,50.5)
for size,spacer in rings.items():
    spacer.location=(0,EXIT,40)
    if size!=6:
        spacer.hide_set(True)
        spacer.hide_render=True
cap.location=(0,EXIT,50.5)
cap.hide_render=True
cap.hide_set(True)
for screen_layout in bpy.data.screens:
    for area in screen_layout.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.overlay.show_overlays=False
            view.shading.color_type='MATERIAL'
            view.region_3d.view_location=(0,0,17)
            view.region_3d.view_distance=160
            view.region_3d.view_rotation=Vector((.85,.75,.68)).to_track_quat('Z','Y')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Fahim_Mirage_Up.blend'))
