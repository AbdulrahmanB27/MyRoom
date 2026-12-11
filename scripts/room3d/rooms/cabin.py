"""Pine Cabin 3D: a desk under the window of a cabin in the woods — pine boards, a timber beam, a lantern,
the cat on the sill, and firs and snow peaks outside.

  blender -b -P scripts/room3d/build.py -- build --room cabin
"""
import random
from math import sin, cos, pi, radians, sqrt
from mathutils import Vector, Matrix
from kit import *
from rooms.common import *

FOLDER = 'pine-cabin-3d'
SCENERY = 'forest'

# ---- the camera at rest ----------------------------------------------------------
CAM_POS = (0.20, -4.3, 1.80)
CAM_TARGET = (0.20, 0.0, 1.30)
CAM_HFOV = 53.0

# ---- what the cabin is made of -------------------------------------------------------
PLANKS = mat('planks', '#b98a52')
TIMBER = mat('timber', '#5d3f29')
DESK = mat('desk_wood', '#9a6638')
FLOOR = mat('floor', '#5a3a2a')
SNOW = mat('snow', '#eef3fa')
ENAMEL = mat('enamel_red', '#a8473c')
CONIFER = mat('conifer', '#2f5e48')
BARK = mat('bark', '#6a4a34')
LOG_END = mat('log_end', '#d2a878')
LANTERN = mat('lantern', '#2c2a2a')
EMBER = mat('ember', '#ffb45a')
LEATHER = mat('leather', '#6a4630')
WOOL = mat('wool', '#d8cdb8')

ROOM_W, ROOM_H = 10.6, 3.3
WALL_T = 0.30
DESK_Z = 0.75
WIN = (0.46, 1.62, 1.02, 2.18)            # the window's opening: x0, x1, z0, z1
LANTERN_AT = (0.82, -0.30, DESK_Z + 0.115)


def build_room():
    shell(ROOM_W, ROOM_H, 3.4, WALL_T, PLANKS, FLOOR, PLANKS)
    room = Part('room', atlas='A')
    wall_round(room, PLANKS, ROOM_W, ROOM_H, WIN)
    x0, x1, z0, z1 = WIN
    cx, cz, w, h = (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0
    # The reveal through the log wall, and a sill deep enough for a cat.
    for x, key in ((x0, 'X'), (x1, 'x')):
        box(room, T(x + (-0.01 if key == 'X' else 0.01), WALL_T / 2, cz), 0.02, WALL_T, h, TIMBER, key, d=1.3)
    box(room, T(cx, WALL_T / 2, z1 + 0.01), w, WALL_T, 0.02, TIMBER, 'z', d=1.3)
    box(room, T(cx, WALL_T / 2 - 0.08, z0 - 0.02), w + 0.20, WALL_T + 0.16, 0.04, DESK, 'xXyZz', d=1.5)
    # Trim boards round the opening, as a carpenter would finish it.
    for x in (x0 - 0.045, x1 + 0.045):
        box(room, T(x, -0.011, cz + 0.03), 0.09, 0.022, h + 0.15, TIMBER, 'xXyZ', d=0.9)
    box(room, T(cx, -0.013, z1 + 0.06), w + 0.24, 0.026, 0.12, TIMBER, 'xXyzZ', d=0.9)
    # The sash: a wooden frame set back in the wall, one post and one rail.
    fy = 0.20
    for x in (x0 + 0.03, x1 - 0.03):
        box(room, T(x, fy, cz), 0.06, 0.05, h, TIMBER, 'xXy', d=0.8)
    for z in (z0 + 0.03, z1 - 0.03):
        box(room, T(cx, fy, z), w - 0.12, 0.05, 0.06, TIMBER, 'yzZ', d=0.8)
    box(room, T(cx, fy, cz), 0.04, 0.045, h - 0.12, TIMBER, 'xXy', d=0.8)
    box(room, T(cx, fy, z0 + h * 0.62), w - 0.12, 0.045, 0.04, TIMBER, 'yzZ', d=0.8)
    window_glass(WIN, fy + 0.012)
    # Snow banked on the sill outside, and a little caught on the rail.
    box(room, T(cx, fy + 0.07, z0 + 0.035), w - 0.02, 0.09, 0.07, SNOW, 'yZ', d=0.8)
    box(room, T(cx, fy + 0.05, z0 + h * 0.62 + 0.028), w - 0.14, 0.05, 0.016, SNOW, 'yZ', d=0.6)

    floor(room, FLOOR, ROOM_W)
    box(room, T(0, -0.012, 0.055), ROOM_W, 0.024, 0.11, TIMBER, 'yZ', d=0.5)
    # The beam the roof sits on, and the posts under it.
    box(room, T(0, -0.09, 2.52), ROOM_W, 0.18, 0.22, TIMBER, 'yz', d=0.7)
    for x in (-2.02, 2.52):
        box(room, T(x, -0.07, ROOM_H / 2), 0.16, 0.14, ROOM_H, TIMBER, 'xXy', d=0.7)

    # The desk: one thick board on two trestles.
    desk_top(room, DESK, DESK_Z, thick=0.055)
    leg = DESK_Z - 0.055
    for x in (-1.28, 1.22):
        box(room, T(x, -0.42, leg - 0.03), 0.07, 0.72, 0.06, TIMBER, 'xXyz', d=0.7)
        for y in (-0.72, -0.12):
            for side in (-1, 1):
                box(room, T(x + side * 0.085, y, (leg - 0.06) / 2, ry=side * 11), 0.05, 0.05, (leg - 0.06) / cos(radians(11)), TIMBER, 'xXy', d=0.6)
        box(room, T(x, -0.42, 0.22), 0.05, 0.60, 0.04, TIMBER, 'xXyZ', d=0.5)

    # Firewood under the desk, stacked ends out.
    logs = Part('firewood', density=0.8)
    for row, count in enumerate((5, 4, 3, 2)):
        for k in range(count):
            r = random.uniform(0.062, 0.078)
            x = -0.46 + (k + row * 0.5) * 0.158 + random.uniform(-0.008, 0.008)
            z = 0.075 + row * 0.128
            length = random.uniform(0.44, 0.54)
            cyl(logs, T(x, -0.12, z, rx=90), r, length, BARK, 12, cap=LOG_END)
    return room


def build_wall(props):
    quote_frame(-1.58, 1.84, TIMBER)
    pinboard(-0.72, 1.90, TIMBER, CORK)
    wall_clock(0.08, 1.93, ENAMEL)
    wall_calendar(props, 1.97, 1.90, TIMBER)
    clipboard(props, 1.97, 1.17, WOOD_LIGHT)
    # Lights strung under the beam.
    string_lights(props, [(-1.92, 2.385), (-1.22, 2.36), (-0.52, 2.38), (0.18, 2.36), (0.88, 2.38), (1.58, 2.36), (2.30, 2.385)], y=-0.195)


def build_desk_things(props):
    Z = DESK_Z
    monitor(-0.55, -0.26, Z, BEZEL, IRON)
    keyboard(props, -0.55, Z, mat_under=LEATHER)
    pad_on_stand(0.17, -0.36, Z, ENAMEL, WOOD_MID, turn=5)
    idea_box(-1.15, -0.28, Z, turn=4)

    potted(-1.66, -0.50, Z)
    pen_cup(1.14, -0.44, Z, cup=ENAMEL)
    book_stack(props, -1.56, -0.20, Z, ((BOOKS[6], 5, 0.26), (BOOKS[4], -4, 0.24), (BOOKS[2], 3, 0.21)))
    mug(0.52, -0.52, Z, body=ENAMEL, band=WOOL)

    # The lantern: a flame behind glass, a wire to carry it by. It lights at a touch.
    lx, ly, lz = LANTERN_AT[0], LANTERN_AT[1], Z
    lantern = Part('do_lantern', origin=(lx, ly, lz))
    lamp('lantern', lambda fx: add_light('lantern', 'POINT', LANTERN_AT, 13, WARM, shadow_soft_size=0.02), nodes=['lantern_flame'], dusk=0.7)
    thing('lantern', 'switch', lamp='lantern')
    cyl(lantern, T(lx, ly, lz), 0.055, 0.035, LANTERN, 16)
    lathe(lantern, T(lx, ly, lz + 0.155), [(0.052, 0), (0.05, 0.012), (0.018, 0.05), (0.018, 0.062)], LANTERN, 16, cap_top=LANTERN)
    for a in (0.6, 2.7, 4.8):
        tube(lantern, [(lx + 0.047 * cos(a), ly + 0.047 * sin(a), lz + 0.035), (lx + 0.047 * cos(a), ly + 0.047 * sin(a), lz + 0.155)], 0.003, LANTERN, 4, d=0.5)
    handle = [(lx + 0.06 * cos(pi * k / 8), ly, lz + 0.20 + 0.075 * sin(pi * k / 8)) for k in range(9)]
    tube(lantern, handle, 0.003, LANTERN, 4, d=0.5)
    lathe(Part('lantern_glass', bake=False, shadow=False), T(lx, ly, lz + 0.035), [(0.043, 0), (0.046, 0.06), (0.043, 0.12)], GLASS, 16)
    flame = Part('lantern_flame', bake=False, shadow=False)
    ball(flame, T(lx, ly, lz + 0.085), 0.011, 0.011, 0.024, EMBER, 8, 5)
    glow((lx, ly, lz + 0.09), 0.42, 0.34, '#ffac58', lamp='lantern')
    glow((lx, ly, lz + 0.095), 0.045, 1.0, '#ffe2a0', flame=True, lamp='lantern')

    # A little fir in a pot, and cones someone brought in.
    fx, fy = 1.60, -0.30
    fir = Part('do_fir', origin=(fx, fy, Z))
    thing('fir', 'wobble')
    lathe(fir, T(fx, fy, Z), [(0.045, 0), (0.058, 0.085), (0.062, 0.085), (0.062, 0.10)], TERRACOTTA, 16, cap_top=SOIL)
    cyl(fir, T(fx, fy, Z + 0.10), 0.008, 0.06, BARK, 6)
    for k, (r, base, tall) in enumerate(((0.085, 0.14, 0.13), (0.068, 0.22, 0.12), (0.048, 0.30, 0.11), (0.028, 0.37, 0.09))):
        lathe(fir, T(fx, fy, Z + base), [(r, 0), (r * 0.55, tall * 0.45), (0.0, tall)], CONIFER, 12, cap_bottom=CONIFER)
    thing('cones', 'hop')
    for k, (x, y, turn) in enumerate(((1.90, -0.50, 20), (2.01, -0.42, -35), (2.09, -0.55, 70))):
        ball(Part(f'do_cones_{k}', origin=(x, y, Z)), T(x, y, Z + 0.022, rz=turn), 0.04, 0.024, 0.022, BARK, 8, 5)

    # The cat, where the day's warmth comes in.
    cat(1.26, 0.01, WIN[2])


def build():
    build_room()
    props = Part('props')
    build_wall(props)
    build_desk_things(props)


# ---- light, by the hour -------------------------------------------------------
LIGHTS = {
    # sky: colour, strength.  sun: the way its light travels, strength, colour, angle.  fill: watts, colour.
    'day': dict(sky=((0.74, 0.86, 1.0), 2.6), sun=((-0.34, -0.72, -0.60), 5.0, (1.0, 0.96, 0.90), 2.0),
                fill=(330, (1.0, 0.95, 0.88)), hearth=0, screen=2.5),
    'dusk': dict(sky=((1.0, 0.56, 0.36), 3.6), sun=((-0.50, -0.82, -0.26), 5.5, (1.0, 0.50, 0.22), 3.0),
                 fill=(40, (1.0, 0.72, 0.56)), hearth=42, screen=3.0),
    # Night: the moon on the snow outside, and inside a fire off to the left. (The lantern and the string of
    # lights are LAMPS: baked by themselves.)
    'night': dict(sky=((0.16, 0.24, 0.52), 0.6), sun=((0.30, -0.72, -0.60), 0.5, (0.62, 0.74, 1.0), 4.0),
                  fill=(17, (0.60, 0.70, 1.0)), hearth=52, screen=4.0),
}


def light(phase, fx):
    spec = LIGHTS[phase]
    window_light(fx, WALL_T, spec['sky'], spec['sun'])
    room_fill(*spec['fill'])
    screen_light(fx, spec['screen'])
    if spec['hearth']:
        # The stove is out of the picture, to the left: its light is not.
        add_light('hearth', 'AREA', (-3.5, -1.8, 0.75), spec['hearth'], (1.0, 0.50, 0.22), aim=(1, 0.44, 0.10), shape='RECTANGLE', size=0.9, size_y=0.7)
