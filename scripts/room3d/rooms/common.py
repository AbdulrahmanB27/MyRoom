"""What the rooms after the loft are furnished from: the modules' objects — each with its face — and the
things that sit round them, placed and coloured by the room. (The loft, written before there was
a second room, still has most of its own lines in loft.py.)

Every module's object is a Part named `hs_<module>`; its face goes into FACES, what the page animates
into FX. A room calls these with where and in what material, then adds what is its own.
"""
import random
from math import sin, cos, pi, sqrt, radians
from mathutils import Vector, Matrix
from kit import *

# ---- materials every room has: what things are made of, whatever the walls are ----------------
WOOD_DARK = mat('wood_dark', '#4a3226')
WOOD_MID = mat('wood_mid', '#7a5234')
WOOD_LIGHT = mat('wood_light', '#c49a63')
IRON = mat('iron', '#2b2622')
STEEL = mat('steel', '#b9b4ac')
BRASS = mat('brass', '#c9a257')
BEZEL = mat('bezel', '#1c1b1f')
SCREEN = mat('screen', '#101624')
KEYS = mat('label_keyboard', '#2a282c')
MAT_DESK = mat('deskmat', '#2f2c33')
PAPER = mat('paper', '#f1e6cf')
PAPER_YELLOW = mat('paper_yellow', '#f0cf7a')
PAPER_PURPLE = mat('paper_purple', '#b9a2e0')
CORK = mat('cork', '#b98654')
TEAL = mat('teal', '#2f6f6a')
WHITE = mat('ceramic', '#efe9dd')
TERRACOTTA = mat('terracotta', '#b5613c')
SOIL = mat('soil', '#3a2a20')
LEAF_A = mat('leaf_a', '#2f6a48')
LEAF_B = mat('leaf_b', '#4a8a58')
LEAF_C = mat('leaf_c', '#3a7a66')
STEM = mat('stem', '#4a5a34')
BULB = mat('bulb', '#fff0c8')
WIRE = mat('wire', '#2a2420')
CAT = mat('cat', '#d98743')
CAT_DARK = mat('cat_dark', '#b5652c')
CAT_LIGHT = mat('cat_light', '#f0d2a8')
WAX = mat('wax', '#f3e8d2')
COFFEE = mat('coffee', '#3a2318')
BLUE = mat('pad_blue', '#3f6fa8')
KRAFT = mat('kraft', '#a8845a')
PIN_RED = mat('pin_red', '#c9483f')
PIN_GOLD = mat('pin_gold', '#e0b257')
PENCIL = mat('pencil', '#d9a441')
GLASS = mat('glass', '#9fb4c4')
PLATE = mat('plate', '#f4ead2')                  # the card on the box of ideas: how many is written on it
BOOKS = [mat(f'book_{i}', h) for i, h in enumerate(
    ['#b5543f', '#3f6b6b', '#d9b25f', '#5a4a78', '#7d8f5a', '#c98a6a', '#2f4858', '#e8dcc0', '#8a3a44'])]
# Sheets the page draws a picture on (drawnTextures.ts), named `label_*`: here, the colour each bounces.
for name, hex_ in {
    'label_quote': '#efe4cc', 'label_calendar': '#f1e8d6', 'label_tasks': '#f4ecda', 'label_habits': '#f1e6cf',
    'label_clock': '#f2ecdf', 'label_photo_a': '#e6c9a8', 'label_photo_b': '#c7b6e0', 'label_note': '#f1e6cf', 'label_goal': '#f3e9d2',
}.items():
    mat(name, hex_)

WARM = (1.0, 0.70, 0.40)


# ---- the room itself ---------------------------------------------------------------------------
def shell(room_w, room_h, depth, wall_t, walls, floor, outside):
    """What the camera never sees but the light bounces off: the rest of the room behind it, and the
    outside of the window's wall, which keeps the sky's light to the window."""
    part = Part('shell', bake=False, export=False)
    box(part, T(0, -depth - 1.75, -0.05), room_w + 0.2, 3.3, 0.1, floor, 'Z')
    box(part, T(0, -(depth + 3.4) / 2, room_h + 0.05), room_w + 0.2, depth + 3.4, 0.1, walls, 'z')
    box(part, T(-room_w / 2 - 0.05, -(depth + 3.4) / 2, room_h / 2), 0.1, depth + 3.4, room_h, walls, 'X')
    box(part, T(room_w / 2 + 0.05, -(depth + 3.4) / 2, room_h / 2), 0.1, depth + 3.4, room_h, walls, 'x')
    box(part, T(0, -depth - 3.45, room_h / 2), room_w + 0.2, 0.1, room_h, walls, 'Y')
    box(part, T(0, wall_t + 0.02, room_h / 2), room_w + 0.4, 0.04, room_h + 0.3, outside, 'xXzZ')
    return part


def wall_piece(part, material, x0, x1, z0, z1, d=1.0):
    """A stretch of the desk's wall (y = 0, facing the room), its texture in world metres so pieces meet."""
    if x1 - x0 < 1e-4 or z1 - z0 < 1e-4:
        return
    pts = [(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)]
    w, h = x1 - x0, z1 - z0
    part.face(pts, material, [(p[0], p[2]) for p in pts], part.chart(w, h, d), [(0, 0), (w, 0), (w, h), (0, h)])


def wall_round(part, material, room_w, room_h, opening, near=3.5, bottom=0.0):
    """The desk's wall round a square opening (x0, x1, z0, z1): finer where the camera looks, coarse beyond."""
    x0, x1, z0, z1 = opening
    wall_piece(part, material, -near, x0, bottom, room_h)
    wall_piece(part, material, x1, near, bottom, room_h, d=1.15)
    wall_piece(part, material, x0, x1, bottom, z0)
    wall_piece(part, material, x0, x1, z1, room_h)
    wall_piece(part, material, -room_w / 2, -near, bottom, room_h, d=0.45)
    wall_piece(part, material, near, room_w / 2, bottom, room_h, d=0.45)


def floor(part, material, room_w, depth=3.4, d=0.6):
    half = room_w / 2
    pts = [(-half, -depth, 0), (half, -depth, 0), (half, 0, 0), (-half, 0, 0)]
    part.face(pts, material, [(p[0], p[1]) for p in pts], part.chart(room_w, depth, d), [(0, 0), (room_w, 0), (room_w, depth), (0, depth)])


def window_glass(opening, y):
    """The pane (the page draws a reflection sliding on it), and where the window is for the sky behind it."""
    x0, x1, z0, z1 = opening
    glass = Part('glass', bake=False, shadow=False)
    pts = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
    glass.face(pts, GLASS, [(0, 0), (1, 0), (1, 1), (0, 1)], glass.chart(x1 - x0, z1 - z0), [(0, 0), (x1 - x0, 0), (x1 - x0, z1 - z0), (0, z1 - z0)])
    FX['window'] = {'x0': x0, 'x1': x1, 'z0': z0, 'z1': z1, 'y': y - 0.012}
    return glass


def desk_top(part, material, z, width=6.4, depth=0.80, thick=0.044, apron=None):
    box(part, T(0, -depth / 2 - 0.02, z - thick / 2), width, depth, thick, material, 'yZz', d=1.5)
    if apron:
        box(part, T(0, -depth + 0.02, z - thick - 0.045), width - 0.1, 0.03, 0.09, apron, 'yz', d=0.8)


# ---- the modules' objects -----------------------------------------------------------------------------
def bars(part, x, z, w, h, bar, depth, material, y=None):
    """A frame's four bars round a w by h opening on the wall."""
    y = -depth / 2 if y is None else y
    for dx, dz, sx, sz in ((0, h / 2, w + bar * 1.8, bar), (0, -h / 2, w + bar * 1.8, bar), (-w / 2, 0, bar, h), (w / 2, 0, bar, h)):
        box(part, T(x + dx, y, z + dz), sx, depth, sz, material, 'xXyzZ')


def quote_frame(x, z, frame, w=0.40, h=0.54):
    """Quotes: a framed sheet."""
    part = Part('hs_quotes', origin='center')
    bars(part, x, z, w, h, 0.028, 0.032, frame)
    label(part, T(x, -0.008, z), w, h, 'label_quote')
    FACES['quotes'] = {'panel': face_rect(T(x, -0.008, z), w - 0.03, h - 0.03)}
    return part


def pinboard(x, z, frame, board, uv=4.0, w=0.84, h=0.60, card_dx=-0.14):
    """Goals: a board with the goals' card pinned in it, photos and notes round it, a thread climbing between pins."""
    part = Part('hs_goals', origin='center')
    bars(part, x, z, w, h, 0.035, 0.03, frame)
    pts = [(x - w / 2, -0.008, z - h / 2), (x + w / 2, -0.008, z - h / 2), (x + w / 2, -0.008, z + h / 2), (x - w / 2, -0.008, z + h / 2)]
    part.face(pts, board, [(p[0] * uv, p[2] * uv) for p in pts], part.chart(w, h, 1.4), [(0, 0), (w, 0), (w, h), (0, h)])
    card = T(x + card_dx, -0.011, z - 0.005)
    label(part, card, 0.38, 0.47, 'label_goal')
    FACES['goals'] = {'panel': face_rect(T(x, -0.008, z), w - 0.035, h - 0.035), 'card': face_rect(card, 0.38, 0.47)}
    for sx in (-1, 1):
        ball(part, T(x + card_dx + sx * 0.15, -0.016, z + 0.21), 0.008, 0.008, 0.008, PIN_RED, 8, 4)
    side = 1 if card_dx < 0 else -1  # the photos and notes go on the card's other side
    pinned = [  # dx, dz, w, h, material, tilt
        (0.17, 0.17, 0.15, 0.16, 'label_photo_a', 6), (0.33, 0.14, 0.13, 0.13, 'label_photo_b', -5),
        (0.16, -0.03, 0.13, 0.085, 'label_note', -4), (0.32, -0.05, 0.12, 0.085, 'label_note', 5),
        (0.15, -0.19, 0.12, 0.08, 'label_note', 3), (0.33, -0.20, 0.10, 0.10, PAPER_PURPLE, -6),
        (-0.355, 0.20, 0.06, 0.06, PAPER_YELLOW, 5), (-0.355, -0.19, 0.06, 0.07, PAPER_PURPLE, -7),
    ]
    thread = []
    for dx, dz, pw, ph, material, tilt in pinned:
        m = T(x + side * dx, -0.012, z + dz, ry=tilt)
        if material.startswith('label_'):
            label(part, m, pw, ph, material)
        else:
            box(part, m, pw, 0.002, ph, material, 'y')
        pin = Vector((x + side * dx, -0.016, z + dz + ph / 2 - 0.012))
        ball(part, T(*pin), 0.008, 0.008, 0.008, PIN_RED if material != 'label_note' else PIN_GOLD, 8, 4)
        if dx > 0 and (material == 'label_note' or material == 'label_photo_b'):
            thread.append(pin + Vector((0, -0.004, 0)))
    thread.sort(key=lambda p: p.z)
    tube(part, thread, 0.0025, PAPER_PURPLE, 4)
    return part


def wall_clock(x, z, rim, r=0.19, w=0.38, h=0.48):
    """Schedule: a wall clock, the page drawing its face and turning its hands. Nothing is written on it: it
    tells the time, and the module opens in front of it."""
    part = Part('hs_schedule', origin='center')
    z_clock, k = z, r / 0.125
    lathe(part, T(x, 0, z, rx=90), [(r + 0.016, 0), (r + 0.016, 0.045), (r - 0.012, 0.052)], rim, 40, cap_top=None)
    ring = [(x + r * 0.93 * cos(2 * pi * i / 32), -0.034, z_clock + r * 0.93 * sin(2 * pi * i / 32)) for i in range(32)]
    face_uv = [(0.5 + 0.5 * cos(2 * pi * i / 32), 0.5 + 0.5 * sin(2 * pi * i / 32)) for i in range(32)]
    part.face(ring, 'label_clock', face_uv, part.chart(r * 2, r * 2, 1.6), [(u * r * 2, v * r * 2) for u, v in face_uv])
    for name, length, width in (('hour', 0.062 * k, 0.010 * k), ('minute', 0.096 * k, 0.007 * k), ('second', 0.104 * k, 0.003 * k)):
        hand = Part(f'dyn_clock_{name}', bake=False, origin=(x, -0.040 - 0.002 * ('hms'.index(name[0])), z_clock), shadow=False)
        box(hand, T(x, hand.origin[1], z_clock + length / 2 - 0.010 * k), width, 0.002, length + 0.010 * k, PIN_RED if name == 'second' else IRON, 'y')
    cyl(part, T(x, -0.040, z_clock, rx=90), 0.008 * k, 0.008, BRASS, 10)
    FX['clock'] = (x, -0.04, z_clock, r)
    FACES['schedule'] = {'panel': face_rect(T(x, -0.07, z), w, h)}
    return part


def wall_calendar(props, x, z, rail, w=0.40, h=0.56):
    """Calendar: a picture over the page the module writes on, hung from a nail."""
    part = Part('hs_calendar', origin='center')
    label(part, T(x, -0.006, z), w, h, 'label_calendar')
    band = 0.24  # the picture's share of the sheet (drawnTextures.ts draws it so)
    FACES['calendar'] = {'panel': face_rect(T(x, -0.006, z), w, h), 'card': face_rect(T(x, -0.006, z - h * band / 2), w, h * (1 - band))}
    box(part, T(x, -0.008, z + h / 2), w + 0.01, 0.014, 0.025, rail, 'xXyzZ')
    tube(props, [(x - 0.12, -0.012, z + h / 2 + 0.01), (x, -0.012, z + h / 2 + 0.08), (x + 0.12, -0.012, z + h / 2 + 0.01)], 0.002, WIRE, 4)
    ball(props, T(x, -0.012, z + h / 2 + 0.082), 0.007, 0.007, 0.007, IRON, 8, 4)
    return part


def clipboard(props, x, z, board, w=0.38, h=0.50):
    """Habits: a sheet on a clipboard."""
    part = Part('hs_habits', origin='center')
    box(part, T(x, -0.008, z), w + 0.04, 0.016, h + 0.06, board, 'xXyzZ')
    label(part, T(x, -0.018, z - 0.015), w, h, 'label_habits')
    FACES['habits'] = {'panel': face_rect(T(x, -0.018, z - 0.015), w, h)}
    box(part, T(x, -0.022, z + h / 2 + 0.008), 0.11, 0.02, 0.035, STEEL, 'xXyzZ')
    box(props, T(x, -0.004, z + h / 2 + 0.045), 0.008, 0.008, 0.03, IRON, 'xXy')
    return part


def monitor(x, y, desk_z, bezel, stand, w=0.70, h=0.42, chin=0.0):
    """The dashboard: a screen on its stand. `chin` is a band of bezel under the picture (an all-in-one)."""
    part = Part('hs_dashboard', origin='center')
    z = desk_z + 0.24 + h / 2
    box(part, T(x, y, z - chin / 2), w, 0.028, h + chin, bezel, 'xXyYzZ')
    pts = [(x - w / 2 + 0.014, y - 0.0145, z - h / 2 + 0.018), (x + w / 2 - 0.014, y - 0.0145, z - h / 2 + 0.018),
           (x + w / 2 - 0.014, y - 0.0145, z + h / 2 - 0.014), (x - w / 2 + 0.014, y - 0.0145, z + h / 2 - 0.014)]
    part.face(pts, SCREEN, [(0, 0), (1, 0), (1, 1), (0, 1)], part.chart(0.1, 0.06), [(0, 0), (0.1, 0), (0.1, 0.06), (0, 0.06)])
    FACES['dashboard'] = {'panel': [pts[3], pts[2], pts[1], pts[0]]}
    box(part, T(x, y + 0.03, z - h / 2 - chin - 0.06 + chin / 2), 0.07, 0.022, 0.26 - chin, stand, 'xXyY')
    cyl(part, T(x, y + 0.02, desk_z) @ Matrix.Diagonal((1, 0.72, 1, 1)), 0.15, 0.012, stand, 28)
    FX['screen'] = {'x0': pts[0][0], 'x1': pts[1][0], 'z0': pts[0][2], 'z1': pts[2][2], 'y': y - 0.0145}
    HOTSPOT_BOUNDS['dashboard'] = [(x + sx * w / 2, y - 0.014, z + sz * h / 2 - (chin if sz < 0 else 0)) for sx in (-1, 1) for sz in (-1, 1)]
    return part


def keyboard(props, x, desk_z, mat_under=MAT_DESK, body=BEZEL):
    if mat_under:
        box(props, T(x, -0.57, desk_z + 0.002), 0.80, 0.30, 0.004, mat_under, 'xXyZ')
    box(props, T(x - 0.06, -0.57, desk_z + 0.012), 0.44, 0.14, 0.018, body, 'xXyZ', mats={'Z': KEYS}, d=1.6)
    mouse = Part('do_mouse', origin=(x + 0.30, -0.57, desk_z))
    ball(mouse, T(x + 0.30, -0.57, desk_z + 0.016), 0.032, 0.052, 0.018, body, 12, 6)
    thing('mouse', 'slide', by=(-0.035, 0.03, 0))


def pad_on_stand(x, y, desk_z, back, stand, turn=-6, tilt=60, w=0.33, h=0.43):
    """Tasks: a to-do pad on its little stand, a pencil beside it."""
    part = Part('hs_tasks', origin='center')
    lean = T(x, y, desk_z + 0.004, rz=turn, rx=-(90 - tilt))
    box(part, lean @ T(0, 0.012, h / 2 + 0.012), w + 0.03, 0.012, h + 0.035, back, 'xXyYzZ')
    label(part, lean @ T(0, 0.004, h / 2 + 0.008), w, h, 'label_tasks', d=1.8)
    FACES['tasks'] = {'panel': face_rect(lean @ T(0, 0.004, h / 2 + 0.008), w, h)}
    for k in range(9):
        px = -0.14 + k * 0.035
        tube(part, [lean @ Vector((px, 0.0, h + 0.022)), lean @ Vector((px, 0.012, h + 0.035)), lean @ Vector((px, 0.024, h + 0.022))],
             0.0025, STEEL, 4, d=0.5)
    box(part, T(x + 0.02, y + 0.215, desk_z + 0.118, rz=turn, rx=20), 0.16, 0.012, 0.25, stand, 'xXyYzZ')
    box(part, T(x, y - 0.012, desk_z + 0.008, rz=turn), 0.40, 0.035, 0.016, stand, 'xXyYZ')
    cyl(part, T(x + 0.27, y - 0.14, desk_z + 0.006, rz=28, ry=90), 0.0045, 0.17, PENCIL, 6, bottom=True)
    return part


def crumple(part, m, r):
    """A sheet of paper screwed up into a ball: a ball's points pushed about, its faces flat."""
    base, first = len(part.verts), len(part.faces)
    ball(part, m, r, r * 0.9, r * 0.8, PAPER, 7, 5)
    centre, pushed = m @ Vector((0, 0, 0)), {}
    for i in range(base, len(part.verts)):
        key = tuple(round(c, 4) for c in part.verts[i])
        if key not in pushed:
            pushed[key] = tuple(centre + (Vector(part.verts[i]) - centre) * random.uniform(0.78, 1.16))
        part.verts[i] = pushed[key]
    for f in range(first, len(part.faces)):
        part.fsmooth[f] = False


def idea_box(x, y, desk_z, wood=WOOD_LIGHT, turn=4, w=0.40, d=0.23, h=0.165):
    """Ideas: a box with a pile of notes in it, heaped over its rim. How many is written on its front — the
    face's card; the module opens on the sheet that comes up out of it."""
    part = Part('hs_ideas', origin='center')
    at = T(x, y, desk_z, rz=turn)
    for dx, dy, sx, sy in ((0, -d / 2 + 0.006, w, 0.012), (0, d / 2 - 0.006, w, 0.012), (-w / 2 + 0.006, 0, 0.012, d - 0.024), (w / 2 - 0.006, 0, 0.012, d - 0.024)):
        box(part, at @ T(dx, dy, h / 2), sx, sy, h, wood, 'xXyYZ')
    # The notes: cards standing in it, sheets dropped on top every which way, a few screwed up and put back.
    for k in range(11):
        box(part, at @ T(random.uniform(-0.008, 0.008), -d / 2 + 0.030 + k * (d - 0.06) / 10, h - 0.02 + random.uniform(-0.006, 0.012), rx=random.uniform(-9, 4)),
            w - 0.05, 0.0016, 0.10, PAPER_YELLOW if k in (2, 7) else PAPER, 'yYZxX')
    part.heap_start = len(part.faces)
    for k in range(9):
        box(part, at @ T(random.uniform(-w / 2 + 0.07, w / 2 - 0.07), random.uniform(-d / 2 + 0.06, d / 2 - 0.05), h + 0.030 + k * 0.006,
                         rz=random.uniform(-70, 70), rx=random.uniform(-16, 16), ry=random.uniform(-14, 14)),
            0.12, 0.085, 0.0016, random.choice([PAPER, PAPER, PAPER_YELLOW, PAPER_PURPLE]), 'xXyYzZ', d=0.8)
    for dx, dy, dz, r in ((-0.10, -0.02, 0.085, 0.030), (0.09, 0.01, 0.095, 0.034), (0.0, 0.04, 0.11, 0.028), (0.035, -0.04, 0.09, 0.024)):
        crumple(part, at @ T(dx, dy, h + dz, rz=random.uniform(0, 90), rx=random.uniform(0, 60)), r)
    part.heap_end = len(part.faces)
    # Two that did not make it.
    box(part, at @ T(w / 2 + 0.07, -d / 2 + 0.02, 0.0012, rz=24), 0.12, 0.085, 0.0016, PAPER_YELLOW, 'xXyYZ')
    crumple(part, at @ T(w / 2 + 0.045, 0.055, 0.020, rz=40), 0.026)
    # The label on its front.
    plate = at @ T(0, -d / 2 - 0.003, h / 2 - 0.004)
    box(part, plate @ T(0, 0.0015, 0), 0.240, 0.003, 0.126, BRASS, 'xXyzZ')
    front = plate @ T(0, -0.0012, 0)
    pw, ph = 0.226, 0.112
    pts = face_rect(front, pw, ph)
    part.face([pts[3], pts[2], pts[1], pts[0]], PLATE, [(0, 0), (1, 0), (1, 1), (0, 1)], part.chart(pw, ph, 1.8), [(0, 0), (pw, 0), (pw, ph), (0, ph)])
    FACES['ideas'] = {'panel': face_rect(at @ T(0, -d / 2 - 0.03, 0.245, rx=-6), 0.34, 0.46), 'card': pts}
    HOTSPOT_BOUNDS['ideas'] = [at @ Vector((sx * w / 2, -d / 2, z)) for sx in (-1, 1) for z in (0, h + 0.11)]
    return part


# ---- what sits round them ---------------------------------------------------------------------------------
def mug(x, y, z, body=WHITE, band=TEAL):
    """A mug, steaming (the page's steam rises from FX['steam']). Nudged, it rocks and steams the more."""
    props = Part('do_mug', origin=(x, y, z))
    thing('mug', 'wobble', steam=True)
    lathe(props, T(x, y, z), [(0.036, 0), (0.042, 0.012), (0.042, 0.095)], body, 20, cap_top=None)
    lathe(props, T(x, y, z), [(0.038, 0.012), (0.038, 0.095)], body, 20, flip=True)
    ring = [(x + 0.038 * cos(2 * pi * i / 20), y + 0.038 * sin(2 * pi * i / 20), z + 0.082) for i in range(20)]
    props.face(ring, COFFEE, [(0, 0)] * 20, props.chart(0.08, 0.08), [(p[0] - x + 0.04, p[1] - y + 0.04) for p in ring])
    lathe(props, T(x, y, z + 0.030), [(0.0425, 0), (0.0425, 0.018)], band, 20)
    handle = [(x + 0.040 + 0.028 * sin(pi * k / 8), y - 0.004, z + 0.075 - 0.05 * k / 8) for k in range(9)]
    tube(props, handle, 0.006, body, 6)
    FX['steam'] = (x, y, z + 0.10)


def pen_cup(x, y, z, cup=TEAL):
    """A cup of pens, each leaning on the rim its own way: stirred, they go round (each turns on the cup's middle)."""
    part = Part('do_pens', origin=(x, y, z))
    lathe(part, T(x, y, z), [(0.040, 0), (0.044, 0.10)], cup, 18, cap_bottom=None)
    lathe(part, T(x, y, z), [(0.037, 0.004), (0.041, 0.10)], WOOD_DARK, 18, flip=True, cap_bottom=WOOD_DARK)
    for k, (material, length) in enumerate(((PENCIL, 0.185), (PIN_RED, 0.168), (BLUE, 0.196), (IRON, 0.176), (PIN_GOLD, 0.160), (WHITE, 0.190))):
        pen = Part(f'do_pens_{k}', origin=(x, y, z))
        a = k * pi / 3 + 0.3
        # Its foot on the floor across from where it leans.
        foot = Vector((x - 0.018 * cos(a), y - 0.018 * sin(a), z + 0.008))
        lean = Vector((0.052 * cos(a + 0.5), 0.052 * sin(a + 0.5), 0.10)).normalized()
        at = Matrix.Translation(foot) @ lean.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        cyl(pen, at, 0.0052, length, material, 7, cap=PAPER if k in (0, 4) else material)
    thing('pens', 'swirl')


def book_stack(props, x, y, z, books):
    """Books lying on each other: (material, turn, width) from the bottom up. Returns the top's height."""
    for k, (material, turn, w) in enumerate(books):
        box(props, T(x, y, z + 0.02 + k * 0.04, rz=turn), w, 0.19, 0.038, material, 'xXyYZ')
        box(props, T(x - 0.004, y, z + 0.02 + k * 0.04, rz=turn), w - 0.012, 0.185, 0.028, PAPER, 'y')
    return z + len(books) * 0.04


def potted(x, y, z, pot=TERRACOTTA, leaves=(LEAF_A, LEAF_B), count=16, reach=(0.09, 0.14), sway=0.35, name='plant'):
    """A pot of leaves, up and outward: brushed, they rustle."""
    props = plants = Part(f'do_{name}', origin=(x, y, z), density=0.9)
    thing(name, 'rustle')
    lathe(props, T(x, y, z), [(0.052, 0), (0.07, 0.10), (0.076, 0.10), (0.076, 0.125)], pot, 18, cap_top=SOIL, d=1.0)
    for k in range(count):
        a = 2 * pi * k / count + random.uniform(-0.3, 0.3)
        up = random.uniform(0.35, 1.1)
        leaf(plants, (x + 0.02 * cos(a), y + 0.02 * sin(a), z + 0.13), (cos(a), sin(a), up), (0, 0, 1),
             random.uniform(*reach), random.uniform(0.045, 0.06) * reach[1] / 0.14, random.choice(leaves), droop=0.35, sway=sway)


def string_lights(props, hooks, y=-0.035, sag=0.07):
    """A string of small bulbs sagging from hook to hook: (x, z) each. The page glows them at FX['bulbs']."""
    bulbs, wire = [], []
    for (x0, z0), (x1, z1) in zip(hooks, hooks[1:]):
        for k in range(13):
            t = k / 12
            point = (x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t - sag * sin(pi * t))
            if k < 12 or (x1, z1) == hooks[-1]:
                wire.append(point)
            if k in (2, 6, 10):
                bulbs.append((point[0], y, point[2] - 0.022))
    tube(props, wire, 0.003, WIRE, 4, d=0.6)
    lights = Part('bulbs', bake=False, shadow=False)
    for b in bulbs:
        ball(lights, T(*b), 0.012, 0.012, 0.016, BULB, 8, 5)
        box(props, T(b[0], b[1], b[2] + 0.017), 0.008, 0.008, 0.012, WIRE, 'xXy', d=0.5)
    FX['bulbs'] = bulbs
    string_switch(bulbs)
    return bulbs


def string_switch(bulbs):
    """The string of lights goes on and off at any of its bulbs."""
    lamp('string', lambda fx: bulb_lights(fx, 0.44), nodes=['bulbs'], day=0.3, dusk=0.25)
    thing('string', 'switch', lamp='string', near=[tuple(b) for b in bulbs], reach=0.05)


def cat(x, y, z):
    """The cat, asleep — its head and tail parts of their own, hinged where they join the body, so the
    page can have it look up and swish when it is petted. It lies along x, its head towards -x."""
    body = Part('cat', origin=(x, y, z))
    ball(body, T(x, y, z + 0.075), 0.19, 0.125, 0.082, CAT, 20, 10)
    head = Part('cat_head', origin=(x - 0.105, y - 0.02, z + 0.05))
    ball(head, T(x - 0.165, y - 0.035, z + 0.062, rz=14), 0.072, 0.066, 0.058, CAT, 14, 8)
    for s in (-1, 1):
        ear = T(x - 0.172 + s * 0.012, y - 0.035 + s * 0.042, z + 0.108, rx=-s * 22, ry=-14)
        lathe(head, ear, [(0.022, 0), (0.0, 0.042)], CAT_DARK, 6)
    ball(head, T(x - 0.215, y - 0.055, z + 0.045), 0.03, 0.028, 0.022, CAT_LIGHT, 10, 6)
    tail = [(x + 0.17, y + 0.01, z + 0.03), (x + 0.20, y - 0.07, z + 0.025), (x + 0.13, y - 0.135, z + 0.022),
            (x + 0.0, y - 0.15, z + 0.022), (x - 0.10, y - 0.135, z + 0.022)]
    tube(Part('cat_tail', origin=tail[0]), tail, 0.019, CAT_DARK, 8)
    for k in range(5):
        sx = x - 0.06 + k * 0.05
        r = 0.082 * sqrt(max(0.05, 1 - ((sx - x) / 0.19) ** 2))
        arc = [(sx, y + 0.127 * (r / 0.082) * cos(pi * t / 10 - 0.15) * 0.99, z + 0.075 + r * sin(pi * t / 10 - 0.15) * 1.02) for t in range(2, 9)]
        tube(body, arc, 0.006, CAT_DARK, 4, d=0.6)
    FX['cat'] = (x, y, z)
    return body


def glow(pos, size, strength, colour, flame=False, lamp=None):
    """A lamp or a fire the page should hang a glow on (FX['glows']): out when its `lamp` is off."""
    FX.setdefault('glows', []).append({'pos': tuple(pos), 'size': size, 'strength': strength, 'colour': colour,
                                       **({'flame': True} if flame else {}), **({'lamp': lamp} if lamp else {})})


# ---- light every room has ---------------------------------------------------------------------------------
def window_light(fx, wall_t, sky, sun):
    """Daylight (or the moon's): the sky's colour and strength, a sun (the way its light travels, strength,
    colour, the disc's angle), and a portal at the window so the bake finds its way out to them."""
    set_sky(*sky)
    direction, strength, colour, angle = sun
    add_light('sun', 'SUN', (0, 3, 4), strength, colour, aim=direction, angle=radians(angle))
    w = fx['window']
    portal = add_light('portal', 'AREA', ((w['x0'] + w['x1']) / 2, wall_t + 0.01, (w['y0'] + w['y1']) / 2), 1, (1, 1, 1),
                       aim=(0, -1, 0), shape='RECTANGLE', size=w['x1'] - w['x0'], size_y=w['y1'] - w['y0'])
    portal.data.cycles.is_portal = True


def room_fill(watts, colour):
    """The rest of the room behind the camera, as one soft light: what keeps the desk's wall from going black."""
    add_light('fill', 'AREA', (0.4, -6.2, 1.9), watts, colour, aim=(0, 1, -0.08), shape='RECTANGLE', size=5.5, size_y=2.2)


def screen_light(fx, watts):
    s = fx['screen']
    add_light('screen', 'AREA', ((s['x0'] + s['x1']) / 2, -s['z'] - 0.01, (s['y0'] + s['y1']) / 2), watts, (0.62, 0.74, 1.0),
              aim=(0, -1, 0), shape='RECTANGLE', size=s['x1'] - s['x0'], size_y=s['y1'] - s['y0'])


def bulb_lights(fx, watts):
    for i, b in enumerate(fx.get('bulbs', [])):
        p = blender(b)
        add_light(f'bulb{i}', 'POINT', (p[0], p[1] - 0.02, p[2]), watts, WARM, shadow_soft_size=0.02)
