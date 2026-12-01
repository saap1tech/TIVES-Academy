"""Parametric strap-on OLED tray, mm. Run in a new Blender file. Writes beside this script."""
from pathlib import Path
import bpy,bmesh,struct,math
OUT=Path(__file__).resolve().parent
board_x,board_y=28.0,28.0
window_x,window_y=24.0,14.0
window_offset_y=1.0
side_play=.55
cavity_x,cavity_y=board_x+2*side_play,board_y+2*side_play
w,h=cavity_x+3.6,cavity_y+3.6
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.unit_settings.system='METRIC';sc.unit_settings.scale_length=.001
def box(name,dim,loc,r=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if r:
  m=o.modifiers.new('Soft edges','BEVEL');m.width=r;m.segments=4;bpy.ops.object.modifier_apply(modifier=m.name)
 return o
def combine(o,q,op):
 bpy.context.view_layer.objects.active=o;m=o.modifiers.new('Fit','BOOLEAN');m.operation=op;m.solver='EXACT';m.object=q;bpy.ops.object.modifier_apply(modifier=m.name);bpy.data.objects.remove(q,do_unlink=True)
def cut(o,d,p):combine(o,box('cut',d,p),'DIFFERENCE')
tray=box('05_Display_tray',(w,h,9),(0,0,4.5),1.2)
combine(tray,box('strap flanges',(w,h+12,2.4),(0,0,1.2),1.0),'UNION')
cut(tray,(cavity_x,cavity_y,12),(0,0,8))
for sign in (-1,1):
 for x in (-8,8):cut(tray,(7.8,2.3,5),(x,sign*(h/2+3),1))
cut(tray,(8,5,6),(0,-h/2,7.2))
# Lid made print-side down; lip up. Turn over to assemble.
lid=box('06_Display_bezel',(w,h,2.0),(45,0,1),.55)
combine(lid,box('Locating skirt',(cavity_x-.6,cavity_y-.6,1.6),(45,0,2.6),.35),'UNION')
cut(lid,(cavity_x-3.4,cavity_y-3.4,3),(45,0,3.4))
cut(lid,(window_x,window_y,6),(45,window_offset_y,2))
# The raised, separately colored crest follows Fahim's head ribbon around the window.
# Keep a squared bonding foot; the 0.56-deep seat clears the display glass.
def crest(name,extra,z0,z1,dx):
    anchors=[(-13.55,-7.8),(-14.05,-3.0),(-13.95,2.6),(-12.95,7.65),(-10.7,10.05),(-5.5,11.2),(0,10.9),(4.4,10.4),(7.4,10.55),(9.5,11.4),(10.8,12.8),(11.25,14.05)]
    points=[]
    for i in range(len(anchors)-1):
        a=anchors[max(0,i-1)];b=anchors[i];c=anchors[i+1];d=anchors[min(len(anchors)-1,i+2)]
        for sub in range(8):
            t=sub/8;points.append(tuple(.5*(2*B+(-A+C)*t+(2*A-5*B+4*C-D)*t*t+(-A+3*B-3*C+D)*t**3) for A,B,C,D in zip(a,b,c,d)))
    points.append(anchors[-1]);left=[];right=[]
    for i,(x,y) in enumerate(points):
        a=points[max(0,i-1)];b=points[min(len(points)-1,i+1)];vx,vy=b[0]-a[0],b[1]-a[1];n=math.hypot(vx,vy);t=i/(len(points)-1)
        r=.48+.69*math.sin(math.pi*t)**.8+extra
        left.append((dx+x-vy*r/n,y+vx*r/n));right.append((dx+x+vy*r/n,y-vx*r/n))
    outline=left+list(reversed(right));n=len(outline)
    vs=[(x,y,z) for z in (z0,z1) for x,y in outline];faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],faces);mesh.update();o=bpy.data.objects.new(name,mesh);sc.collection.objects.link(o)
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(mesh);bm.free();return o
combine(lid,crest('Seat',.20,-.4,.56,45),'DIFFERENCE')
inlay=crest('07_Crest_inlay',0,0,1.30,90)
for o in [tray,lid,inlay]:
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));assert all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True)>0,(o.name,bm.calc_volume(signed=True),[(len(e.link_faces),tuple(e.verts[0].co)) for e in bm.edges if not e.is_manifold][:5]);bm.to_mesh(o.data);bm.free()
 o.data.calc_loop_triangles()
 with (OUT/(o.name+'.stl')).open('wb') as f:
  f.write(b'Fahim display pod | mm'.ljust(80,b' '));f.write(struct.pack('<I',len(o.data.loop_triangles)))
  for tri in o.data.loop_triangles:
   a,b,c=[o.matrix_world@o.data.vertices[i].co for i in tri.vertices];f.write(struct.pack('<12fH',*(b-a).cross(c-a).normalized(),*a,*b,*c,0))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'DisplayPod.blend'))
