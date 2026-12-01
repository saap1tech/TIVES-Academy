"""Generate the Fahim Reflector test parts and two-position Blender assembly.

Run Blender in background mode with --python-exit-code 1 --python build.py.
Dimensions are in mm. Edit the pocket and window from measurements of your OLED.
"""
import math
import struct
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parent
PCB = (28.0, 28.0)
WINDOW = (24.2, 13.4)
WINDOW_Y = 0.0
PIVOT_Y, PIVOT_Z = 16.0, 15.0
SHEET = (33.8, 30.6, 0.5)
# Use a new Blender scene. Clear the default camera, cube and light.
scene = bpy.context.scene
for obj in list(scene.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
old_references = bpy.data.collections.get('Assembly references')
if old_references:
    bpy.data.collections.remove(old_references)
scene.timeline_markers.clear()
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = .001
scene.unit_settings.length_unit = 'MILLIMETERS'


def active(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def box(name, size, center, rounding=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.view_layer.objects.active
    obj.name, obj.dimensions = name, size
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
    if rounding:
        mod = obj.modifiers.new('Round edges', 'BEVEL')
        mod.width, mod.segments = rounding, 4
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def pin(name, radius, depth, center, sideways=False):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=48, radius=radius, depth=depth, location=center,
        rotation=(0, math.pi / 2 if sideways else 0, 0))
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
    return obj


def boolean(obj, tool, operation='DIFFERENCE'):
    active(obj)
    mod = obj.modifiers.new(operation, 'BOOLEAN')
    mod.operation, mod.object, mod.solver = operation, tool, 'EXACT'
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def cut(obj, size, center, rounding=0):
    boolean(obj, box('cut', size, center, rounding))


def add(obj, size, center, rounding=0):
    boolean(obj, box('join', size, center, rounding), 'UNION')


body = box('01_Wrist_body', (46, 41, 9), (0, 0, 4.5), 2.0)
# Vertical feed-throughs avoid a long printed bridge across the strap width.
for side in (-1, 1):
    add(body, (8.0, 27.2, 4.4), (side * 24.9, 0, 2.2), 1.35)
    cut(body, (3.1, 21.6, 7), (side * 24.5, 0, 2.2), .65)
cut(body, (42.2, 36.4, 14), (0, 0, 9.3), 1.8)
cut(body, (9.0, 8.0, 6.1), (-10.0, 20, 6.7), 1)
for y in (-17.0, 16.6):
    add(body, (8.0, 6.4, 7.3), (0, y, 5.1), .8)
    boolean(body, pin('M2 pilot', .83, 5.8, (0, y, 7.05)))
for side in (-1, 1):
    # Towers attach to the outer wall, leaving the center of the lid removable.
    add(body, (5.2, 7.7, 14.9), (side * 22.18, PIVOT_Y, 9.1), 1.0)
    boolean(body, pin('hinge bore', 1.15, 9, (side * 22.18, PIVOT_Y, PIVOT_Z), True))
# Clearance at the moving barrel, above the shoulder, while the tower retains its bore.
for side in (-1, 1):
    cut(body, (5.8, 8, 7), (side * 16.1, PIVOT_Y, 12.9))

lid = box('02_Optical_deck', (44, 39, 2.0), (0, 0, 10), 1)
cut(lid, (WINDOW[0], WINDOW[1], 5), (0, WINDOW_Y, 10), .45)
for y in (-17.0, 16.6):
    boolean(lid, pin('lid clearance', 1.18, 5, (0, y, 10)))
# A shallow visible-light baffle and a connector relief remain outside the active area.
for side in (-1, 1):
    add(lid, (2.1, PCB[1] + .8, 2.2), (side * (PCB[0] / 2 + 1.35), 0, 8.7), .4)
    cut(lid, (5.6, 8.2, 4.5), (side * 22.18, PIVOT_Y, 9.8), .55)
add(lid, (26.8, 2.4, 3.8), (0, -9.3, 11.4), .7)
# Folded travel is limited by the left and right bumpers, beside the switch.
for x, y in [(-17.6, -13.7), (17.6, -9.5)]:
    add(lid, (4.0, 3.3, 3.6), (x, y, 11.9), .42)
# The switch sits in a recess with open lead slots. Tune plunger travel with thin tape.
add(lid, (8.1, 8.3, 3.6), (17.8, -14.0, 11.05), .6)
add(lid, (8.1, 8.3, 1.35), (17.8, -14.0, 8.91), .36)
cut(lid, (6.6, 6.6, 6.0), (17.8, -14.0, 11.9), .24)
for y in (-16.25, -11.75):
    cut(lid, (5.8, 1.25, 8.0), (17.8, y, 11))
# Two stop pads contact the short tails behind the hinge at 45 degrees.
for side in (-1, 1):
    add(lid, (3.4, 3.2, .48), (side * 16.8, 18.45, 11.02), .16)

# Frame in its closed local coordinates. Local U is -Y. The combiner is taped
# into a backside recess before the hinge screws go in.
frame = box('03_Combiner_frame', (38.8, 34.8, 2.6), (0, -18.2, 0), .4)
cut(frame, (31.5, 27.5, 6), (0, -18.6, 0), .75)
cut(frame, (SHEET[0] + .55, SHEET[1] + .55, 3.12), (0, -18.6, -2.16), .55)
for side in (-1, 1):
    x = side * 16.8
    boolean(frame, pin('hinge barrel', 2.55, 4.4, (x, 0, 0), True), 'UNION')
    add(frame, (3.6, 6.2, 1.7), (x, 1.31, -.14), .21)
    boolean(frame, pin('hinge clearance', 1.13, 7, (x, 0, 0), True))
# Flat thumb tab on the front crossbar, clear of the combiner.
add(frame, (15.0, 5.6, 2.6), (0, -35.7, 0), .9)
# Printable chevron follows Fahim's scarf ribbon and marks the pull direction.
for angle, x in [(-.33, -1.72), (.33, 1.72)]:
    ridge = box('crest ridge', (4.5, 1.1, .75), (0, 0, 0), .23)
    ridge.matrix_world = Matrix.Translation((x, -35.6, 1.45)) @ Matrix.Rotation(angle, 4, 'Z')
    boolean(frame, ridge, 'UNION')


def export_stl(obj, matrix):
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=.00002)
    bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
    assert all(edge.is_manifold for edge in mesh.edges), obj.name
    remaining = set(mesh.verts)
    stack = [remaining.pop()]
    while stack:
        for edge in stack.pop().link_edges:
            for v in edge.verts:
                if v in remaining:
                    remaining.remove(v)
                    stack.append(v)
    assert not remaining and mesh.calc_volume(signed=True) > 0, obj.name
    bmesh.ops.triangulate(mesh, faces=list(mesh.faces))
    points = [matrix @ v.co for v in mesh.verts]
    lift = min(v.z for v in points)
    with (OUT / (obj.name + '.stl')).open('wb') as stl:
        stl.write(b'Fahim Reflector | millimetres'.ljust(80, b' '))
        stl.write(struct.pack('<I', len(mesh.faces)))
        for face in mesh.faces:
            a, b, c = [matrix @ v.co - Vector((0, 0, lift)) for v in face.verts]
            stl.write(struct.pack('<12fH', *(b - a).cross(c - a).normalized(), *a, *b, *c, 0))
    print(obj.name, [round(max(p[i] for p in points) - min(p[i] for p in points), 2) for i in range(3)])
    mesh.free()


export_stl(body, Matrix.Identity(4))
# Keep the deck underside down and support the broad span between its guides.
export_stl(lid, Matrix.Identity(4))
export_stl(frame, Matrix.Identity(4))


def mat(name, rgba, metal=0, roughness=.35):
    material = bpy.data.materials.new(name)
    material.diffuse_color = rgba
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = rgba
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = roughness
    return material


graphite = mat('Graphite PETG', (.028, .052, .07, 1))
deck_color = mat('Slate PETG', (.055, .118, .15, 1))
crest_color = mat('Fahim cobalt PETG', (.019, .19, .48, 1))
pcb_color = mat('OLED board', (.018, .08, .062, 1))
dark = mat('Unpowered OLED / wrist strap', (.006, .012, .016, 1))
stainless = mat('M2 hinge screws', (.16, .20, .24, 1), .8)
glass = mat('Clear combiner reference', (.38, .74, .88, .18), .15, .16)
nodes = glass.node_tree
mix = nodes.nodes.new('ShaderNodeMixShader')
clear = nodes.nodes.new('ShaderNodeBsdfTransparent')
nodes.links.new(clear.outputs[0], mix.inputs[1])
nodes.links.new(nodes.nodes.get('Principled BSDF').outputs[0], mix.inputs[2])
mix.inputs[0].default_value = .18
nodes.links.new(mix.outputs[0], nodes.nodes.get('Material Output').inputs['Surface'])
for obj, material in [(body, graphite), (lid, deck_color), (frame, crest_color)]:
    obj.data.materials.append(material)

hinge_closed = Matrix.Translation((0, PIVOT_Y, PIVOT_Z))
hinge_open = hinge_closed @ Matrix.Rotation(math.radians(-45), 4, 'X')
sheet = box('Reference · clear combiner', SHEET, (0, -18.6, -.95), .15)
sheet.data.materials.append(glass)
for obj in (frame, sheet):
    obj.matrix_world = hinge_closed
    obj.keyframe_insert(data_path='location', frame=1)
    obj.keyframe_insert(data_path='rotation_euler', frame=1)
    obj.matrix_world = hinge_open
    obj.keyframe_insert(data_path='location', frame=45)
    obj.keyframe_insert(data_path='rotation_euler', frame=45)

reference = bpy.data.collections.new('Assembly references')
scene.collection.children.link(reference)


def as_reference(obj, material):
    for collection in list(obj.users_collection):
        collection.objects.unlink(obj)
    reference.objects.link(obj)
    obj.data.materials.append(material)
    return obj


as_reference(box('Reference · 28 mm OLED PCB', (*PCB, 1.2), (0, 0, 7.3), .5), pcb_color)
as_reference(box('Reference · OLED active surface', (21.75, 10.9, .6), (0, WINDOW_Y, 9.55), .2), dark)
as_reference(box('Reference · switch 6 × 6', (6, 6, 3.45), (17.8, -14, 10.63), .22), dark)
as_reference(pin('Reference · switch plunger', 1.68, 1.55, (17.8, -14, 13.13)), crest_color)
for side in (-1, 1):
    as_reference(pin('Reference · hinge screw', 1, 9, (side * 20, PIVOT_Y, PIVOT_Z), True), stainless)
    as_reference(pin('Reference · screw head', 2, 1.25, (side * 25.4, PIVOT_Y, PIVOT_Z), True), stainless)

scene.frame_start, scene.frame_end = 1, 45
scene.timeline_markers.new('Stowed', frame=1)
scene.timeline_markers.new('Viewing stop', frame=45)
scene.frame_set(45)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active.region_3d
            view.view_location, view.view_distance = (0, 0, 12), 99
            view.view_rotation = Vector((.42, -.82, .42)).to_track_quat('Z', 'Y')
            area.spaces.active.shading.color_type = 'MATERIAL'
active(frame)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'Fahim_Reflector.blend'))
