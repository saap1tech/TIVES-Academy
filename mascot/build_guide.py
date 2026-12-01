"""Build the reference-mapped multi-volume mascot. Run from Blender's text editor or -P."""
import bpy, math
from mathutils import Vector
from pathlib import Path
HERE=Path(__file__).resolve().parent
if bpy.app.background:
    bpy.ops.wm.read_factory_settings(use_empty=True)
else:
    for old in list(bpy.context.scene.objects):
        bpy.data.objects.remove(old, do_unlink=True)
    bpy.context.view_layer.update()
im=bpy.data.images.load(str(HERE/'reference.png')); im.pack()
def material(name,color):
    mat=bpy.data.materials.new(name); mat.diffuse_color=(*color,1);mat.use_nodes=True
    p=mat.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.48
    return mat
pearl=material('Pearl shell',(0.83,.85,.98));blue=material('Ribbon return',(.04,.33,.93))
tex=material('Front · painted from supplied reference',(1,1,1));nodes=tex.node_tree.nodes
img=nodes.new('ShaderNodeTexImage');img.image=im;img.extension='EXTEND'
p=nodes.get('Principled BSDF');tex.node_tree.links.new(img.outputs['Color'],p.inputs['Base Color'])
tex.node_tree.links.new(img.outputs['Color'],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=.35
# Pixel landmarks from the artwork. Independent solids allow a wrist-wave pose.
parts=[
('Far leg',(718,1040),[(620,851),(779,833),(800,947),(801,1028),(833,1089),(852,1136),(832,1161),(746,1170),(659,1163),(635,1149),(635,1106),(645,998)],.02,.34,False),
('Near leg',(505,1024),[(471,883),(606,862),(674,915),(638,964),(590,1003),(568,1066),(564,1137),(541,1167),(459,1179),(378,1170),(359,1153),(364,1107),(389,1065),(418,1008)],.03,.37,False),
('Waving arm',(897,632),[(732,603),(819,621),(871,610),(913,575),(944,535),(956,509),(975,502),(991,512),(1002,535),(995,562),(1028,561),(1078,554),(1101,562),(1114,580),(1110,599),(1085,625),(1041,651),(996,667),(949,676),(903,701),(846,715),(791,715),(755,698)],.015,.28,False),
('Torso and sash',(630,775),[(538,614),(675,597),(740,611),(770,646),(787,697),(802,766),(804,852),(793,929),(785,952),(713,969),(657,945),(626,955),(595,983),(497,1002),(435,1007),(455,944),(470,889),(488,836),(505,769)],-.14,.48,False),
('Arm on hip',(447,759),[(539,638),(550,666),(536,704),(495,729),(462,744),(484,763),(508,788),(514,826),(500,869),(475,893),(442,899),(416,889),(392,870),(390,841),(367,816),(347,783),(344,748),(355,716),(385,686),(436,660),(488,643)],-.33,.31,False),
('Head',(593,404),[(294,342),(356,253),(443,195),(558,159),(655,145),(729,155),(802,192),(863,254),(895,326),(909,394),(902,452),(876,513),(833,559),(775,594),(712,614),(630,626),(541,631),(465,624),(399,609),(344,581),(300,543),(271,496),(260,444)],-.36,.83,False),
('Orbit crest',(387,288),[(517,632),(433,624),(349,604),(285,575),(236,535),(207,486),(196,437),(203,377),(229,323),(273,267),(327,220),(397,180),(472,151),(551,133),(601,124),(579,108),(534,101),(491,103),(455,113),(501,84),(556,61),(622,45),(695,38),(740,42),(768,61),(782,89),(779,117),(764,139),(735,157),(688,174),(621,189),(555,204),(492,226),(429,260),(377,302),(334,350),(306,399),(290,450),(294,494),(315,535),(348,570),(390,599),(448,620)],-.5,.23,True)]
def smooth(points):
    out=[]
    for k,b in enumerate(points):
        a=points[k-1];c=points[(k+1)%len(points)];d=points[(k+2)%len(points)]
        for i in range(5):
            t=i/5
            out.append(tuple(.5*((2*B)+(-A+C)*t+(2*A-5*B+4*C-D)*t*t+(-A+3*B-3*C+D)*t**3) for A,B,C,D in zip(a,b,c,d)))
    return out
def xyz(x,y,depth):return ((x-627)/300,depth,(1180-y)/300)
# Use Blender's polygon tessellation for the crescent's concave profile.
from mathutils.geometry import tessellate_polygon
def crest(name,pts,depth):
    n=len(pts);vs=[xyz(x,y,d) for d in [depth-.09,depth+.09] for x,y in pts]
    ts=tessellate_polygon([[Vector((x,y,0)) for x,y in pts]])
    faces=[tuple(t) for t in ts]+[tuple(n+i for i in reversed(t)) for t in ts]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    return vs,faces,len(ts)
for name,center,controls,depth,radius,isRibbon in parts:
    pts=smooth(controls);n=len(pts);vs=[];faces=[]
    if isRibbon:vs,faces,front=crest(name,pts,depth-.24)
    else:
        for j in range(1,32):
            a=math.pi*j/32;s=math.sin(a)
            for px,py in pts:
                vs.append(xyz(center[0]+s*(px-center[0]),center[1]+s*(py-center[1]),depth-radius*math.cos(a)))
        near=len(vs);vs.extend([xyz(*center,depth-radius),xyz(*center,depth+radius)])
        faces.extend([(near,(i+1)%n,i) for i in range(n)])
        for j in range(30):
            for i in range(n):
                k=j*n+i;m=j*n+(i+1)%n;faces.append((k,m,m+n,k+n))
        faces.extend([(near+1,30*n+i,30*n+(i+1)%n) for i in range(n)])
        front=16*n
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],faces);mesh.update()
    obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
    mesh.materials.append(tex);mesh.materials.append(blue if isRibbon else pearl);uv=mesh.uv_layers.new(name='Reference projection')
    for face in mesh.polygons:
        face.use_smooth=not isRibbon;face.material_index=int(face.index>=front)
        for li in face.loop_indices:
            x,_,z=mesh.vertices[mesh.loops[li].vertex_index].co
            uv.data[li].uv=((x*300+627)/1254,1-(1180-z*300)/1254)
    import bmesh
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(mesh);bm.free()
# Rigid collars meet the back of the crescent and the shell. Keep them in its silhouette.
head_shell=bpy.data.objects['Head']
crown=bpy.data.objects['Orbit crest']
for i,(px,py) in enumerate(((563,163),(385,242),(378,595)),1):
    x,_,z=xyz(px,py,0)
    hit,point,_,_=head_shell.ray_cast(Vector((x,-4,z)),Vector((0,1,0)))
    if not hit:
        raise RuntimeError(f'Crest mount {i} missed the head')
    front,back=-.79,point.y+.14
    bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.038,depth=back-front,
        end_fill_type='NGON',location=(x,(front+back)/2,z),rotation=(math.pi/2,0,0))
    join=bpy.context.object
    join.name=f'Crest mount {i}'
    join.data.materials.append(blue)
    matrix=join.matrix_world.copy()
    join.parent=crown
    join.matrix_world=matrix
matrix=crown.matrix_world.copy()
crown.parent=head_shell
crown.matrix_world=matrix
# Each clip uses the same named NLA tracks across its rigid hinges.
def hinge(name,at,names):
    pivot=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(pivot);pivot.location=at
    bpy.context.view_layer.update()
    for n in names:
        obj=bpy.data.objects[n];matrix=obj.matrix_world.copy();obj.parent=pivot;obj.matrix_world=matrix
    return pivot
arm=hinge('Wave pivot',xyz(744,645,0),['Waving arm'])
head=hinge('Neck pivot',xyz(611,624,-.3),['Head'])
hip=hinge('Hip arm pivot',xyz(516,654,-.33),['Arm on hip'])
left=hinge('Leg L pivot',xyz(515,896,.03),['Near leg'])
right=hinge('Leg R pivot',xyz(700,898,.02),['Far leg'])
body=hinge('Body pivot',xyz(627,1180,0),['Torso and sash',arm.name,head.name,hip.name,left.name,right.name])
rest=body.location.copy()

def clip(name,frames,channels):
    for obj,prop,poses in channels:
        state=obj.animation_data_create()
        for frame,value in zip(frames,poses):
            setattr(obj,prop,value)
            obj.keyframe_insert(data_path=prop,frame=frame)
        action=state.action
        action.name=name+' '+obj.name
        slot=state.action_slot
        track=state.nla_tracks.new()
        track.name=name
        strip=track.strips.new(name,1,action)
        strip.action_slot=slot
        state.action=None
        setattr(obj,prop,rest if prop=='location' else (0,0,0))

rotation='rotation_euler'
zero=(0,0,0)
clip('Idle',[1,28,56],[(arm,rotation,[(0,.33,0),(0,.36,0),(0,.33,0)]),(hip,rotation,[zero,(0,-.03,0),zero])])
clip('Wave',[1,9,17,25,35],[(arm,rotation,[zero,(0,-.28,0),(0,.09,0),(0,-.28,0),zero])])
clip('Point',[1,12,30,45],[(arm,rotation,[zero,(0,.24,0),(0,.24,0),zero])])
clip('Think',[1,12,35,46],[(hip,rotation,[zero,(0,-1.04,.16),(0,-1.04,.16),zero]),(head,rotation,[zero,(0,.16,0),(0,.16,0),zero])])
clip('Nod',[1,8,16,24],[(head,rotation,[zero,(.21,0,0),(-.06,0,0),zero])])
clip('Shake',[1,7,14,21,28],[(head,rotation,[zero,(0,0,.23),(0,0,-.23),(0,0,.15),zero])])
clip('Celebrate',[1,8,16,24,36],[(body,'location',[rest,rest,rest+Vector((0,0,.46)),rest,rest]),(arm,rotation,[zero,(0,-.6,0),(0,-.92,0),(0,-.6,0),zero]),(hip,rotation,[zero,(0,.6,0),(0,1.5,0),(0,.6,0),zero])])
clip('Walk',[1,9,17,25,33],[(left,rotation,[(.26,0,0),zero,(-.26,0,0),zero,(.26,0,0)]),(right,rotation,[(-.26,0,0),zero,(.26,0,0),zero,(-.26,0,0)]),(arm,rotation,[(0,.44,0),(.12,.44,0),(0,.44,0),(-.12,.44,0),(0,.44,0)])])
clip('Proctor',[1,28,56],[(arm,rotation,[(.16,.52,-.09),(.17,.53,-.10),(.16,.52,-.09)]),
                            (hip,rotation,[(0,-.18,.09),(.01,-.19,.09),(0,-.18,.09)])])
clip('Write',[1,12,19,29,41],[(arm,rotation,[(.16,.52,-.09),(.25,.52,-.25),(.22,.56,-.18),(.31,.49,-.22),(.16,.52,-.09)]),
                            (head,rotation,[zero,(.13,0,0),(.15,0,0),(.13,0,0),zero])])
clip('Watch',[1,18,37,56],[(body,rotation,[zero,(.10,0,0),(.10,0,0),zero]),
                            (head,rotation,[zero,(.08,-.05,0),(.08,-.05,0),zero])])
clip('Wince',[1,5,14,30],[(body,rotation,[zero,(-.12,0,0),(-.07,0,0),zero]),
                          (head,rotation,[zero,(-.17,.08,.08),(-.08,.06,0),zero])])
clip('Clap',[1,8,15,22,33],[(arm,rotation,[zero,(.25,.75,-.40),(.18,.52,-.25),(.25,.75,-.40),zero]),
                            (hip,rotation,[zero,(.18,-.35,.45),(.15,-.2,.25),(.18,-.35,.45),zero])])
clip('IdleLook',[1,16,38,56],[(head,rotation,[zero,(.03,.09,0),(.02,-.06,0),zero]),
                              (arm,rotation,[(0,.33,0)]*4)])
bpy.context.scene.frame_end=56;bpy.context.scene.frame_set(1)
scene=bpy.context.scene
bpy.ops.object.camera_add(location=(0,-12,1.84))
cam=bpy.context.object;cam.rotation_euler=(math.pi/2,0,0);cam.data.type='ORTHO';cam.data.ortho_scale=4.18;scene.camera=cam
for pos,power,size in [((-3,-6,7),360,5),((3,-3,4),180,4)]:
    bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size
    o.rotation_euler=(Vector((0,0,2))-o.location).to_track_quat('-Z','Y').to_euler()
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':a.spaces.active.region_3d.view_perspective='CAMERA';a.spaces.active.shading.color_type='TEXTURE'
scene.render.resolution_x=scene.render.resolution_y=600;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Studio');scene.world.color=(.32,.32,.32)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Fahim-Guide.blend'))
bpy.ops.export_scene.gltf(filepath=str(HERE.parent/'web/assets/guide.glb'),export_format='GLB',export_cameras=False,export_lights=False,export_animation_mode='NLA_TRACKS')
# Keep the supplied reference portrait as the low-power fallback.
