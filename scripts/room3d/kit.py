"""The kit every baked 3D room is built with (scripts/room3d/build.py runs it, in Blender): a material is
a name and the colour it bounces, a Part is one exported object made of flat faces — each with a texture
UV and a place in a lightmap chart — and the shapes below add such faces to a Part.

Blender is Z-up, metres. A room's desk wall is y = 0 and the room runs towards -y, where the camera sits.
A room module (rooms/<name>.py) does `from kit import *`, names its materials, and fills PARTS, FACES and
FX from its `build()`.
"""
import bpy
import random
from math import sin, cos, pi, radians, sqrt
from mathutils import Vector, Matrix

# ---- materials ---------------------------------------------------------------
MATERIALS = {}


def srgb(hex_):
    hex_ = hex_.lstrip('#')
    return tuple(int(hex_[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def mat(name, hex_):
    MATERIALS[name] = srgb(hex_)
    return name


# ---- geometry builder --------------------------------------------------------
PARTS = []


class Part:
    """One exported object: faces, each with a material, a texture UV and a
    place in a lightmap chart (a rectangle in metres, packed later)."""

    def __init__(self, name, atlas='B', bake=True, export=True, origin=None, density=1.0, shadow=True):
        self.name, self.atlas, self.bake, self.export = name, atlas, bake, export
        self.origin, self.density, self.shadow = origin, density, shadow
        self.verts, self.faces, self.fmat, self.fuv0, self.fchart, self.fuv1, self.fsmooth = [], [], [], [], [], [], []
        self.charts = []  # [w, h, scale] then, once packed, [w, h, scale, x, y, rotated]
        PARTS.append(self)

    def chart(self, w, h, d=1.0):
        self.charts.append([max(w, 0.004), max(h, 0.004), d * self.density])
        return len(self.charts) - 1

    def face(self, pts, material, uv0, chart, uv1, smooth=False):
        base = len(self.verts)
        self.verts.extend(tuple(p) for p in pts)
        self.faces.append(list(range(base, base + len(pts))))
        self.fmat.append(material)
        self.fuv0.append(uv0)
        self.fchart.append(chart)
        self.fuv1.append(uv1)
        self.fsmooth.append(smooth)


class Patch:
    """Let a kit shape sample an existing chart, or a rectangle of it, without allocating a chart."""

    def __init__(self, part, index, rect=(0, 0, 1, 1)):
        self.part, self.index, self.rect = part, index, rect

    def chart(self, w, h, d=1.0):
        return w, h

    def face(self, pts, material, uv0, chart, uv1, smooth=True):
        w, h = self.part.charts[self.index][:2]
        u, v, du, dv = self.rect
        mapped = [(w * (u + du * a / chart[0]), h * (v + dv * b / chart[1])) for a, b in uv1]
        self.part.face(pts, material, uv0, self.index, mapped, smooth)


def T(x=0.0, y=0.0, z=0.0, rz=0.0, rx=0.0, ry=0.0):
    """Place: rotate (degrees; x, then y, then z), then move."""
    m = Matrix.Translation((x, y, z))
    if rz:
        m = m @ Matrix.Rotation(radians(rz), 4, 'Z')
    if ry:
        m = m @ Matrix.Rotation(radians(ry), 4, 'Y')
    if rx:
        m = m @ Matrix.Rotation(radians(rx), 4, 'X')
    return m


def xf(m, pts):
    return [m @ Vector(p) for p in pts]


def box(part, m, sx, sy, sz, material, faces='xXyYzZ', d=1.0, uvo=(0.0, 0.0), mats=None):
    """A box centred on m's origin. `faces` picks the sides: lower case is
    the negative one. `mats` gives a side its own material."""
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    sides = {
        'X': ([(hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz), (hx, -hy, hz)], lambda p: (p[1], p[2]), sy, sz),
        'x': ([(-hx, hy, -hz), (-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz)], lambda p: (-p[1], p[2]), sy, sz),
        'Y': ([(hx, hy, -hz), (-hx, hy, -hz), (-hx, hy, hz), (hx, hy, hz)], lambda p: (-p[0], p[2]), sx, sz),
        'y': ([(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)], lambda p: (p[0], p[2]), sx, sz),
        'Z': ([(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)], lambda p: (p[0], p[1]), sx, sy),
        'z': ([(-hx, hy, -hz), (hx, hy, -hz), (hx, -hy, -hz), (-hx, -hy, -hz)], lambda p: (p[0], -p[1]), sx, sy),
    }
    for key in faces:
        pts, plane, w, h = sides[key]
        flat = [plane(p) for p in pts]
        chart = part.chart(w, h, d)
        uv1 = [(u + w / 2, v + h / 2) for u, v in flat]
        uv0 = [(u + uvo[0], v + uvo[1]) for u, v in flat]
        part.face(xf(m, pts), (mats or {}).get(key, material), uv0, chart, uv1)


def label(part, m, w, h, material, d=1.5):
    """An upright rectangle facing -y, its texture UV the whole picture."""
    pts = [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)]
    chart = part.chart(w, h, d)
    part.face(xf(m, pts), material, [(0, 0), (1, 0), (1, 1), (0, 1)], chart, [(0, 0), (w, 0), (w, h), (0, h)])


def lathe(part, m, profile, material, seg=20, d=1.0, cap_top=None, cap_bottom=None, flip=False, smooth=True):
    """A turned shape round local z: profile is [(radius, z)] from the bottom up."""
    rmax = max(r for r, _ in profile)
    length = [0.0]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        length.append(length[-1] + sqrt((r1 - r0) ** 2 + (z1 - z0) ** 2))
    w = 2 * pi * rmax
    chart = part.chart(w, length[-1], d)
    for j in range(len(profile) - 1):
        (r0, z0), (r1, z1) = profile[j], profile[j + 1]
        for i in range(seg):
            a0, a1 = 2 * pi * i / seg, 2 * pi * (i + 1) / seg
            pts = [(r0 * cos(a0), r0 * sin(a0), z0), (r0 * cos(a1), r0 * sin(a1), z0),
                   (r1 * cos(a1), r1 * sin(a1), z1), (r1 * cos(a0), r1 * sin(a0), z1)]
            uv = [(w * i / seg, length[j]), (w * (i + 1) / seg, length[j]),
                  (w * (i + 1) / seg, length[j + 1]), (w * i / seg, length[j + 1])]
            if r0 < 1e-6:
                pts, uv = pts[1:], uv[1:]
            elif r1 < 1e-6:
                pts, uv = pts[:3], uv[:3]
            if flip:
                pts, uv = pts[::-1], uv[::-1]
            part.face(xf(m, pts), material, uv, chart, uv, smooth)
    for cap_mat, (r, z), up in ((cap_top, profile[-1], True), (cap_bottom, profile[0], False)):
        if cap_mat is None or r < 1e-6:
            continue
        ring = [(r * cos(2 * pi * i / seg), r * sin(2 * pi * i / seg), z) for i in range(seg)]
        if up == flip:
            ring = ring[::-1]
        uv = [(p[0] + r, p[1] + r) for p in ring]
        part.face(xf(m, ring), cap_mat, uv, part.chart(2 * r, 2 * r, d), uv)


def cyl(part, m, r, h, material, seg=20, d=1.0, cap=None, r_top=None, bottom=False):
    cap = material if cap is None else cap
    lathe(part, m, [(r, 0), (r if r_top is None else r_top, h)], material, seg, d, cap_top=cap,
          cap_bottom=cap if bottom else None)


def ball(part, m, rx, ry, rz, material, seg=16, rings=8, d=1.0):
    profile = [(sin(pi * k / rings), -cos(pi * k / rings)) for k in range(rings + 1)]
    profile[0], profile[-1] = (0.0, -1.0), (0.0, 1.0)
    lathe(part, m @ Matrix.Diagonal((rx, ry, rz, 1)), profile, material, seg, d * max(rx, ry, rz))


def tube(part, path, r, material, seg=6, d=1.0):
    """A round wire along world points."""
    pts = [Vector(p) for p in path]
    tangents = []
    for i in range(len(pts)):
        t = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        tangents.append(t.normalized())
    n = tangents[0].orthogonal().normalized()
    rings, along = [], [0.0]
    for i, (p, t) in enumerate(zip(pts, tangents)):
        n = (n - t * n.dot(t)).normalized()
        b = t.cross(n)
        rings.append([p + r * (cos(2 * pi * k / seg) * n + sin(2 * pi * k / seg) * b) for k in range(seg)])
        if i:
            along.append(along[-1] + (p - pts[i - 1]).length)
    w = 2 * pi * r
    start = 0
    while start < len(pts) - 1:
        end = start + 1
        while end < len(pts) - 1 and along[end + 1] - along[start] < 0.5:
            end += 1
        chart = part.chart(along[end] - along[start], w, d)
        for i in range(start, end):
            for k in range(seg):
                k1 = (k + 1) % seg
                quad = [rings[i][k], rings[i][k1], rings[i + 1][k1], rings[i + 1][k]]
                u0, u1 = along[i] - along[start], along[i + 1] - along[start]
                uv = [(u0, w * k / seg), (u0, w * (k + 1) / seg), (u1, w * (k + 1) / seg), (u1, w * k / seg)]
                part.face(quad, material, uv, chart, uv, True)
        start = end


def leaf(part, base, direction, normal, length, width, material, droop=0.25, fold=0.12, sway=1.0, d=0.7):
    """A leaf from its stem end. The texture UV carries how much it moves
    in the page's breeze (u) and a phase of its own (v)."""
    dvec = Vector(direction).normalized()
    nvec = Vector(normal)
    nvec = (nvec - dvec * nvec.dot(dvec)).normalized()
    bvec = nvec.cross(dvec)
    rows = [(0.0, 0.10), (0.28, 0.5), (0.66, 0.42), (1.0, 0.04)]
    chart = part.chart(length, width, d)
    phase = random.random()

    def point(s, t, half):
        return (Vector(base) + dvec * (s * length) + bvec * (t * half * width)
                + nvec * (-droop * length * s * s + fold * width * abs(t) * half * 2))

    for (s0, h0), (s1, h1) in zip(rows, rows[1:]):
        for t0, t1 in ((-1, 0), (0, 1)):
            pts = [point(s0, t0, h0), point(s1, t0, h1), point(s1, t1, h1), point(s0, t1, h0)]
            uv1 = [(s0 * length, (t0 * h0 + 0.5) * width), (s1 * length, (t0 * h1 + 0.5) * width),
                   (s1 * length, (t1 * h1 + 0.5) * width), (s0 * length, (t1 * h0 + 0.5) * width)]
            uv0 = [(sway * s, phase) for s in (s0, s1, s1, s0)]
            part.face(pts, material, uv0, chart, uv1, True)


# ---- what a room tells the page ----------------------------------------------------
FX = {}                                         # places the page animates (Blender coordinates)
# What answers a click besides the modules' objects and the cat (scene3d/things.ts): the Part `do_<name>`,
# and any `do_<name>_<n>` that move with it, each turning on its own origin.
THINGS = {}
# The lamps someone can turn on and off. Each one's light is baked by itself (build.py bake --lamp), so the
# room can be drawn with or without it: what it is brightest at (1) and how bright at each hour; `nodes`,
# the parts of it that glow; `light`, what adds it to the scene (none: too small to light anything but itself).
LAMPS = {}
HOTSPOT_BOUNDS = {}                             # a hotspot outlined by other points than its whole object
# Each module's face: the flat sheet or screen its object shows it on. `panel` is where the module
# opens when the camera has come up to it; `card` (the same, unless given) is where its widget
# shows from across the room. Corners: top left, top right, bottom right, bottom left.
FACES = {}


def thing(name, does, **more):
    """The Part `do_<name>` answers a click: `does` is how it moves (or, 'switch', the `lamp` it turns on and off)."""
    THINGS[name] = {'does': does, **more}


def lamp(name, light=None, nodes=(), colour=(1.0, 0.70, 0.40), day=0.8, dusk=0.8, night=1.0):
    LAMPS[name] = {'light': light, 'nodes': list(nodes), 'colour': colour, 'hours': {'day': day, 'dusk': dusk, 'night': night}}


def face_rect(m, w, h):
    """The corners of an upright rectangle facing -y, as `label` draws one."""
    return [tuple(m @ Vector(p)) for p in ((-w / 2, 0, h / 2), (w / 2, 0, h / 2), (w / 2, 0, -h / 2), (-w / 2, 0, -h / 2))]


# ---- light ---------------------------------------------------------------------------
def add_light(name, kind, location, energy, colour, **kw):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = colour
    for key, value in kw.items():
        if key not in ('aim', 'rotation'):
            setattr(data, key, value)
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    if 'aim' in kw:
        obj.rotation_euler = Vector(kw['aim']).normalized().to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(obj)
    return obj


def set_sky(colour, strength):
    """The world's light: what comes in at the window besides the sun."""
    scene = bpy.context.scene
    world = scene.world or bpy.data.worlds.new('world')
    scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes.get('Background')
    background.inputs['Color'].default_value = (*colour, 1)
    background.inputs['Strength'].default_value = strength


def blender(p):
    """The page's (x, y up, z towards the camera), as the manifest keeps places, back in Blender's."""
    return (p[0], -p[2], p[1])
