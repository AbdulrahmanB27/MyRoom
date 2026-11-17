"""Study Loft 3D: a brick loft, its desk under a steel window on the city. The first of the baked rooms —
its lines are as they were written in the one script that built it, before there was a second room.

  blender -b -P scripts/room3d/build.py -- build --room loft
"""
import random
from math import sin, cos, pi, radians, sqrt
from mathutils import Vector, Matrix
from kit import *

FOLDER = 'study-loft-3d'

# ---- the camera at rest (the page reads these from room.json) ----------------
CAM_POS = (0.20, -4.3, 1.80)
CAM_TARGET = (0.20, 0.0, 1.30)
CAM_HFOV = 53.0

# The colours the bake bounces. Names the page knows get a drawn texture
# or a behaviour there (RULES in src/features/room/scene3d/bakedScene.ts);
# the rest are drawn in this flat colour.
BRICK = mat('brick', '#8a5440')
PLASTER = mat('plaster', '#b89a80')
FLOOR = mat('floor', '#5a3a2a')
RUG = mat('rug', '#93503f')
DESK = mat('desk_wood', '#9a6638')
WOOD_DARK = mat('wood_dark', '#4a3226')
WOOD_MID = mat('wood_mid', '#7a5234')
WOOD_LIGHT = mat('wood_light', '#c49a63')
IRON = mat('iron', '#2b2622')
STONE = mat('sill', '#a08a74')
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
POT_DARK = mat('pot_dark', '#3a3532')
SOIL = mat('soil', '#3a2a20')
LEAF_A = mat('leaf_a', '#2f6a48')
LEAF_B = mat('leaf_b', '#4a8a58')
LEAF_C = mat('leaf_c', '#3a7a66')
CACTUS = mat('cactus', '#3a7a66')   # leaf_c's green, but a cactus doesn't sway
STEM = mat('stem', '#4a5a34')
LAMP = mat('lamp_green', '#2f4a40')
SHADE_IN = mat('shade_inner', '#f4e2b8')
BULB = mat('bulb', '#fff0c8')
WIRE = mat('wire', '#2a2420')
WICKER = mat('wicker', '#a9824f')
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
BOOKS = [mat(f'book_{i}', h) for i, h in enumerate(
    ['#b5543f', '#3f6b6b', '#d9b25f', '#5a4a78', '#7d8f5a', '#c98a6a', '#2f4858', '#e8dcc0', '#8a3a44'])]
# Sheets the page draws a picture on (drawnTextures.ts), named `label_*`: here, the colour each bounces.
for name, hex_ in {
    'label_quote': '#efe4cc', 'label_calendar': '#f1e8d6', 'label_tasks': '#f4ecda', 'label_habits': '#f1e6cf',
    'label_clock': '#f2ecdf', 'label_photo_a': '#e6c9a8', 'label_photo_b': '#c7b6e0', 'label_idea': '#f6edd6',
    'label_note': '#f1e6cf', 'label_goal': '#f3e9d2', 'label_schedule': '#eef1ea',
}.items():
    mat(name, hex_)

# ---- the room ----------------------------------------------------------------
WX0, WX1, WZ0, WZ1 = -1.12, 0.18, 1.00, 2.30   # the window's opening
WALL_T = 0.34                                   # the wall's thickness: the window's reveal
DESK_Z = 0.75
# Wider and taller than the camera at rest ever shows: it turns and steps in towards whatever is open.
ROOM_W, ROOM_H = 10.6, 3.3


def build_shell():
    """What the camera never sees but the light bounces off."""
    shell = Part('shell', bake=False, export=False)
    box(shell, T(0, -5.15, -0.05), ROOM_W + 0.2, 3.3, 0.1, FLOOR, 'Z')  # beyond the floor the page draws
    box(shell, T(0, -3.4, ROOM_H + 0.05), ROOM_W + 0.2, 6.8, 0.1, PLASTER, 'z')
    box(shell, T(-ROOM_W / 2 - 0.05, -3.4, ROOM_H / 2), 0.1, 6.8, ROOM_H, PLASTER, 'X')
    box(shell, T(ROOM_W / 2 + 0.05, -3.4, ROOM_H / 2), 0.1, 6.8, ROOM_H, PLASTER, 'x')
    box(shell, T(0, -6.85, ROOM_H / 2), ROOM_W + 0.2, 0.1, ROOM_H, PLASTER, 'Y')
    # Outside: keeps the sky's light to the window.
    box(shell, T(0, WALL_T + 0.02, ROOM_H / 2), ROOM_W + 0.4, 0.04, ROOM_H + 0.3, BRICK, 'xXzZ')


def wall_piece(part, x0, x1, z0, z1, d=1.0):
    pts = [(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)]
    w, h = x1 - x0, z1 - z0
    part.face(pts, BRICK, [(p[0], p[2]) for p in pts], part.chart(w, h, d), [(0, 0), (w, 0), (w, h), (0, h)])


def build_room():
    room = Part('room', atlas='A')
    # The brick wall round the window, its texture in world metres so the pieces meet.
    wall_piece(room, -3.5, WX0, 0, ROOM_H)
    wall_piece(room, WX1, 3.5, 0, ROOM_H, d=1.15)
    wall_piece(room, WX0, WX1, 0, WZ0)
    wall_piece(room, WX0, WX1, WZ1, ROOM_H)
    wall_piece(room, -ROOM_W / 2, -3.5, 0, ROOM_H, d=0.45)
    wall_piece(room, 3.5, ROOM_W / 2, 0, ROOM_H, d=0.45)
    # The reveal: jambs, head and the stone sill.
    for x, key in ((WX0, 'X'), (WX1, 'x')):
        box(room, T(x + (-0.01 if key == 'X' else 0.01), WALL_T / 2, (WZ0 + WZ1) / 2), 0.02, WALL_T, WZ1 - WZ0, BRICK, key, d=1.3)
    box(room, T((WX0 + WX1) / 2, WALL_T / 2, WZ1 + 0.01), WX1 - WX0, WALL_T, 0.02, BRICK, 'z', d=1.3)
    box(room, T((WX0 + WX1) / 2, WALL_T / 2 - 0.05, WZ0 - 0.02), WX1 - WX0 + 0.12, WALL_T + 0.10, 0.04, STONE, 'xXyZz', d=1.5)
    # Floor, rug, skirting.
    half = ROOM_W / 2
    pts = [(-half, -3.4, 0), (half, -3.4, 0), (half, 0, 0), (-half, 0, 0)]
    room.face(pts, FLOOR, [(p[0], p[1]) for p in pts], room.chart(ROOM_W, 3.4, 0.6), [(0, 0), (ROOM_W, 0), (ROOM_W, 3.4), (0, 3.4)])
    pts = [(-1.75, -2.5, 0.012), (1.75, -2.5, 0.012), (1.75, -0.2, 0.012), (-1.75, -0.2, 0.012)]
    room.face(pts, RUG, [((p[0] + 1.75) / 3.5, (p[1] + 2.5) / 2.3) for p in pts], room.chart(3.5, 2.3, 0.9),
              [(0, 0), (3.5, 0), (3.5, 2.3), (0, 2.3)])
    box(room, T(0, -0.012, 0.055), ROOM_W, 0.024, 0.11, WOOD_DARK, 'yZ', d=0.5)

    # The steel window: a frame set back in the reveal, four panes by five.
    fy = 0.22
    w, h = WX1 - WX0, WZ1 - WZ0
    cx, cz = (WX0 + WX1) / 2, (WZ0 + WZ1) / 2
    for x in (WX0 + 0.025, WX1 - 0.025):
        box(room, T(x, fy, cz), 0.05, 0.05, h, IRON, 'xXy', d=0.8)
    for z in (WZ0 + 0.025, WZ1 - 0.025):
        box(room, T(cx, fy, z), w - 0.1, 0.05, 0.05, IRON, 'yzZ', d=0.8)
    for i in range(1, 4):
        box(room, T(WX0 + w * i / 4, fy, cz), 0.028, 0.04, h - 0.1, IRON, 'xXy', d=0.8)
    for j in range(1, 5):
        box(room, T(cx, fy, WZ0 + h * j / 5), w - 0.1, 0.04, 0.028, IRON, 'yzZ', d=0.8)
    box(room, T(cx + 0.02, fy - 0.03, WZ0 + h * 2 / 5 + 0.05), 0.05, 0.03, 0.02, BRASS)  # the latch

    glass = Part('glass', bake=False, shadow=False)
    pts = [(WX0, fy + 0.012, WZ0), (WX1, fy + 0.012, WZ0), (WX1, fy + 0.012, WZ1), (WX0, fy + 0.012, WZ1)]
    glass.face(pts, GLASS, [(0, 0), (1, 0), (1, 1), (0, 1)], glass.chart(w, h), [(0, 0), (w, 0), (w, h), (0, h)])
    FX['window'] = {'x0': WX0, 'x1': WX1, 'z0': WZ0, 'z1': WZ1, 'y': fy}

    # The desk: one long top, slim legs on the left, drawers on the right.
    box(room, T(0, -0.42, DESK_Z - 0.022), 6.4, 0.80, 0.044, DESK, 'yZz', d=1.5)
    box(room, T(0, -0.78, DESK_Z - 0.09), 6.3, 0.03, 0.09, WOOD_MID, 'yz', d=0.8)
    for x in (-2.05, -0.55, 2.75):
        for y in (-0.76, -0.08):
            box(room, T(x, y, (DESK_Z - 0.044) / 2), 0.05, 0.05, DESK_Z - 0.044, WOOD_DARK, 'xXy', d=0.6)
    box(room, T(-1.3, -0.08, 0.16), 1.5, 0.035, 0.035, WOOD_DARK, 'yZ', d=0.5)
    # Drawer unit.
    ux, uw, uh = 1.48, 0.62, DESK_Z - 0.044
    box(room, T(ux, -0.42, uh / 2), uw, 0.74, uh, WOOD_MID, 'xXy', d=0.8)
    for k in range(3):
        z = 0.06 + (uh - 0.08) * (k + 0.5) / 3
        box(room, T(ux, -0.795, z), uw - 0.05, 0.012, (uh - 0.08) / 3 - 0.025, DESK, 'xXyzZ', d=0.8)
        box(room, T(ux, -0.812, z + 0.02), 0.16, 0.014, 0.014, BRASS, 'xXyzZ', d=0.6)

    # The bookcase at the left edge.
    bx, bw, bd, bh = -2.26, 0.86, 0.30, 2.62
    box(room, T(bx - bw / 2, -bd / 2, bh / 2), 0.03, bd, bh, WOOD_DARK, 'xXy', d=0.7)
    box(room, T(bx + bw / 2, -bd / 2, bh / 2), 0.03, bd, bh, WOOD_DARK, 'xXy', d=0.7)
    box(room, T(bx, -0.006, bh / 2), bw, 0.012, bh, WOOD_DARK, 'y', d=0.6)
    shelves = [0.10, 0.50, 0.90, 1.30, 1.68, 2.04, 2.40]
    for z in shelves + [bh]:
        box(room, T(bx, -bd / 2, z), bw, bd, 0.028, WOOD_DARK, 'yzZ', d=0.7)
    books = Part('books', atlas='B', density=0.8)
    for z in shelves[:-1] + [shelves[-1]]:
        x = bx - bw / 2 + 0.03
        top = z + 0.014
        while x < bx + bw / 2 - 0.06:
            t = random.uniform(0.022, 0.05)
            hgt = random.uniform(0.2, 0.31) if z < 2.3 else random.uniform(0.14, 0.2)
            dep = random.uniform(0.17, 0.23)
            if random.random() < 0.12:
                x += random.uniform(0.03, 0.09)
                continue
            lean = random.choice([0, 0, 0, 0, 5, -4])
            box(books, T(x + t / 2, -bd + dep / 2 + 0.035, top + hgt / 2, ry=lean), t, dep, hgt, random.choice(BOOKS), 'xXyZ')
            x += t + 0.002 + (0.012 if lean else 0)
    return room


def build_wall(props):
    # The framed quote and its picture light.
    quote = Part('hs_quotes', origin='center')
    qx, qz, qw, qh = -1.50, 1.86, 0.40, 0.54
    for dx, dz, sx, sz in ((0, qh / 2, qw + 0.05, 0.028), (0, -qh / 2, qw + 0.05, 0.028),
                           (-qw / 2, 0, 0.028, qh), (qw / 2, 0, 0.028, qh)):
        box(quote, T(qx + dx, -0.016, qz + dz), sx, 0.032, sz, WOOD_DARK, 'xXyzZ')
    label(quote, T(qx, -0.008, qz), qw, qh, 'label_quote')
    FACES['quotes'] = {'panel': face_rect(T(qx, -0.008, qz), qw - 0.03, qh - 0.03)}
    box(props, T(qx, -0.05, qz + qh / 2 + 0.13), 0.02, 0.10, 0.02, BRASS, 'xXyzZ')
    cyl(props, T(qx - 0.12, -0.105, qz + qh / 2 + 0.13, ry=90), 0.017, 0.24, BRASS, 10, bottom=True)
    FX['picture_light'] = (qx, -0.10, qz + qh / 2 + 0.105)

    # The cork board: the goals on a card in its middle, photos and notes round it, a thread climbing between pins.
    goals = Part('hs_goals', origin='center')
    gx, gz, gw, gh = 0.80, 1.94, 0.84, 0.60
    for dx, dz, sx, sz in ((0, gh / 2, gw + 0.06, 0.035), (0, -gh / 2, gw + 0.06, 0.035),
                           (-gw / 2, 0, 0.035, gh), (gw / 2, 0, 0.035, gh)):
        box(goals, T(gx + dx, -0.015, gz + dz), sx, 0.03, sz, WOOD_MID, 'xXyzZ')
    pts = [(gx - gw / 2, -0.008, gz - gh / 2), (gx + gw / 2, -0.008, gz - gh / 2),
           (gx + gw / 2, -0.008, gz + gh / 2), (gx - gw / 2, -0.008, gz + gh / 2)]
    goals.face(pts, CORK, [(p[0] * 4, p[2] * 4) for p in pts], goals.chart(gw, gh, 1.4), [(0, 0), (gw, 0), (gw, gh), (0, gh)])
    card = T(gx - 0.14, -0.011, gz - 0.005)
    label(goals, card, 0.38, 0.47, 'label_goal')
    FACES['goals'] = {'panel': face_rect(T(gx, -0.008, gz), gw - 0.035, gh - 0.035), 'card': face_rect(card, 0.38, 0.47)}
    for sx in (-1, 1):
        ball(goals, T(gx - 0.14 + sx * 0.15, -0.016, gz + 0.21), 0.008, 0.008, 0.008, PIN_RED, 8, 4)
    pinned = [  # dx, dz, w, h, material, tilt
        (0.17, 0.17, 0.15, 0.16, 'label_photo_a', 6), (0.33, 0.14, 0.13, 0.13, 'label_photo_b', -5),
        (0.16, -0.03, 0.13, 0.085, 'label_note', -4), (0.32, -0.05, 0.12, 0.085, 'label_note', 5),
        (0.15, -0.19, 0.12, 0.08, 'label_note', 3), (0.33, -0.20, 0.10, 0.10, PAPER_PURPLE, -6),
        (-0.355, 0.20, 0.06, 0.06, PAPER_YELLOW, 5), (-0.355, -0.19, 0.06, 0.07, PAPER_PURPLE, -7),
    ]
    thread = []
    for dx, dz, w, h, material, tilt in pinned:
        m = T(gx + dx, -0.012, gz + dz, ry=tilt)
        if material.startswith('label_'):
            label(goals, m, w, h, material)
        else:
            box(goals, m, w, 0.002, h, material, 'y')
        pin = Vector((gx + dx, -0.016, gz + dz + h / 2 - 0.012))
        ball(goals, T(*pin), 0.008, 0.008, 0.008, PIN_RED if material != 'label_note' else PIN_GOLD, 8, 4)
        if dx > 0 and (material == 'label_note' or material == 'label_photo_b'):
            thread.append(pin + Vector((0, -0.004, 0)))
    thread.sort(key=lambda p: p.z)
    tube(goals, thread, 0.0025, PAPER_PURPLE, 4)

    # The schedule: the wall clock (the page draws its face and turns its hands) and the day's planner under it.
    clock = Part('hs_schedule', origin='center')
    cx, cz, cr = 1.50, 2.13, 0.125
    lathe(clock, T(cx, 0, cz, rx=90), [(cr + 0.012, 0), (cr + 0.012, 0.045), (cr - 0.012, 0.05)], TEAL, 32, cap_top=None)
    ring = [(cx + cr * 0.93 * cos(2 * pi * i / 32), -0.034, cz + cr * 0.93 * sin(2 * pi * i / 32)) for i in range(32)]
    face_uv = [(0.5 + 0.5 * cos(2 * pi * i / 32), 0.5 + 0.5 * sin(2 * pi * i / 32)) for i in range(32)]
    clock.face(ring, 'label_clock', face_uv, clock.chart(cr * 2, cr * 2, 1.6), [(u * cr * 2, v * cr * 2) for u, v in face_uv])
    for name, length, width in (('hour', 0.062, 0.010), ('minute', 0.096, 0.007), ('second', 0.104, 0.003)):
        hand = Part(f'dyn_clock_{name}', bake=False, origin=(cx, -0.040 - 0.002 * ('hms'.index(name[0])), cz), shadow=False)
        box(hand, T(cx, hand.origin[1], cz + length / 2 - 0.010), width, 0.002, length + 0.010, PIN_RED if name == 'second' else IRON, 'y')
    cyl(clock, T(cx, -0.040, cz, rx=90), 0.008, 0.008, BRASS, 10)
    FX['clock'] = (cx, -0.04, cz, cr)
    pz, pw, ph = 1.63, 0.38, 0.50
    box(clock, T(cx, -0.008, pz), pw + 0.04, 0.016, ph + 0.05, TEAL, 'xXyzZ')
    label(clock, T(cx, -0.018, pz - 0.012), pw, ph - 0.02, 'label_schedule')
    FACES['schedule'] = {'panel': face_rect(T(cx, -0.018, pz - 0.012), pw, ph - 0.02)}
    box(clock, T(cx, -0.022, pz + ph / 2 + 0.008), 0.11, 0.02, 0.035, STEEL, 'xXyzZ')

    # The wall calendar: a picture over the page the module writes on.
    calendar = Part('hs_calendar', origin='center')
    kx, kz, kw, kh = 1.95, 1.92, 0.40, 0.56
    label(calendar, T(kx, -0.006, kz), kw, kh, 'label_calendar')
    band = 0.24  # the picture's share of the sheet (drawnTextures.ts draws it so)
    FACES['calendar'] = {'panel': face_rect(T(kx, -0.006, kz), kw, kh),
                         'card': face_rect(T(kx, -0.006, kz - kh * band / 2), kw, kh * (1 - band))}
    box(calendar, T(kx, -0.008, kz + kh / 2), kw + 0.01, 0.014, 0.025, WOOD_DARK, 'xXyzZ')
    tube(props, [(kx - 0.12, -0.012, kz + kh / 2 + 0.01), (kx, -0.012, kz + kh / 2 + 0.08), (kx + 0.12, -0.012, kz + kh / 2 + 0.01)], 0.002, WIRE, 4)
    ball(props, T(kx, -0.012, kz + kh / 2 + 0.082), 0.007, 0.007, 0.007, IRON, 8, 4)

    # The habit clipboard, under it.
    habits = Part('hs_habits', origin='center')
    hx, hz, hw, hh = 1.95, 1.19, 0.38, 0.50
    box(habits, T(hx, -0.008, hz), hw + 0.04, 0.016, hh + 0.06, WOOD_LIGHT, 'xXyzZ')
    label(habits, T(hx, -0.018, hz - 0.015), hw, hh, 'label_habits')
    FACES['habits'] = {'panel': face_rect(T(hx, -0.018, hz - 0.015), hw, hh)}
    box(habits, T(hx, -0.022, hz + hh / 2 + 0.008), 0.11, 0.02, 0.035, STEEL, 'xXyzZ')
    box(props, T(hx, -0.004, hz + hh / 2 + 0.045), 0.008, 0.008, 0.03, IRON, 'xXy')

    # The string of lights, sagging from hook to hook.
    bulbs = []
    hooks = [(0.26, 2.44), (0.92, 2.41), (1.58, 2.43), (2.24, 2.40), (2.92, 2.44)]
    wire = []
    for (x0, z0), (x1, z1) in zip(hooks, hooks[1:]):
        for k in range(13):
            t = k / 12
            point = (x0 + (x1 - x0) * t, -0.035, z0 + (z1 - z0) * t - 0.07 * sin(pi * t))
            if k < 12 or (x1, z1) == hooks[-1]:
                wire.append(point)
            if k in (2, 6, 10):
                bulbs.append((point[0], -0.035, point[2] - 0.022))
    tube(props, wire, 0.003, WIRE, 4, d=0.6)
    lights = Part('bulbs', bake=False, shadow=False)
    for b in bulbs:
        ball(lights, T(*b), 0.012, 0.012, 0.016, BULB, 8, 5)
        box(props, T(b[0], b[1], b[2] + 0.017), 0.008, 0.008, 0.012, WIRE, 'xXy', d=0.5)
    FX['bulbs'] = bulbs
    return quote


def build_desk_things(props):
    Z = DESK_Z
    # The monitor: the dashboard.
    monitor = Part('hs_dashboard', origin='center')
    mx, my, mz, mw, mh = 0.80, -0.26, 1.20, 0.70, 0.42
    box(monitor, T(mx, my, mz), mw, 0.028, mh, BEZEL, 'xXyYzZ')
    pts = [(mx - mw / 2 + 0.014, my - 0.0145, mz - mh / 2 + 0.018), (mx + mw / 2 - 0.014, my - 0.0145, mz - mh / 2 + 0.018),
           (mx + mw / 2 - 0.014, my - 0.0145, mz + mh / 2 - 0.014), (mx - mw / 2 + 0.014, my - 0.0145, mz + mh / 2 - 0.014)]
    monitor.face(pts, SCREEN, [(0, 0), (1, 0), (1, 1), (0, 1)], monitor.chart(0.1, 0.06), [(0, 0), (0.1, 0), (0.1, 0.06), (0, 0.06)])
    FACES['dashboard'] = {'panel': [pts[3], pts[2], pts[1], pts[0]]}
    box(monitor, T(mx, my + 0.03, mz - mh / 2 - 0.06), 0.07, 0.022, 0.26, STEEL, 'xXyY')
    cyl(monitor, T(mx, my + 0.02, Z) @ Matrix.Diagonal((1, 0.72, 1, 1)), 0.15, 0.012, STEEL, 28)
    FX['screen'] = {'x0': pts[0][0], 'x1': pts[1][0], 'z0': pts[0][2], 'z1': pts[2][2], 'y': my - 0.0145}
    HOTSPOT_BOUNDS['dashboard'] = [(mx + sx * mw / 2, my - 0.014, mz + sz * mh / 2) for sx in (-1, 1) for sz in (-1, 1)]

    # Keyboard, mouse and the mat under them.
    box(props, T(mx, -0.57, Z + 0.002), 0.80, 0.30, 0.004, MAT_DESK, 'xXyZ')
    box(props, T(mx - 0.06, -0.57, Z + 0.012), 0.44, 0.14, 0.018, BEZEL, 'xXyZ', mats={'Z': KEYS}, d=1.6)
    ball(props, T(mx + 0.30, -0.57, Z + 0.016), 0.032, 0.052, 0.018, BEZEL, 12, 6)

    # The to-do pad on its little stand: the tasks.
    tasks = Part('hs_tasks', origin='center')
    tx, ty, tilt = -0.36, -0.36, 60
    tw, th = 0.33, 0.43
    lean = T(tx, ty, Z + 0.004, rz=-6, rx=-(90 - tilt))
    box(tasks, lean @ T(0, 0.012, th / 2 + 0.012), tw + 0.03, 0.012, th + 0.035, BLUE, 'xXyYzZ')
    label(tasks, lean @ T(0, 0.004, th / 2 + 0.008), tw, th, 'label_tasks', d=1.8)
    FACES['tasks'] = {'panel': face_rect(lean @ T(0, 0.004, th / 2 + 0.008), tw, th)}
    for k in range(9):
        x = -0.14 + k * 0.035
        tube(tasks, [lean @ Vector((x, 0.0, th + 0.022)), lean @ Vector((x, 0.012, th + 0.035)),
                     lean @ Vector((x, 0.024, th + 0.022))], 0.0025, STEEL, 4, d=0.5)
    box(tasks, T(tx + 0.02, ty + 0.215, Z + 0.118, rz=-6, rx=20), 0.16, 0.012, 0.25, WOOD_MID, 'xXyYzZ')
    box(tasks, T(tx, ty - 0.012, Z + 0.008, rz=-6), 0.40, 0.035, 0.016, WOOD_MID, 'xXyYZ')
    cyl(tasks, T(tx + 0.27, ty - 0.14, Z + 0.006, rz=28, ry=90), 0.0045, 0.17, PENCIL, 6, bottom=True)

    # The ideas: a sketchbook leant on the wall, the card box and the jar of notes beside it.
    ideas = Part('hs_ideas', origin='center')
    kx_, kw_, kh_, ktilt = -1.44, 0.30, 0.40, 76
    prop = T(kx_, -0.115, Z + 0.003, rz=5, rx=-(90 - ktilt))
    box(ideas, prop @ T(0, 0.010, kh_ / 2 + 0.006), kw_ + 0.02, 0.014, kh_ + 0.02, KRAFT, 'xXyYzZ')
    label(ideas, prop @ T(0, 0.002, kh_ / 2 + 0.006), kw_, kh_, 'label_idea', d=1.8)
    FACES['ideas'] = {'panel': face_rect(prop @ T(0, 0.002, kh_ / 2 + 0.006), kw_, kh_)}
    for k in range(11):  # the rings down its left side
        z = 0.03 + k * 0.035
        tube(ideas, [prop @ Vector((-kw_ / 2 - 0.004, -0.002, z)), prop @ Vector((-kw_ / 2 - 0.016, 0.010, z)),
                     prop @ Vector((-kw_ / 2 - 0.004, 0.022, z))], 0.002, STEEL, 4, d=0.5)
    ix, iy = -0.97, -0.42
    for dx, dy, sx, sy in ((0, -0.085, 0.28, 0.012), (0, 0.085, 0.28, 0.012), (-0.134, 0, 0.012, 0.16), (0.134, 0, 0.012, 0.16)):
        box(ideas, T(ix + dx, iy + dy, Z + 0.065), sx, sy, 0.13, WOOD_LIGHT, 'xXyYZ')
    box(ideas, T(ix, iy, Z + 0.006), 0.26, 0.16, 0.012, WOOD_LIGHT, 'Z')
    box(ideas, T(ix, iy - 0.093, Z + 0.062), 0.085, 0.006, 0.04, BRASS, 'xXyzZ')
    for k in range(9):
        material = PAPER_YELLOW if k in (2, 6) else PAPER
        box(ideas, T(ix - 0.005 + random.uniform(-0.006, 0.006), iy - 0.062 + k * 0.016, Z + 0.085 + random.uniform(0, 0.012),
                     rx=random.uniform(-9, -2)), 0.235, 0.0016, 0.13, material, 'yYZxX')
    jx, jy = -0.74, -0.32
    cyl(ideas, T(jx, jy, Z + 0.168), 0.045, 0.022, WOOD_LIGHT, 16)
    for k in range(11):
        box(ideas, T(jx + random.uniform(-0.028, 0.028), jy + random.uniform(-0.028, 0.028), Z + 0.02 + k * 0.011,
                     rz=random.uniform(0, 180), rx=random.uniform(-25, 25)), 0.036, 0.028, 0.012,
            random.choice([PAPER, PAPER, PAPER_YELLOW]), 'xXyYzZ', d=0.6)
    jar = Part('jar', bake=False, shadow=False)
    lathe(jar, T(jx, jy, Z), [(0.052, 0.0), (0.055, 0.01), (0.055, 0.14), (0.045, 0.165)], GLASS, 20)
    FX['jar'] = (jx, jy, Z + 0.08)

    # A plant in a terracotta pot, its vines over the desk's edge.
    plants = Part('plants', density=0.8)
    px, py = -1.76, -0.56
    lathe(props, T(px, py, Z), [(0.052, 0), (0.07, 0.10), (0.076, 0.10), (0.076, 0.125)], TERRACOTTA, 18, cap_top=SOIL, d=1.0)
    for k in range(16):
        a = 2 * pi * k / 16 + random.uniform(-0.3, 0.3)
        up = random.uniform(0.35, 1.1)
        direction = (cos(a), sin(a), up)
        leaf(plants, (px + 0.02 * cos(a), py + 0.02 * sin(a), Z + 0.13), direction, (0, 0, 1),
             random.uniform(0.09, 0.14), random.uniform(0.045, 0.06), random.choice([LEAF_A, LEAF_B]), droop=0.35, sway=0.35)
    for vx, vlen, side in ((px + 0.04, 0.62, -1), (px - 0.03, 0.40, -1), (px + 0.11, 0.30, -1)):
        path = [(vx, py - 0.05, Z + 0.13), (vx + 0.01, py - 0.20, Z + 0.10), (vx + 0.015, py - 0.40, Z + 0.02),
                (vx + 0.02, -0.845, Z - 0.03)]
        steps = int(vlen / 0.06)
        for k in range(1, steps + 1):
            path.append((vx + 0.02 + 0.015 * sin(k * 1.3), -0.85 - 0.004 * k, Z - 0.03 - k * 0.06))
        tube(plants, path, 0.003, STEM, 4, d=0.5)
        for k, p in enumerate(path[2:]):
            s = 1 if k % 2 else -1
            leaf(plants, p, (s * 0.8, -0.5, -0.35), (0, -1, 0.3), 0.07, 0.045, random.choice([LEAF_A, LEAF_B]), droop=0.15,
                 sway=0.4)

    # The mug, steaming.
    cx_, cy_ = 0.33, -0.48
    lathe(props, T(cx_, cy_, Z), [(0.036, 0), (0.042, 0.012), (0.042, 0.095)], WHITE, 20, cap_top=None)
    lathe(props, T(cx_, cy_, Z), [(0.038, 0.012), (0.038, 0.095)], WHITE, 20, flip=True)
    ring = [(cx_ + 0.038 * cos(2 * pi * i / 20), cy_ + 0.038 * sin(2 * pi * i / 20), Z + 0.082) for i in range(20)]
    props.face(ring, COFFEE, [(0, 0)] * 20, props.chart(0.08, 0.08), [(p[0] - cx_ + 0.04, p[1] - cy_ + 0.04) for p in ring])
    lathe(props, T(cx_, cy_, Z + 0.030), [(0.0425, 0), (0.0425, 0.018)], TEAL, 20)
    handle = [(cx_ + 0.040 + 0.028 * sin(pi * k / 8), cy_ - 0.004, Z + 0.075 - 0.05 * k / 8) for k in range(9)]
    tube(props, handle, 0.006, WHITE, 6)
    FX['steam'] = (cx_, cy_, Z + 0.10)

    # A cup of pens.
    ux_, uy_ = -0.63, -0.56
    lathe(props, T(ux_, uy_, Z), [(0.036, 0), (0.038, 0.10)], TEAL, 16, cap_bottom=None)
    lathe(props, T(ux_, uy_, Z), [(0.033, 0.004), (0.035, 0.10)], WOOD_DARK, 16, flip=True)
    for k, (material, lean_x, lean_y) in enumerate(((PENCIL, 9, 5), (PIN_RED, -7, 8), (BLUE, 4, -9), (IRON, -10, -4))):
        cyl(props, T(ux_ + 0.012 * cos(k * 1.7), uy_ + 0.012 * sin(k * 1.7), Z + 0.012, rx=lean_x, ry=lean_y), 0.0042,
            0.155 + 0.012 * k, material, 6)

    # Books, and a succulent on top of them.
    sx_, sy_ = 0.07, -0.30
    for k, (material, rot, w) in enumerate(((BOOKS[1], 4, 0.27), (BOOKS[0], -5, 0.25), (BOOKS[7], 2, 0.22))):
        box(props, T(sx_, sy_, Z + 0.02 + k * 0.04, rz=rot), w, 0.19, 0.038, material, 'xXyYZ')
        box(props, T(sx_ - 0.004, sy_, Z + 0.02 + k * 0.04, rz=rot), w - 0.012, 0.185, 0.028, PAPER, 'y')
    lathe(props, T(sx_ + 0.02, sy_, Z + 0.12), [(0.03, 0), (0.042, 0.055)], WHITE, 14, cap_top=SOIL)
    for k in range(14):
        a = 2 * pi * k / 14 * 2.4
        tilt_up = 0.35 + 0.9 * (k / 14)
        leaf(plants, (sx_ + 0.02, sy_, Z + 0.175), (cos(a), sin(a), tilt_up), (0, 0, 1), 0.05 - 0.015 * k / 14, 0.03, LEAF_C,
             droop=0.1, fold=0.25, sway=0.1)

    # The desk lamp, bent over the right of the desk.
    lx, ly = 1.52, -0.28
    cyl(props, T(lx, ly, Z), 0.085, 0.018, LAMP, 20)
    elbow = (lx + 0.07, ly, Z + 0.34)
    head = (lx - 0.24, ly - 0.05, Z + 0.47)
    tube(props, [(lx, ly, Z + 0.018), elbow], 0.008, LAMP, 6)
    tube(props, [elbow, head], 0.008, LAMP, 6)
    ball(props, T(*elbow), 0.016, 0.016, 0.016, BRASS, 8, 5)
    aim = Vector((-0.42, -0.10, -0.90)).normalized()
    shade = Matrix.Translation(head) @ aim.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    lathe(props, shade, [(0.028, -0.03), (0.035, 0.02), (0.085, 0.13)], LAMP, 20, cap_bottom=LAMP)
    lathe(props, shade, [(0.033, 0.022), (0.083, 0.13)], SHADE_IN, 20, flip=True)
    bulb = Part('lamp_bulb', bake=False, shadow=False)
    ball(bulb, shade @ T(0, 0, 0.075), 0.026, 0.026, 0.034, BULB, 10, 6)
    FX['lamp'] = {'pos': tuple(Vector(head) + aim * 0.10), 'dir': tuple(aim)}

    # The cat, asleep at the end of the desk — its head and tail parts of their own, hinged where they
    # join the body, so the page can have it look up and swish when it is petted.
    kx_, ky_ = 1.90, -0.52
    cat = Part('cat', origin=(kx_, ky_, Z))
    ball(cat, T(kx_, ky_, Z + 0.075), 0.19, 0.125, 0.082, CAT, 20, 10)
    head = Part('cat_head', origin=(kx_ - 0.105, ky_ - 0.02, Z + 0.05))
    ball(head, T(kx_ - 0.165, ky_ - 0.035, Z + 0.062, rz=14), 0.072, 0.066, 0.058, CAT, 14, 8)
    for s in (-1, 1):
        ear = T(kx_ - 0.172 + s * 0.012, ky_ - 0.035 + s * 0.042, Z + 0.108, rx=-s * 22, ry=-14)
        lathe(head, ear, [(0.022, 0), (0.0, 0.042)], CAT_DARK, 6)
    ball(head, T(kx_ - 0.215, ky_ - 0.055, Z + 0.045), 0.03, 0.028, 0.022, CAT_LIGHT, 10, 6)
    tail = [(kx_ + 0.17, ky_ + 0.01, Z + 0.03), (kx_ + 0.20, ky_ - 0.07, Z + 0.025), (kx_ + 0.13, ky_ - 0.135, Z + 0.022),
            (kx_ + 0.0, ky_ - 0.15, Z + 0.022), (kx_ - 0.10, ky_ - 0.135, Z + 0.022)]
    tube(Part('cat_tail', origin=tail[0]), tail, 0.019, CAT_DARK, 8)
    for k in range(5):
        x = kx_ - 0.06 + k * 0.05
        r = 0.082 * sqrt(max(0.05, 1 - ((x - kx_) / 0.19) ** 2))
        arc = [(x, ky_ + 0.127 * (r / 0.082) * cos(pi * t / 10 - 0.15) * 0.99, Z + 0.075 + r * sin(pi * t / 10 - 0.15) * 1.02)
               for t in range(2, 9)]
        tube(cat, arc, 0.006, CAT_DARK, 4, d=0.6)
    FX['cat'] = (kx_, ky_, Z)

    # On the sill: a candle in a glass.
    sx0 = WX0 + 0.17
    cyl(props, T(sx0, 0.02, WZ0), 0.026, 0.05, WAX, 12)
    lathe(Part('candle_glass', bake=False, shadow=False), T(sx0, 0.02, WZ0), [(0.034, 0), (0.036, 0.075)], GLASS, 14)
    FX['candle'] = (sx0, 0.02, WZ0 + 0.068)
    # And a small cactus further along.
    lathe(props, T(WX1 - 0.2, 0.06, WZ0), [(0.035, 0), (0.045, 0.06)], TERRACOTTA, 14, cap_top=SOIL)
    ball(props, T(WX1 - 0.2, 0.06, WZ0 + 0.105), 0.028, 0.028, 0.055, CACTUS, 10, 6)
    ball(props, T(WX1 - 0.165, 0.06, WZ0 + 0.10), 0.014, 0.014, 0.028, CACTUS, 8, 5)
    return plants


def build_floor_things(props, plants):
    # The basket of rolled plans.
    bx_, by_ = 0.10, -0.46
    lathe(props, T(bx_, by_, 0.012), [(0.14, 0), (0.175, 0.30), (0.18, 0.31)], WICKER, 20)
    lathe(props, T(bx_, by_, 0.012), [(0.135, 0.02), (0.168, 0.30)], WICKER, 20, flip=True, cap_bottom=WICKER)
    for dx, dy, lean_x, lean_y, material in ((-0.04, 0.02, -9, 6, PAPER), (0.05, -0.02, 8, 10, WOOD_LIGHT), (0.0, 0.06, 3, -8, PAPER)):
        cyl(props, T(bx_ + dx, by_ + dy, 0.05, rx=lean_x, ry=lean_y), 0.026, 0.46, material, 10)

    # The rubber plant, close to the camera on the left.
    fx_, fy_ = -2.28, -0.95
    lathe(props, T(fx_, fy_, 0.0), [(0.15, 0), (0.20, 0.34), (0.21, 0.36)], POT_DARK, 22, cap_top=SOIL)
    stems = [((0.0, 0.0), (-0.04, 0.03), 1.22), ((0.03, -0.02), (-0.22, -0.05), 1.00), ((-0.02, 0.02), (0.16, 0.10), 0.86)]
    for (ox, oy), (tx_, ty_), height in stems:
        path = [(fx_ + ox + tx_ * (k / 6) ** 1.4, fy_ + oy + ty_ * (k / 6) ** 1.4, 0.34 + height * k / 6) for k in range(7)]
        tube(plants, path, 0.011, STEM, 6, d=0.6)
        count = int(height / 0.17)
        for k in range(count):
            t = 0.3 + 0.7 * (k + 1) / count
            idx = min(5, int(t * 6))
            base = Vector(path[idx]) + (Vector(path[idx + 1]) - Vector(path[idx])) * (t * 6 - idx)
            a = k * 2.4 + ox * 40
            direction = (cos(a), sin(a) * 0.8 - 0.15, random.uniform(0.25, 0.6))
            leaf(plants, base, direction, (0, 0, 1), random.uniform(0.24, 0.32), random.uniform(0.12, 0.15),
                 LEAF_A if k % 3 else LEAF_C, droop=0.30, fold=0.10, sway=0.7, d=0.9)

    # The hanging plant in the right corner.
    hx_, hy_, hz_ = 0.265, -0.15, 2.17
    lathe(props, T(hx_, hy_, hz_), [(0.045, 0), (0.066, 0.075), (0.07, 0.09)], WHITE, 18, cap_top=SOIL)
    for a in (0.5, 2.6, 4.7):
        tube(props, [(hx_ + 0.066 * cos(a), hy_ + 0.066 * sin(a), hz_ + 0.085), (hx_, hy_, hz_ + 0.40)], 0.0018, WIRE, 4, d=0.4)
    tube(props, [(hx_, hy_, hz_ + 0.40), (hx_, hy_, ROOM_H)], 0.0018, WIRE, 4, d=0.4)
    for k in range(12):
        a = 2 * pi * k / 18 + random.uniform(-0.2, 0.2)
        leaf(plants, (hx_ + 0.025 * cos(a), hy_ + 0.025 * sin(a), hz_ + 0.09), (cos(a), sin(a), random.uniform(0.1, 0.9)), (0, 0, 1),
             random.uniform(0.06, 0.085), 0.04, random.choice([LEAF_A, LEAF_B]), droop=0.45, sway=0.25)
    for a, vlen in ((3.6, 0.50), (4.6, 0.72), (5.5, 0.38)):
        ox, oy = 0.06 * cos(a), 0.06 * sin(a)
        path = [(hx_ + ox * 0.6, hy_ + oy * 0.6, hz_ + 0.10), (hx_ + ox * 1.15, hy_ + oy * 1.15, hz_ + 0.07)]
        steps = int(vlen / 0.065)
        for k in range(1, steps + 1):
            path.append((hx_ + ox * 1.2 + 0.012 * sin(k * 1.1 + a), hy_ + oy * 1.2 + 0.008 * cos(k * 0.9), hz_ + 0.07 - k * 0.065))
        tube(plants, path, 0.0028, STEM, 4, d=0.5)
        for k, p in enumerate(path[1:]):
            s = 1 if k % 2 else -1
            leaf(plants, p, (s * 0.8 * cos(a + 1.57), -0.45, -0.3), (0, -1, 0.25), 0.05, 0.036, random.choice([LEAF_A, LEAF_B]),
                 droop=0.15, sway=0.3)


def build():
    build_shell()
    build_room()
    props = Part('props')
    build_wall(props)
    plants = build_desk_things(props)
    build_floor_things(props, plants)


# ---- light, by the hour -------------------------------------------------------
LIGHTS = {
    # sky: colour, strength.  sun: travel direction, strength, colour, angle.  fill: watts, colour (the loft behind the camera).
    'day': dict(sky=((0.62, 0.78, 1.0), 2.4), sun=((0.42, -0.72, -0.62), 5.5, (1.0, 0.95, 0.86), 2.0),
                fill=(340, (1.0, 0.97, 0.93)), lamp=0, string=0, screen=2.5, candle=0, picture=0),
    'dusk': dict(sky=((1.0, 0.50, 0.30), 4.0), sun=((0.50, -0.80, -0.30), 6.0, (1.0, 0.48, 0.20), 3.0),
                 fill=(42, (1.0, 0.70, 0.56)), lamp=16, string=0.10, screen=3.0, candle=0.6, picture=2.5),
    # Night keeps enough on the wall to read what is written there: the string of lights does that work.
    'night': dict(sky=((0.16, 0.24, 0.52), 0.55), sun=((-0.40, -0.70, -0.60), 0.45, (0.62, 0.74, 1.0), 4.0),
                  fill=(19, (0.62, 0.70, 1.0)), lamp=20, string=0.44, screen=4.0, candle=0.8, picture=3.0),
}
WARM = (1.0, 0.70, 0.40)


def light(phase, fx):
    spec = LIGHTS[phase]
    set_sky(*spec['sky'])
    direction, strength, colour, angle = spec['sun']
    add_light('sun', 'SUN', (0, 3, 4), strength, colour, aim=direction, angle=radians(angle))
    w = fx['window']
    portal = add_light('portal', 'AREA', ((w['x0'] + w['x1']) / 2, WALL_T + 0.01, (w['y0'] + w['y1']) / 2), 1, (1, 1, 1),
                       aim=(0, -1, 0), shape='RECTANGLE', size=w['x1'] - w['x0'], size_y=w['y1'] - w['y0'])
    portal.data.cycles.is_portal = True
    watts, colour = spec['fill']
    add_light('fill', 'AREA', (0.4, -6.2, 1.9), watts, colour, aim=(0, 1, -0.08), shape='RECTANGLE', size=5.5, size_y=2.2)
    if spec['lamp']:
        lamp = fx['lamp']
        add_light('lamp', 'SPOT', blender(lamp['pos']), spec['lamp'], WARM, aim=blender(lamp['dir']),
                  spot_size=radians(118), spot_blend=0.5, shadow_soft_size=0.03)
    if spec['string']:
        for i, b in enumerate(fx['bulbs']):
            p = blender(b)
            add_light(f'bulb{i}', 'POINT', (p[0], p[1] - 0.02, p[2]), spec['string'], WARM, shadow_soft_size=0.02)
    s = fx['screen']
    add_light('screen', 'AREA', ((s['x0'] + s['x1']) / 2, -s['z'] - 0.01, (s['y0'] + s['y1']) / 2), spec['screen'], (0.62, 0.74, 1.0),
              aim=(0, -1, 0), shape='RECTANGLE', size=s['x1'] - s['x0'], size_y=s['y1'] - s['y0'])
    if spec['candle']:
        add_light('candle', 'POINT', blender(fx['candle']), spec['candle'], (1.0, 0.62, 0.30), shadow_soft_size=0.01)
    if spec['picture']:
        add_light('picture', 'AREA', blender(fx['picture_light']), spec['picture'], WARM, aim=(0, 0.35, -1), shape='RECTANGLE',
                  size=0.2, size_y=0.03)
