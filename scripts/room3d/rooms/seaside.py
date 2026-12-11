"""Seaside Studio 3D: sea-blue walls over white boards, an oak desk under an arched window on the
sea — a model boat on the sill, a rattan lamp, bunting, and the cat at the end of the desk.

  blender -b -P scripts/room3d/build.py -- build --room seaside
"""
import random
from math import sin, cos, pi, radians, sqrt
from mathutils import Vector, Matrix
from kit import *
from rooms.common import *

FOLDER = 'seaside-studio-3d'
SCENERY = 'sea'
# A pale room in full sun: less exposure by day than the loft's brick wants, and less haze at the window —
# it is the view that should be looked at.
LOOK = {
    'day': {'exposure': 0.8, 'bloom': ['#fff6e0', 0.06], 'dust': ['#fff4dc', 0.3]},
    'dusk': {'exposure': 1.15, 'bloom': ['#ffb070', 0.2]},
    'night': {'exposure': 1.7},
}

# ---- the camera at rest ----------------------------------------------------------
CAM_POS = (0.20, -4.3, 1.80)
CAM_TARGET = (0.20, 0.0, 1.30)
CAM_HFOV = 53.0

# ---- what the studio is made of ---------------------------------------------------------
WALLS = mat('plaster_blue', '#bcd2da')
BEAD = mat('beadboard', '#ece8df')
OAK = mat('desk_oak', '#c9a473')
FLOOR = mat('floor_oak', '#b08a60')
PAINT = mat('paint_white', '#f2efe8')
NAVY = mat('navy', '#2f4a6a')
SAND = mat('sand', '#d8c39a')
SAIL = mat('sail', '#f6f2e6')
RATTAN = mat('rattan', '#b8905a')
SHADE_IN = mat('shade_inner', '#f4e2b8')
SHELL = mat('shell', '#f0d8c8')
CORAL = mat('coral', '#e08a6a')
GLAZE = mat('glaze_blue', '#3f7fae')
LINEN = mat('linen', '#d9cfbb')
FELT = mat('felt_blue', '#7d9db8')
ALU = mat('aluminium', '#d4d2cc')

ROOM_W, ROOM_H = 10.6, 3.3
WALL_T = 0.34
DESK_Z = 0.75
# The window: square to its spring line, then an arch. x0, x1, the sill, the spring line, the arch's rise.
WX0, WX1, WZ0, WZS, RISE = -0.62, 0.78, 0.98, 1.78, 0.50
WCX, WHW = (WX0 + WX1) / 2, (WX1 - WX0) / 2
WAINSCOT = WZ0                                     # the painted boards come up to the sill
PENDANT = (0.08, -0.42, 2.06)                      # the rattan lamp's rim
CANDLES = ((0.44, 0.04), (0.56, 0.10))


def arch(x):
    t = (x - WCX) / WHW
    return WZS + RISE * sqrt(max(0.0, 1 - t * t))


def wall(part, x0, x1, d=1.0):
    """A stretch of the desk's wall, white boards below and painted plaster above."""
    wall_piece(part, BEAD, x0, x1, 0, WAINSCOT, d)
    wall_piece(part, WALLS, x0, x1, WAINSCOT, ROOM_H, d)


def build_room():
    shell(ROOM_W, ROOM_H, 3.4, WALL_T, WALLS, FLOOR, PAINT)
    room = Part('room', atlas='A')
    wall(room, -3.5, WX0)
    wall(room, WX1, 3.5, d=1.15)
    wall(room, -ROOM_W / 2, -3.5, d=0.45)
    wall(room, 3.5, ROOM_W / 2, d=0.45)
    wall_piece(room, BEAD, WX0, WX1, 0, WZ0)
    # Over the arch: the wall in strips, each cut to the curve; and the arch's own underside through the wall.
    steps = 16
    xs = [WX0 + (WX1 - WX0) * i / steps for i in range(steps + 1)]
    for a, b in zip(xs, xs[1:]):
        za, zb = arch(a), arch(b)
        w, h = b - a, ROOM_H - WZS
        pts = [(a, 0, za), (b, 0, zb), (b, 0, ROOM_H), (a, 0, ROOM_H)]
        room.face(pts, WALLS, [(p[0], p[2]) for p in pts], room.chart(w, h, 1.0), [(0, za - WZS), (w, zb - WZS), (w, h), (0, h)])
        run = sqrt(w * w + (zb - za) ** 2)
        pts = [(a, 0, za), (a, WALL_T, za), (b, WALL_T, zb), (b, 0, zb)]
        room.face(pts, PAINT, [(p[0], p[1]) for p in pts], room.chart(run, WALL_T, 1.3), [(0, 0), (0, WALL_T), (run, WALL_T), (run, 0)])
    for x, key in ((WX0, 'X'), (WX1, 'x')):
        box(room, T(x + (-0.01 if key == 'X' else 0.01), WALL_T / 2, (WZ0 + WZS) / 2), 0.02, WALL_T, WZS - WZ0, PAINT, key, d=1.3)
    box(room, T(WCX, WALL_T / 2 - 0.05, WZ0 - 0.02), WX1 - WX0 + 0.14, WALL_T + 0.10, 0.04, PAINT, 'xXyZz', d=1.5)
    # The rail that caps the boards, either side of the window.
    for x0, x1 in ((-ROOM_W / 2, WX0 - 0.07), (WX1 + 0.07, ROOM_W / 2)):
        box(room, T((x0 + x1) / 2, -0.012, WAINSCOT + 0.012), x1 - x0, 0.024, 0.04, PAINT, 'yzZ', d=0.6)

    # The sash: painted white, a post up the middle, a rail at the spring line, the fanlight's spokes over it.
    fy = 0.22
    for x in (WX0 + 0.025, WX1 - 0.025):
        box(room, T(x, fy, (WZ0 + WZS) / 2), 0.05, 0.05, WZS - WZ0, PAINT, 'xXy', d=0.8)
    box(room, T(WCX, fy, WZ0 + 0.025), WX1 - WX0 - 0.1, 0.05, 0.05, PAINT, 'yzZ', d=0.8)
    box(room, T(WCX, fy, WZS), WX1 - WX0 - 0.1, 0.04, 0.04, PAINT, 'yzZ', d=0.8)
    box(room, T(WCX, fy, (WZ0 + WZS) / 2), 0.035, 0.04, WZS - WZ0 - 0.1, PAINT, 'xXy', d=0.8)
    rim = [(WX0 + 0.02 + (WX1 - WX0 - 0.04) * i / 24, fy, 0) for i in range(25)]
    rim = [(x, y, WZS + (RISE - 0.022) * sqrt(max(0.0, 1 - ((x - WCX) / (WHW - 0.02)) ** 2))) for x, y, _ in rim]
    tube(room, rim, 0.024, PAINT, 6, d=0.8)
    for angle in (45, 90, 135):
        a = radians(angle)
        tip = (WCX + (WHW - 0.03) * cos(a), fy, WZS + (RISE - 0.03) * sin(a))
        tube(room, [(WCX, fy, WZS + 0.02), tip], 0.013, PAINT, 5, d=0.7)
    window_glass((WX0, WX1, WZ0, WZS + RISE), fy + 0.012)

    floor(room, FLOOR, ROOM_W)
    box(room, T(0, -0.012, 0.06), ROOM_W, 0.024, 0.12, PAINT, 'yZ', d=0.5)

    # The desk: an oak top on white trestles.
    desk_top(room, OAK, DESK_Z, apron=PAINT)
    leg = DESK_Z - 0.044
    for x in (-1.32, 1.86):
        for y in (-0.74, -0.10):
            for side in (-1, 1):
                box(room, T(x + side * 0.07, y, (leg - 0.02) / 2, ry=side * 8), 0.045, 0.045, (leg - 0.02) / cos(radians(8)), PAINT, 'xXy', d=0.6)
        box(room, T(x, -0.42, 0.30), 0.045, 0.62, 0.04, PAINT, 'xXyZ', d=0.5)
    # A basket under it, a rolled chart or two standing in it.
    bx, by = 0.30, -0.46
    lathe(room, T(bx, by, 0.012), [(0.15, 0), (0.185, 0.32), (0.19, 0.33)], RATTAN, 20)
    lathe(room, T(bx, by, 0.012), [(0.145, 0.02), (0.178, 0.32)], RATTAN, 20, flip=True, cap_bottom=RATTAN)
    for dx, dy, lean_x, lean_y, material in ((-0.04, 0.02, -9, 6, SAIL), (0.05, -0.02, 8, 10, SAND), (0.0, 0.06, 3, -8, SAIL)):
        cyl(room, T(bx + dx, by + dy, 0.05, rx=lean_x, ry=lean_y), 0.026, 0.48, material, 10)
    return room


def build_wall(props):
    pinboard(-1.30, 1.96, PAINT, LINEN, uv=1.0, card_dx=0.14)
    quote_frame(-1.60, 1.31, WOOD_LIGHT)
    wall_calendar(props, 1.08, 1.90, WOOD_LIGHT)
    wall_clock(1.60, 1.94, NAVY)
    clipboard(props, 2.00, 1.17, PAINT)

    # Bunting along the top of the wall.
    hooks = [(-1.95, 2.47), (-1.15, 2.455), (-0.35, 2.47), (0.45, 2.455), (1.25, 2.47), (2.35, 2.455)]
    line = []
    for (x0, z0), (x1, z1) in zip(hooks, hooks[1:]):
        for k in range(10):
            t = k / 10
            line.append((x0 + (x1 - x0) * t, -0.018, z0 + (z1 - z0) * t - 0.04 * sin(pi * t)))
    line.append((hooks[-1][0], -0.018, hooks[-1][1]))
    tube(props, line, 0.002, SAND, 4, d=0.4)
    flags = Part('do_bunting', origin=(0.2, -0.018, 2.455), density=0.9)
    thing('bunting', 'flutter')
    for k in range(1, len(line) - 1, 2):
        x, y, z = line[k]
        colour = (NAVY, SAIL, CORAL, SAND, GLAZE)[(k // 2) % 5]
        w, h = 0.085, 0.095
        pts = [(x - w / 2, y - 0.002, z), (x + w / 2, y - 0.002, z), (x + random.uniform(-0.008, 0.008), y - 0.004, z - h)]
        flags.face(pts, colour, [(0, 0), (1, 0), (0.5, 1)], flags.chart(w, h, 1.2), [(0, h), (w, h), (w / 2, 0)])
    # And small lights along the same line, between the flags: what the wall is read by after dark.
    lights = Part('bulbs', bake=False, shadow=False)
    FX['bulbs'] = [(x, y - 0.012, z - 0.014) for x, y, z in line[2:-1:4]]
    for b in FX['bulbs']:
        ball(lights, T(*b), 0.009, 0.009, 0.012, BULB, 8, 5)
    string_switch(FX['bulbs'])


def build_desk_things(props):
    Z = DESK_Z
    monitor(1.32, -0.26, Z, PAINT, ALU, chin=0.07)
    keyboard(props, 1.32, Z, mat_under=FELT, body=PAINT)
    pad_on_stand(0.70, -0.36, Z, NAVY, WOOD_LIGHT, turn=6)
    idea_box(-0.95, -0.24, Z, turn=-4)

    potted(-0.40, -0.28, Z, pot=PAINT, count=18, reach=(0.12, 0.18), sway=0.4)
    mug(-0.62, -0.56, Z, body=PAINT, band=GLAZE)
    pen_cup(0.34, -0.40, Z, cup=GLAZE)
    top = book_stack(props, 2.02, -0.30, Z, ((BOOKS[6], -5, 0.25), (BOOKS[7], 4, 0.22)))
    ball(Part('do_float', origin=(2.02, -0.30, top)), T(2.02, -0.30, top + 0.042), 0.042, 0.042, 0.042, GLAZE, 14, 8)
    thing('float', 'hop')
    # Shells and a starfish, brought up from the beach.
    thing('shells', 'hop')
    for k, (x, y, turn, r) in enumerate(((-0.06, -0.60, 20, 0.03), (0.06, -0.52, -40, 0.022), (0.17, -0.63, 80, 0.026))):
        lathe(Part(f'do_shells_{k}', origin=(x, y, Z)), T(x, y, Z, rz=turn) @ Matrix.Diagonal((1, 0.8, 1, 1)), [(r, 0), (r * 0.8, r * 0.35), (0.0, r * 0.6)], SHELL, 10)
    star = (-0.26, -0.62)
    starfish = Part('do_star', origin=(*star, Z))
    thing('star', 'spin')
    for k in range(5):
        a = 2 * pi * k / 5 + 0.3
        box(starfish, T(star[0] + 0.026 * cos(a), star[1] + 0.026 * sin(a), Z + 0.006, rz=a * 180 / pi), 0.05, 0.017, 0.011, CORAL, 'xXyYZ', d=0.8)

    # On the sill: a model boat under sail — it rocks on its stand — and two candles, lit and blown out together.
    sx, sy, sz = -0.20, 0.07, WZ0
    boat = Part('do_boat', origin=(sx, sy, sz), density=1.1)
    thing('boat', 'wobble', slow=True)
    box(boat, T(sx, sy, sz + 0.014), 0.20, 0.06, 0.028, WOOD_LIGHT, 'xXyYZ')
    ball(boat, T(sx, sy, sz + 0.066), 0.19, 0.046, 0.038, NAVY, 14, 6)
    box(boat, T(sx, sy, sz + 0.09), 0.32, 0.07, 0.007, WOOD_LIGHT, 'xXyYZ')
    cyl(boat, T(sx + 0.012, sy, sz + 0.09), 0.005, 0.40, WOOD_DARK, 6)
    for pts in ([(sx + 0.024, sy, sz + 0.125), (sx + 0.17, sy, sz + 0.125), (sx + 0.024, sy, sz + 0.47)],
                [(sx + 0.0, sy, sz + 0.125), (sx - 0.14, sy, sz + 0.125), (sx + 0.0, sy, sz + 0.42)]):
        boat.face(pts, SAIL, [(0, 0), (1, 0), (0, 1)], boat.chart(0.17, 0.36, 1.2), [(abs(p[0] - pts[0][0]), p[2] - sz - 0.125) for p in pts])
    candles = Part('do_candles')
    thing('candles', 'switch', lamp='candles')
    lamp('candles', candle_lights, colour=(1.0, 0.62, 0.30), dusk=0.75)
    for cx_, cy_ in CANDLES:
        tall = 0.07 if cx_ < 0.5 else 0.045
        cyl(candles, T(cx_, cy_, sz), 0.022, tall, WAX, 12)
        glow((cx_, cy_, sz + tall + 0.02), 0.26, 0.3, '#ff9a4a', lamp='candles')
        glow((cx_, cy_, sz + tall + 0.022), 0.032, 1.0, '#ffe2a0', flame=True, lamp='candles')

    # The rattan lamp, hanging in front of the fanlight.
    px, py, pz = PENDANT
    shade = Part('do_pendant', origin=(px, py, ROOM_H))
    thing('pendant', 'switch', lamp='pendant')
    lamp('pendant', lambda fx: add_light('pendant', 'POINT', (px, py, pz + 0.03), 20, WARM, shadow_soft_size=0.04),
         nodes=['pendant_bulb', 'do_pendant'], dusk=0.7)
    lathe(shade, T(px, py, pz), [(0.175, 0), (0.17, 0.05), (0.13, 0.15), (0.06, 0.215), (0.022, 0.235)], RATTAN, 20, cap_top=RATTAN)
    lathe(shade, T(px, py, pz), [(0.168, 0.004), (0.124, 0.15), (0.056, 0.21)], SHADE_IN, 20, flip=True)
    tube(shade, [(px, py, pz + 0.235), (px, py, ROOM_H)], 0.004, WIRE, 4, d=0.4)
    bulb = Part('pendant_bulb', bake=False, shadow=False)
    ball(bulb, T(px, py, pz + 0.07), 0.034, 0.034, 0.042, BULB, 10, 6)
    glow((px, py, pz + 0.05), 0.7, 0.3, '#ffb868', lamp='pendant')

    # The cat, at the quiet end of the desk.
    cat(-1.40, -0.50, Z)


def build():
    build_room()
    props = Part('props')
    build_wall(props)
    build_desk_things(props)


# ---- light, by the hour -------------------------------------------------------
LIGHTS = {
    # sky: colour, strength.  sun: the way its light travels, strength, colour, angle.  fill: watts, colour.
    'day': dict(sky=((0.70, 0.86, 1.0), 2.8), sun=((0.30, -0.74, -0.60), 6.0, (1.0, 0.97, 0.90), 2.0),
                fill=(360, (1.0, 0.98, 0.95)), screen=2.5),
    'dusk': dict(sky=((1.0, 0.62, 0.42), 3.6), sun=((-0.22, -0.90, -0.22), 6.0, (1.0, 0.52, 0.24), 3.0),
                 fill=(44, (1.0, 0.74, 0.62)), screen=3.0),
    # Night: the moon on the water. (The lamp over the window, the lights on the bunting and the candles are
    # LAMPS: baked by themselves.)
    'night': dict(sky=((0.16, 0.25, 0.55), 0.6), sun=((-0.25, -0.75, -0.60), 0.55, (0.62, 0.74, 1.0), 4.0),
                  fill=(20, (0.60, 0.70, 1.0)), screen=4.0),
}


def light(phase, fx):
    spec = LIGHTS[phase]
    window_light(fx, WALL_T, spec['sky'], spec['sun'])
    room_fill(*spec['fill'])
    screen_light(fx, spec['screen'])


def candle_lights(fx):
    for i, (cx_, cy_) in enumerate(CANDLES):
        add_light(f'candle{i}', 'POINT', (cx_, cy_, WZ0 + 0.10), 0.7, (1.0, 0.62, 0.30), shadow_soft_size=0.01)
