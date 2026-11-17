"""A starter 3D room for MyRoom: the smallest model that meets every requirement.

  blender -b -P scripts/room3d/template.py

Writes public/wallpapers/room-template.glb — what the room editor's
"Upload 3D room" offers to download, and the working example of
docs/CUSTOM_3D_ROOM.md. Open it in Blender, make it yours, export it as a
.glb with its camera, and upload that.

What makes a model a room (the editor checks each of these on upload):

  * a camera: where you stand to look at the room;
  * an object for each module you want in it, named hs_<module> — hs_tasks,
    hs_calendar, hs_dashboard ... — which is what gets clicked;
  * on each object a face: a flat rectangle named face_<module>, facing
    the camera, its UV map the right way up. The module's widget is
    written on it from across the room, and the module opens on it.

Blender is Z-up, metres; the wall is y = 0 and the camera looks at it from -y.
"""
import bpy
import os
from math import radians
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'wallpapers', 'room-template.glb'))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080


def colour(name, hex_):
    hex_ = hex_.lstrip('#')
    r, g, b = (int(hex_[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (lin(r), lin(g), lin(b), 1)
    bsdf.inputs['Roughness'].default_value = 0.85
    return material


WALL = colour('wall', '#c9b6a3')
FLOOR = colour('floor', '#7a5a44')
WOOD = colour('wood', '#a8743f')
BOARD = colour('board', '#3f6f6a')
FRAME = colour('frame', '#4a3226')
PAPER = colour('paper', '#f3ead8')
SCREEN = colour('screen', '#1b2744')
DARK = colour('dark', '#26242a')


def add(name, verts, faces, material, uvs=None, parent=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.materials.append(material)
    if uvs:
        layer = mesh.uv_layers.new(name='UVMap')
        for loop, uv in zip(layer.data, uvs):
            loop.uv = uv
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def box(name, centre, size, material, m=Matrix.Identity(4), parent=None):
    hx, hy, hz = (s / 2 for s in size)
    corners = [Vector((sx * hx, sy * hy, sz * hz)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    verts = [m @ (Vector(centre) + c) for c in corners]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return add(name, verts, faces, material, parent=parent)


def sheet(name, centre, w, h, material, m=Matrix.Identity(4), parent=None):
    """An upright rectangle facing -y: bottom left, bottom right, top right, top left — and its UV map
    the same way up, which is how the room knows the top of the sheet."""
    cx, cy, cz = centre
    verts = [m @ Vector(p) for p in ((cx - w / 2, cy, cz - h / 2), (cx + w / 2, cy, cz - h / 2),
                                    (cx + w / 2, cy, cz + h / 2), (cx - w / 2, cy, cz + h / 2))]
    return add(name, verts, [(0, 1, 2, 3)], material, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], parent=parent)


# ---- the room ------------------------------------------------------------------------
add('wall', [(-3.2, 0, 0), (3.2, 0, 0), (3.2, 0, 2.9), (-3.2, 0, 2.9)], [(0, 1, 2, 3)], WALL)
add('floor', [(-3.2, -3.4, 0), (3.2, -3.4, 0), (3.2, 0, 0), (-3.2, 0, 0)], [(0, 1, 2, 3)], FLOOR)
box('desk', (0, -0.42, 0.73), (3.9, 0.8, 0.04), WOOD)
for x in (-1.85, 1.85):
    box('desk_leg', (x, -0.42, 0.355), (0.05, 0.7, 0.71), FRAME)

# ---- the wall's objects: a board each, a sheet on it -----------------------------------
for target, x, w, h in (('quotes', -1.62, 0.40, 0.54), ('goals', -0.95, 0.52, 0.54), ('schedule', 0.92, 0.40, 0.54),
                        ('calendar', 1.55, 0.40, 0.54)):
    board = box(f'hs_{target}', (x, -0.012, 1.85), (w + 0.06, 0.024, h + 0.06), FRAME if target == 'quotes' else BOARD)
    sheet(f'face_{target}', (x, -0.026, 1.85), w, h, PAPER, parent=board)
board = box('hs_habits', (1.55, -0.012, 1.17), (0.44, 0.024, 0.56), WOOD)
sheet('face_habits', (1.55, -0.026, 1.17), 0.38, 0.50, PAPER, parent=board)

# ---- the desk's: the monitor, and two pads leant back on stands ---------------------------
monitor = box('hs_dashboard', (0, -0.26, 1.2), (0.74, 0.03, 0.45), DARK)
box('monitor_stand', (0, -0.24, 0.86), (0.07, 0.03, 0.24), DARK, parent=monitor)
box('monitor_foot', (0, -0.26, 0.756), (0.3, 0.2, 0.012), DARK, parent=monitor)
sheet('face_dashboard', (0, -0.276, 1.2), 0.70, 0.41, SCREEN, parent=monitor)
for target, x, turn in (('tasks', -0.95, -6), ('ideas', 0.95, 6)):
    lean = Matrix.Translation((x, -0.36, 0.752)) @ Matrix.Rotation(radians(turn), 4, 'Z') @ Matrix.Rotation(radians(-28), 4, 'X')
    pad = box(f'hs_{target}', (0, 0.012, 0.225), (0.36, 0.014, 0.46), BOARD if target == 'tasks' else WOOD, m=lean)
    sheet(f'face_{target}', (0, 0.003, 0.225), 0.32, 0.42, PAPER, m=lean, parent=pad)
    box(f'{target}_stand', (x, -0.2, 0.8), (0.14, 0.014, 0.2), FRAME, parent=pad)

# ---- where you stand ----------------------------------------------------------------------
camera_data = bpy.data.cameras.new('camera')
camera_data.sensor_fit = 'HORIZONTAL'
camera_data.angle = radians(53)
camera = bpy.data.objects.new('camera', camera_data)
camera.location = (0, -4.3, 1.75)
camera.rotation_euler = (Vector((0, 0, 1.3)) - Vector(camera.location)).to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(camera)
scene.camera = camera

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_cameras=True, export_lights=False, export_yup=True,
                          export_apply=True, export_animations=False, export_materials='EXPORT', export_extras=False)
print('[room] wrote', OUT, os.path.getsize(OUT), 'bytes')
