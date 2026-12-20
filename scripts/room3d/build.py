"""Baked 3D rooms: a room's geometry, its lightmap atlases and their bakes.

Run with Blender (5.x), headless. See docs/DEVELOPING.md -> "The 3D rooms".

  blender -b -P scripts/room3d/build.py -- build --room loft
  blender -b <work>/loft.blend -P scripts/room3d/build.py -- bake --room loft --phase dusk
  blender -b <work>/loft.blend -P scripts/room3d/build.py -- bake --room loft --lamp lamp
  blender -b <work>/loft.blend -P scripts/room3d/build.py -- preview --room loft --phase dusk
  blender -b -P scripts/room3d/build.py -- spots --room loft

A room is a module in rooms/ (loft, cabin, seaside): its materials, its geometry and its light at each
hour, written with the shapes in kit.py. `build` makes every object from that code, packs two lightmap
atlases (A: the room and its furniture, B: everything on it), writes room.glb and room.json into the
room's folder under public/wallpapers, and saves <room>.blend for the other two. `bake` lights the room
for one hour and bakes its diffuse light (no colour) into both atlases; the page multiplies it with each
surface's own colour or drawn texture. A lamp that can be turned on and off (LAMPS) is no hour's: its
light is baked by itself, in grey, and the page adds it while the lamp is on. `preview` renders the camera's view with Cycles for a look at
geometry and light before any of it reaches the page. `spots` builds nothing: it prints, again, where the
camera sees each object and face (the lines for presets.ts) and whether every face is seen whole.
"""
import bpy
import bmesh
import sys
import os
import json
import random
import importlib
from math import radians, sqrt
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


COMMAND = argv[0] if argv else 'build'
ROOM = arg('--room', 'loft')
WORK = arg('--work', os.path.join(os.environ.get('TEMP', '/tmp'), 'room3d'))
PHASE = arg('--phase', 'dusk')
LAMP = arg('--lamp')
SIZE = int(arg('--size', '2048'))
SAMPLES = int(arg('--samples', '160'))
BLEND = os.path.join(WORK, f'{ROOM}.blend')

# A room's leaves, books and scattered papers fall the same way every time it is built.
random.seed(20261116)

import kit  # noqa: E402
from kit import PARTS, MATERIALS, FX, FACES, THINGS, LAMPS, HOTSPOT_BOUNDS, lin, set_sky  # noqa: E402

room = importlib.import_module(f'rooms.{ROOM}')
OUT = os.path.join(REPO, 'public', 'wallpapers', room.FOLDER)
MANIFEST = os.path.join(OUT, 'room.json')


# ---- lightmap atlases ----------------------------------------------------------
PAD_TEXELS = 5


def pack(atlas):
    """Shelf-pack every chart of an atlas into a square, as small as fits."""
    charts = [(part, index) for part in PARTS if part.bake and part.atlas == atlas for index in range(len(part.charts))]
    sized = []
    for part, index in charts:
        w, h, scale = part.charts[index][:3]
        w, h = w * scale, h * scale
        sized.append((part, index, max(w, h), min(w, h), w < h))
    sized.sort(key=lambda c: -c[3])
    side = sqrt(sum(c[2] * c[3] for c in sized)) * 1.02
    while True:
        pad = PAD_TEXELS / SIZE * side
        x = y = pad
        shelf = 0.0
        placed = []
        fits = True
        for part, index, w, h, rotated in sized:
            if w + 2 * pad > side:
                fits = False
                break
            if x + w + pad > side:
                x, y, shelf = pad, y + shelf + pad, 0.0
            placed.append((part, index, x, y, rotated))
            x += w + pad
            shelf = max(shelf, h)
        if fits and y + shelf + pad <= side:
            break
        side *= 1.02
    for part, index, x, y, rotated in placed:
        part.charts[index] = part.charts[index][:3] + [x / side, y / side, rotated]
    used = sum(c[2] * c[3] for c in sized) / (side * side)
    # The layout's fingerprint: the same one after a change means the baked light still fits.
    import hashlib
    layout = sorted((round(part.charts[index][0], 5), round(part.charts[index][1], 5), round(x / side, 6), round(y / side, 6), rotated)
                    for part, index, x, y, rotated in placed)
    mark = hashlib.sha1(repr(layout).encode()).hexdigest()[:10]
    print(f'[room] atlas {atlas}: {len(sized)} charts, {side:.2f} m a side, {SIZE / side:.0f} texels/m, {used:.0%} used, layout {mark}')
    return side


def to_meshes():
    sides = {atlas: pack(atlas) for atlas in 'AB'}
    materials = {}
    for name, colour in MATERIALS.items():
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (*[lin(c) for c in colour], 1)
        bsdf.inputs['Roughness'].default_value = 0.85
        materials[name] = m
    for part in PARTS:
        origin = Vector((0, 0, 0))
        if part.origin == 'center':
            lo = Vector([min(v[i] for v in part.verts) for i in range(3)])
            hi = Vector([max(v[i] for v in part.verts) for i in range(3)])
            origin = (lo + hi) / 2
        elif part.origin:
            origin = Vector(part.origin)
        mesh = bpy.data.meshes.new(part.name)
        mesh.from_pydata([tuple(Vector(v) - origin) for v in part.verts], [], part.faces)
        names = sorted(set(part.fmat))
        for name in names:
            mesh.materials.append(materials[name])
        mesh.polygons.foreach_set('material_index', [names.index(name) for name in part.fmat])
        mesh.polygons.foreach_set('use_smooth', part.fsmooth)
        tex = mesh.uv_layers.new(name='tex')
        lm = mesh.uv_layers.new(name='lm')
        side = sides.get(part.atlas, 1.0)
        uv0, uv1 = [], []
        for f in range(len(part.faces)):
            for u, v in part.fuv0[f]:
                uv0 += [u, v]
            if part.bake:
                w, h, scale, cx, cy, rotated = part.charts[part.fchart[f]]
                for u, v in part.fuv1[f]:
                    u, v = (v, u) if rotated else (u, v)
                    uv1 += [cx + u * scale / side, cy + v * scale / side]
            else:
                uv1 += [0.0, 0.0] * len(part.faces[f])
        tex.data.foreach_set('uv', uv0)
        lm.data.foreach_set('uv', uv1)
        tex.active_render = True
        mesh.uv_layers.active = lm
        mesh.update()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(part.name, mesh)
        obj.location = origin
        obj['atlas'] = part.atlas if part.bake else ''
        obj['room_bake'] = part.bake
        obj['room_export'] = part.export
        obj.visible_shadow = part.shadow
        bpy.context.scene.collection.objects.link(obj)
    print(f'[room] {len(PARTS)} objects, {sum(len(p.faces) for p in PARTS)} faces')


def three(p):
    """Blender (x, y, z) as the page's (x, y up, z towards the camera)."""
    return [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]


def page(value):
    """A place a room noted (Blender's coordinates) as the page keeps it: y up, z towards the camera."""
    if isinstance(value, dict):
        if 'x0' in value and 'z0' in value:  # an upright frame in the wall: the window, a screen
            return {'x0': value['x0'], 'x1': value['x1'], 'y0': value['z0'], 'y1': value['z1'], 'z': -value['y']}
        return {key: page(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        if value and all(isinstance(item, (int, float)) for item in value):
            if len(value) == 3:
                return three(value)
            if len(value) == 4:  # a point and a size
                return three(value[:3]) + [value[3]]
            return list(value)
        return [page(item) for item in value]
    return value


def write_manifest(update):
    data = {}
    if os.path.exists(MANIFEST):
        with open(MANIFEST) as f:
            data = json.load(f)
    for key, value in update.items():
        if isinstance(value, dict) and isinstance(data.get(key), dict) and key == 'light':
            data[key].update(value)
        elif key == 'lamps':
            # What is baked of a lamp stays with it when the room is built again.
            before = data.get('lamps', {})
            data['lamps'] = {name: {**{k: v for k, v in before.get(name, {}).items() if k in ('light', 'colour')}, **lamp} for name, lamp in value.items()}
        else:
            # Replaced whole, not merged: a face or a lamp that is gone must not linger.
            data[key] = value
    if os.path.exists(MANIFEST):
        with open(MANIFEST) as f:
            if json.load(f) == data:
                return
    with open(MANIFEST, 'w') as f:
        json.dump(data, f, indent=1)


def add_camera():
    cam_data = bpy.data.cameras.new('camera')
    cam_data.sensor_fit = 'HORIZONTAL'
    cam_data.angle = radians(room.CAM_HFOV)
    cam = bpy.data.objects.new('camera', cam_data)
    cam.location = room.CAM_POS
    cam.rotation_euler = (Vector(room.CAM_TARGET) - Vector(room.CAM_POS)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam


def print_hotspots():
    """Each hotspot's object as the camera at rest sees it: the lines for presets.ts."""
    from bpy_extras.object_utils import world_to_camera_view
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    bpy.context.view_layer.update()
    names = {'dashboard': 'DASHBOARD_TARGET'}
    lines = []
    for part in PARTS:
        if not part.name.startswith('hs_'):
            continue
        target = part.name[3:]
        seen = [world_to_camera_view(scene, scene.camera, Vector(v)) for v in HOTSPOT_BOUNDS.get(target, part.verts)]
        x0, x1 = min(p.x for p in seen) * 100 - 0.5, max(p.x for p in seen) * 100 + 0.5
        y0, y1 = (1 - max(p.y for p in seen)) * 100 - 0.7, (1 - min(p.y for p in seen)) * 100 + 0.7
        lines.append(f"    [{names.get(target, repr(target))}, {x0:.2f}, {y0:.2f}, {x1 - x0:.2f}, {y1 - y0:.2f}],")
    print('[room] hotspots for src/features/room/presets.ts:')
    print(chr(10).join(lines))
    # Each face's card as the camera at rest sees it (percent of the picture, the corners in order), and
    # the size it is laid out at: its width on a 1920-wide picture, so its text is true to size there.
    lines = []
    for target, face in FACES.items():
        quad = face.get('card', face['panel'])
        seen = [world_to_camera_view(scene, scene.camera, Vector(v)) for v in quad]
        corners = ', '.join(f'[{p.x * 100:.2f}, {(1 - p.y) * 100:.2f}]' for p in seen)
        width = ((seen[1].x - seen[0].x) + (seen[2].x - seen[3].x)) / 2 * 1920
        ratio = (Vector(quad[0]) - Vector(quad[3])).length / (Vector(quad[1]) - Vector(quad[0])).length
        key = '[DASHBOARD_TARGET]' if target == 'dashboard' else target
        lines.append(f"    {key}: {{ w: {round(width)}, h: {round(width * ratio)}, quad: [{corners}] }},")
    print('[room] faces for src/features/room/presets.ts:')
    print(chr(10).join(lines))


def check_faces():
    """A face has to be seen whole from the camera at rest: say what stands in front of any that isn't."""
    scene = bpy.context.scene
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eye = Vector(room.CAM_POS)
    clear = True
    for target, face in FACES.items():
        for key, quad in face.items():
            corners = [Vector(v) for v in quad]
            centre = sum(corners, Vector()) / 4
            for sample in [centre] + [corner.lerp(centre, 0.12) for corner in corners]:
                direction = sample - eye
                hit, location, _normal, _index, obj, _matrix = scene.ray_cast(depsgraph, eye, direction.normalized(),
                                                                              distance=direction.length - 0.012)
                if hit and obj.visible_shadow:
                    clear = False
                    print(f'[room] !! {target}.{key} is behind {obj.name} at {tuple(round(c, 3) for c in location)}')
                    break
    if clear:
        print(f'[room] every face is seen whole from the camera ({len(FACES)} faces)')


def command_build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    room.build()
    to_meshes()
    add_camera()
    # Keep the simple receivers in the bake file. Close-up geometry samples their light, so its UVs
    # may overlap. It belongs only in the exported scene, never in a subsequent Cycles bake.
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    export_meshes()
    for obj in bpy.context.scene.objects:
        obj.select_set(bool(obj.get('room_export')) and obj.type == 'MESH')
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, 'room.glb'), export_format='GLB', use_selection=True, export_apply=False,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_cameras=False, export_lights=False,
        export_extras=True, export_yup=True, export_animations=False, export_skins=False, export_morph=False,
    )
    print_hotspots()
    check_faces()
    update = {
        'camera': {'position': three(room.CAM_POS), 'target': three(room.CAM_TARGET), 'hfov': room.CAM_HFOV},
        'fx': {key: page(value) for key, value in FX.items()},
        'things': {name: page(value) for name, value in THINGS.items()},
        'lamps': {name: {'hours': each['hours'], 'nodes': each['nodes']} for name, each in LAMPS.items()},
        'faces': {target: {key: [three(p) for p in quad] for key, quad in face.items()} for target, face in FACES.items()},
    }
    # What the page should know about the room besides its shape: the view from its window, its look by the hour.
    for key in ('SCENERY', 'LOOK'):
        if hasattr(room, key):
            update[key.lower()] = getattr(room, key)
    write_manifest(update)
    print('[room] built', os.path.join(OUT, 'room.glb'))


def export_meshes():
    from rooms.details import refine
    from rooms.tabby import refine_cat
    layout = [(p.name, [c[:3] for c in p.charts]) for p in PARTS]
    refine()
    refine_cat()
    if layout != [(p.name, [c[:3] for c in p.charts]) for p in PARTS]:
        raise ValueError('Export details changed the bake layout')
    to_meshes()
    add_camera()


def command_spots():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    room.build()
    export_meshes()
    print_hotspots()
    check_faces()


# ---- light, by the hour -------------------------------------------------------
def light_phase(phase):
    scene = bpy.context.scene
    for obj in [o for o in scene.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(obj, do_unlink=True)
    with open(MANIFEST) as f:
        fx = json.load(f)['fx']
    if LAMP:
        # The lamp by itself, in the dark.
        set_sky((0, 0, 0), 0)
        LAMPS[LAMP]['light'](fx)
    else:
        room.light(phase, fx)


def cycles(samples):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 5
    # A bounce that lands beside a bulb comes back as a speck: clamp it.
    scene.cycles.sample_clamp_indirect = 2.5
    scene.cycles.device = 'CPU'
    if arg('--device', 'gpu') == 'gpu':
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
            try:
                prefs.compute_device_type = kind
            except TypeError:
                continue
            prefs.refresh_devices()
            found = [d for d in prefs.devices if d.type == kind]
            if found:
                for d in prefs.devices:
                    d.use = d.type == kind
                scene.cycles.device = 'GPU'
                print(f'[room] rendering on {found[0].name}')
                break
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    return scene


def see_through(obj):
    """Glass: looked through, in a preview as on the page."""
    return obj.type == 'MESH' and len(obj.data.materials) > 0 and all(m.name == 'glass' for m in obj.data.materials)


def command_preview():
    room.build()  # for what its lamps are: the meshes are in the .blend
    scene = cycles(int(arg('--samples', '48')))
    light_phase(PHASE)
    if not LAMP and PHASE != 'day':
        with open(MANIFEST) as f:
            fx = json.load(f)['fx']
        for each in LAMPS.values():
            if each['light']:
                each['light'](fx)
    for obj in scene.objects:
        if see_through(obj):
            obj.hide_render = True
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.view_settings.exposure = float(arg('--exposure', '0'))
    scene.render.filepath = os.path.join(WORK, f'{ROOM}-preview-{PHASE}.png')
    bpy.ops.render.render(write_still=True)
    print('[room] preview', scene.render.filepath)


def despeckle(np, rgb):
    """Put a texel far brighter than its neighbours back among them."""
    padded = np.pad(rgb, ((1, 1), (1, 1), (0, 0)), mode='edge')
    around = np.stack([padded[1 + dy:1 + dy + rgb.shape[0], 1 + dx:1 + dx + rgb.shape[1]]
                       for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dx, dy) != (0, 0)])
    median = np.median(around, axis=0)
    weight = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    speck = (rgb @ weight) > (median @ weight) * 1.5 + 0.004
    out = rgb.copy()
    out[speck] = median[speck]
    return out


def smooth(np, rgb):
    """Take the grain out of dim light: each texel with its neighbours, two texels round (a centimetre of
    wall). A plain painted wall shows every sample's noise; brick never did. The bake's margin round each
    chart is wider than this reaches, so nothing bleeds in from outside it."""
    kernel = np.array([1, 4, 6, 4, 1], dtype=np.float32) / 16
    out = rgb
    for axis in (0, 1):
        padded = np.pad(out, [(2, 2) if a == axis else (0, 0) for a in range(3)], mode='edge')
        out = sum(kernel[k] * np.take(padded, range(k, k + rgb.shape[axis]), axis=axis) for k in range(5))
    return out.astype(np.float32)


def command_bake():
    import numpy as np
    room.build()  # for what its lamps are: the meshes are in the .blend
    scene = cycles(SAMPLES)
    light_phase(PHASE)
    baked = [o for o in scene.objects if o.type == 'MESH' and o.get('room_bake')]
    for obj in scene.objects:
        if obj.type == 'MESH' and not obj.get('room_bake') and obj.name != 'shell':
            obj.hide_render = True
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = 'EXTEND'
    scene.render.bake.use_selected_to_active = False
    phases, tints = {}, []
    for atlas in 'AB':
        image = bpy.data.images.new(f'light-{atlas}', SIZE, SIZE, alpha=False, float_buffer=True)
        image.colorspace_settings.name = 'Linear Rec.709'
        for material in bpy.data.materials:
            nodes = material.node_tree.nodes
            node = nodes.get('bake') or nodes.new('ShaderNodeTexImage')
            node.name = 'bake'
            node.image = image
            nodes.active = node
        bpy.ops.object.select_all(action='DESELECT')
        targets = [o for o in baked if o.get('atlas') == atlas]
        for obj in targets:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = targets[0]
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=6)
        pixels = np.empty(SIZE * SIZE * 4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        rgb = smooth(np, despeckle(np, pixels.reshape(SIZE, SIZE, 4)[:, :, :3]))
        lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
        lit = lum[lum > 1e-5]
        if LAMP:
            # One colour for all of it — the lamp's, as the room gives it back — and the rest in grey.
            tint = rgb[lum > 1e-5].mean(axis=0)
            tints.append(tint / float(tint @ np.array([0.2126, 0.7152, 0.0722])))
            rgb = np.repeat(lum[:, :, None], 3, axis=2)
        # What the picture's white stands for: nearly the brightest texel — but never so far above the
        # rest that everything else is left a few shades of black. (A lamp's own shade, lit from inside
        # at a hand's width, is hundreds of times brighter than the wall: let it clip.)
        top = float(np.percentile(lit, 99.7)) * 1.15
        scale = float(np.clip(min(top, float(np.median(lit)) * 32), 0.5, 12.0))
        if LAMP:
            # A lamp lights a corner and leaves the rest in the dark: what is nearest it says what white is.
            scale = float(np.clip(top, 0.1, 6.0))
        out = np.ones((SIZE, SIZE, 4), dtype=np.float32)
        out[:, :, :3] = np.clip(rgb / scale, 0, 1)
        result = bpy.data.images.new(f'out-{atlas}', SIZE, SIZE, alpha=False, float_buffer=True)
        result.colorspace_settings.name = 'Linear Rec.709'
        result.pixels.foreach_set(out.ravel())
        scene.render.image_settings.file_format = 'WEBP'
        scene.render.image_settings.color_mode = 'RGB'
        scene.render.image_settings.quality = 92
        path = os.path.join(OUT, f'lamp-{LAMP}-{atlas}.webp' if LAMP else f'light-{atlas}-{PHASE}.webp')
        result.save_render(path, scene=scene)
        phases[atlas] = round(scale, 4)
        print(f'[room] baked {path}: scale {scale:.3f}, median {float(np.median(lit)):.3f}')
    if LAMP:
        with open(MANIFEST) as f:
            lamps = json.load(f)['lamps']
        lamps[LAMP].update(light=phases, colour=[round(float(c), 4) for c in sum(tints) / len(tints)])
        write_manifest({'lamps': lamps})
    else:
        write_manifest({'light': {PHASE: phases}})


if COMMAND == 'build':
    command_build()
elif COMMAND == 'bake':
    command_bake()
elif COMMAND == 'preview':
    command_preview()
elif COMMAND == 'spots':
    command_spots()
else:
    raise SystemExit(f'unknown command {COMMAND}')
