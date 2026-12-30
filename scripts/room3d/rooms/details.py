"""Close-up geometry shared by the three rooms. Run only for export, after making the bake file.

A Patch borrows a surface's illumination, with its original material or a new one. Work in the
coordinate frame of the actual sheet, so the task pad can lean and each room can place it freely.
"""
from math import atan2, cos, pi, sin
from mathutils import Matrix, Vector

from kit import FX, FACES, PARTS, Patch, T, ball, box, cyl, label, lathe, mat, tube, xf


def patch(part, material, rect=(.35, .35, .30, .30)):
    return Patch(part, part.fchart[part.fmat.index(material)], rect)


def frame(corners):
    a, b, c, d = map(Vector, corners)
    right, up = b - a, a - d
    axes = Matrix((right.normalized(), up.cross(right).normalized(), up.normalized())).transposed()
    return Matrix.Translation((a + c) / 2) @ axes.to_4x4(), right.length, up.length


def outline(p, at, w, h, width, depth, colour):
    """A narrow raised moulding with mitred corners and a bevel on each lip."""
    loops = []
    for margin, y in ((0, 0), (width * .3, -depth), (width * .78, -depth), (width, 0)):
        loops.append(xf(at, [(x * (w / 2 + margin), y, z * (h / 2 + margin))
                             for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]))
    uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for a, b in zip(loops, loops[1:]):
        for i in range(4):
            p.face([a[i], b[i], b[i-1], a[i-1]], colour, uv, (1, 1), uv, False)


def rolled_edge(part, width, depth, r):
    """Round over the front of a box, including the end caps if present. Keep its two light charts."""
    top = next(f for f, chart in enumerate(part.fchart) if part.charts[chart][:2] == [width, depth])
    a, b, _, d = [Vector(part.verts[i]) for i in part.faces[top]]
    front = next(f for f, face in enumerate(part.faces) if len(face) == 4 and
                 (Vector(part.verts[face[3]]) - a).length < 1e-5 and (Vector(part.verts[face[2]]) - b).length < 1e-5)
    back, up = (d - a).normalized(), Vector((0, 0, 1))
    arc = [(r * (1 - cos(i * pi / 8)), r * (1 - sin(i * pi / 8))) for i in range(5)]

    # The front and top stop just short of their old join. Keep both UV sets at true scale.
    for f, corners, shift, dv in ((front, (3, 2), -up, -r), (top, (0, 1), back, r)):
        for k in corners:
            i = part.faces[f][k]
            part.verts[i] = tuple(Vector(part.verts[i]) + shift * r)
            for coords in (part.fuv0[f], part.fuv1[f]):
                u, v = coords[k]
                coords[k] = (u, v + dv)

    # Unwrap front and top together. The front continues the same fibres around the lip.
    seam = part.fuv0[top][0][1] - r
    front_v = part.fuv0[front][3][1]
    part.fuv0[front] = [(u, v + seam - r - front_v) for u, v in part.fuv0[front]]
    rings = [[start + back * y - up * z for start in (a, b)] for y, z in arc]
    for j in range(4):
        # The grain follows the profile and the light switches from apron to top halfway round.
        f = front if j < 2 else top
        height = part.charts[part.fchart[front]][1]
        v, v1 = [height - z if f == front else y for y, z in arc[j:j+2]]
        lm = [(0, v), (width, v), (width, v1), (0, v1)]
        tex = [(u - width / 2, seam + (j + k - 2) * r / 2) for u, k in ((0, 0), (width, 0), (width, 1), (0, 1))]
        part.face(rings[j] + rings[j+1][::-1], part.fmat[f], tex, part.fchart[f], lm, True)

    for side, corner in enumerate((a, b)):
        for f in range(top):
            face = part.faces[f]
            if f == front or len(face) != 4:
                continue
            k = next((k for k, i in enumerate(face) if (Vector(part.verts[i]) - corner).length < 1e-5), None)
            if k is None:
                continue
            # The two end caps have opposite winding and opposite horizontal UV axes.
            order = range(5) if side == 0 else range(4, -1, -1)
            face[k:k+1] = list(range(len(part.verts), len(part.verts) + 5))
            part.verts.extend(tuple(rings[i][side]) for i in order)
            for coords in (part.fuv0[f], part.fuv1[f]):
                u, v = coords[k]
                coords[k:k+1] = [(u + (1 if side else -1) * arc[i][0], v - arc[i][1]) for i in order]


def timber(parts):
    # Centre thin rails on a plank instead of running a plank joint through each small piece.
    for part in parts.values():
        for i, material in enumerate(part.fmat):
            if material in ('wood_mid', 'wood_light', 'wood_dark', 'desk_wood', 'desk_oak'):
                part.fuv0[i] = [(u, v + .04) for u, v in part.fuv0[i]]
    rolled_edge(parts['room'], 6.4, .80, .010)
    rolled_edge(parts['hs_tasks'], .40, .035, .004)


def stationery(parts):
    pad = parts['hs_tasks']
    at, w, h = frame(FACES['tasks']['panel'])
    wire = patch(pad, 'label_tasks')
    # Paper layers, a rolled brass binding and punched holes. Each loop passes through the page.
    for i in range(3):
        box(wire, at @ T(.001 * (i + 1), .0006 + i * .001, -.001 * (i + 1)),
            w, .001, h, 'paper' if i % 2 == 0 else 'kraft')
    for i in range(-4, 5):
        m = at @ T(i * .035, 0, h / 2 - .009)
        cyl(wire, m @ T(rx=90), .0045, .0009, 'iron', 10)
        arc = [(0, .006 - .014 * cos(t * pi / 10), .012 + .014 * sin(t * pi / 10))
               for t in range(-3, 14)]
        tube(wire, xf(m, [(0, 0, 0)] + arc), .0023, 'brass', 6)
    # The pencil was an unsharpened cylinder.
    pencil = patch(pad, 'pencil', (.08, .05, .3, .26))
    # Derive the endpoints from the caps before adding the wood cone and ferrule.
    ends = [sum((Vector(pad.verts[i]) for i in f), Vector()) / len(f)
            for f, name in zip(pad.faces, pad.fmat) if name == 'pencil' and len(f) == 6]
    tip, end = sorted(ends, key=lambda v: v.x)
    axis = (end - tip).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    cyl(pencil, Matrix.Translation(tip) @ axis @ T(z=-.014), .0012, .014, 'wood_light', 8, r_top=.0045)
    cyl(pencil, Matrix.Translation(tip) @ axis @ T(z=-.018), .0002, .004, 'iron', 6, r_top=.0012)
    ferrule = Matrix.Translation(end) @ axis
    lathe(pencil, ferrule, [(.0047, -.008), (.0052, -.007), (.0048, -.006),
                             (.0048, -.001), (.0052, 0), (.0048, .001)], 'steel', 10)
    lathe(pencil, ferrule, [(.0048, .001), (.0048, .006), (.0038, .007)], 'pin_red', 10, cap_top='pin_red')

    calendar = parts['hs_calendar']
    at, w, h = frame(FACES['calendar']['panel'])
    paper = patch(calendar, 'label_calendar')
    for i in range(4):
        box(paper, at @ T(.0006 * i, .0006 + .001 * i, -.0015 * (i + 1)),
            w, .001, h, 'paper' if i % 2 else 'kraft')
    for i in range(-6, 7):
        m = at @ T(i * .028, -.001, h / 2 - .019)
        cyl(paper, m @ T(rx=90), .0038, .001, 'iron', 8)
        arc = [(0, -.015 * sin(t * pi / 10), .019 * (1 - cos(t * pi / 10))) for t in range(12)]
        tube(paper, xf(m, arc), .0022, 'brass', 5)

    clip = parts['hs_habits']
    at, w, h = frame(FACES['habits']['panel'])
    metal = patch(clip, 'label_habits')
    # Rolled spring, wire bail and rubber grip on the clipboard.
    hinge = at @ T(0, -.016, h / 2 + .019)
    cyl(metal, hinge @ T(-.062, 0, 0, ry=90), .009, .124, 'brass', 14, bottom=True)
    for s in (-1, 1):
        cyl(metal, hinge @ T(s * .044, -.002, .011, rx=90), .004, .004, 'iron', 10)
    path = [(-.046, 0, 0), (-.053, -.003, -.014), (-.051, .008, -.034), (-.044, .01, -.037),
            (.044, .01, -.037), (.051, .008, -.034), (.053, -.003, -.014), (.046, 0, 0)]
    tube(metal, xf(hinge, path), .0028, 'steel', 7)
    cyl(metal, hinge @ T(-.042, .01, -.037, ry=90), .004, .084, 'iron', 10)

    for name, thickness in (('quotes', .0245), ('goals', .0225)):
        part = parts['hs_' + name]
        at, w, h = frame(FACES[name]['panel'])
        light = patch(part, 'label_quote' if name == 'quotes' else 'label_goal')
        outline(light, at @ T(0, -thickness, 0), w + .002, h + .002, .005, .003, 'brass')
        # Domed studs where the rails join.
        for x in (-1, 1):
            for z in (-1, 1):
                ball(light, at @ T(x * (w / 2 + .015), -thickness, z * (h / 2 + .015)), .004, .002, .004, 'brass', 8, 4)


def ideas(part):
    at, w, h = frame(FACES['ideas']['card'])
    light = patch(part, 'plate')
    # Replace the floating heap above the rim with cards tucked into the existing filing slots.
    # The discarded heap still receives light in the bake file. Keep its charts in the pack.
    strip_faces(part, part.heap_start, part.heap_end)
    filed = mat('label_filing', '#f0dbac')
    for i, (x, tilt, dz, tone) in enumerate(((-.096, -8, .018, 'paper_yellow'), (.10, 10, .012, 'paper_purple'),
                                            (.017, -4, .054, 'paper'), (-.078, 6, .057, 'paper'),
                                            (.085, -10, .044, 'paper_yellow'))):
        m = at @ T(x, .045 + i * .033, .092 + dz, ry=tilt, rx=-7)
        box(light, m, .146, .002, .108, tone, 'xXYzZ')
        # One small strip texture serves three stationery colours and shades the recessed ends.
        label(light, m @ T(y=-.001), .146, .108, filed)
        column = ('paper', 'paper_yellow', 'paper_purple').index(tone)
        part.fuv0[-1] = [((column + .02 + .96 * u) / 3, v) for u, v in part.fuv0[-1]]
        if tone != 'paper':
            box(light, m @ T(.024, 0, .057), .052, .002, .017, tone)
    outline(light, at, w, h, .008, .004, 'brass')
    # Leather corner guards with studs, and a lip just below the scattered notes.
    for s in (-1, 1):
        box(light, at @ T(.187 * s, .003, .004), .025, .005, .164, 'wood_dark')
        for z in (-.052, .06):
            ball(light, at @ T(.187 * s, 0, z), .0055, .003, .0055, 'brass', 10, 4)
            cyl(light, at @ T(.128 * s, .004, z * .77, rx=90), .004, .004, 'brass', 10)
    box(light, at @ T(0, .0015, .081), .405, .009, .010, 'wood_mid')
    box(light, at @ T(0, .0015, -.071), .405, .009, .012, 'wood_mid')


def clock(part):
    x, _, z, r = FX['clock']
    front = T(x, 0, z, rx=90)
    dial = patch(part, 'label_clock')
    # A stepped brass bezel overlaps the join between the painted case and the dial.
    lathe(dial, front, [(r-.016, .034), (r-.016, .049), (r-.012, .054), (r-.008, .053),
                       (r-.007, .049)], 'brass', 72)
    lathe(dial, front, [(r+.007, .046), (r+.008, .049), (r+.010, .048), (r+.011, .044)], 'brass', 72)
    ball(dial, front @ T(z=.049), .008, .008, .003, 'iron', 14, 6)
    # Narrow, counterbalanced hands that taper away from the centre.
    for name, length, width in (('hour', .062, .010), ('minute', .096, .007), ('second', .104, .002)):
        hand = next(p for p in PARTS if p.name == 'dyn_clock_' + name)
        f = hand.faces[0]
        for i, k in enumerate(f):
            sign = -1 if i in (0, 3) else 1
            end = i >= 2
            hand.verts[k] = (x + sign * width * (.38 if end else .85), hand.origin[1] - .001,
                             z + (length if end else -.019) * r / .125)
        if name == 'second':
            cyl(Patch(hand, 0), T(x, hand.origin[1], z - .026, rx=90), .007, .002, 'pin_red', 12)


def strip_faces(part, start=0, end=None):
    """Remove an export surface while retaining the receiver's light chart and pivot bounds."""
    for values in (part.faces, part.fmat, part.fuv0, part.fchart, part.fuv1, part.fsmooth):
        del values[start:end]


def workstation(parts):
    monitor, props = parts['hs_dashboard'], parts['props']
    at, w, h = frame(FACES['dashboard']['panel'])
    # The monitor column used to end in midair above the foot. Continue it down into the base.
    desk = min(v[2] for v in monitor.verts)
    stand = monitor.fmat[monitor.fmat.index('screen') + 1]
    for i, v in enumerate(monitor.verts):
        if desk + .013 < v[2] < desk + .08:
            monitor.verts[i] = (v[0], v[1], desk + .009)
    # Recess the display behind a bevel and add a camera, status diode and a slot in the chin.
    light = patch(monitor, stand)
    outline(light, at, w, h, .005, .003, 'iron')
    for dx, dz, r, colour in ((0, h/2 + .009, .0036, 'iron'), (w/2 - .013, -h/2 - .011, .0025, 'pin_gold')):
        cyl(light, at @ T(dx, 0, dz, rx=90), r, .0018, colour, 10)
    box(light, at @ T(0, -.0005, -h/2 - .012), .038, .0015, .0025, 'steel')
    mx, my, _ = at.translation
    foot = Patch(monitor, len(monitor.charts) - 1, (.3, .3, .4, .4))
    cyl(foot, T(mx, my + .038, desk + .011) @ Matrix.Diagonal((1, .72, 1, 1)), .071, .009, stand, 24, r_top=.060)

    # A compact keyboard with tapered caps, aligned to the light already falling on the top.
    f = props.fmat.index('label_keyboard')
    props.fmat[f] = 'bezel'
    origin = Vector(props.verts[props.faces[f][0]])
    for k in props.faces[f]:
        props.verts[k] = tuple(Vector(props.verts[k]) - Vector((0, 0, .0006)))
    key = mat('keycap', '#666675' if 'do_boat' not in parts else '#e6dfd0')
    accent = mat('key_accent', '#e48a57' if 'do_boat' not in parts else '#5f98b1')
    spacing = .426 / 15
    for j, widths in enumerate((
        [1.25]*3 + [6.25] + [1.25]*4, [2.25] + [1]*10 + [2.75], [1.75] + [1]*11 + [2.25],
        [1.5] + [1]*12 + [1.5], [1]*13 + [2],
    )):
        x, y = .007, .006 + j * .026
        for i, units in enumerate(widths):
            dx, dy = units * spacing - .002, .023
            base = Patch(props, props.fchart[f], (x/.44, y/.14, dx/.44, dy/.14))
            cap = accent if (j, i) in ((4, 0), (2, len(widths) - 1)) else key
            m = Matrix.Translation(origin + Vector((x, y, .0002)))
            # A contact shadow on the plate below each cap. The small texture stretches with
            # the width of a key so the pattern follows the space bar and the staggered rows.
            uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
            well = xf(m, [(-.001, -.0015, -.0002), (dx+.001, -.0015, -.0002),
                          (dx+.001, dy+.0015, -.0002), (-.001, dy+.0015, -.0002)])
            base.face(well, 'label_keyboard', uv, (1, 1), uv, False)
            low = xf(m, [(0, 0, 0), (dx, 0, 0), (dx, dy, 0), (0, dy, 0)])
            top = xf(m, [(u, v, .008) for u, v in (
                (.004, .002), (dx-.004, .002), (dx-.002, .004), (dx-.002, dy-.004),
                (dx-.004, dy-.002), (.004, dy-.002), (.002, dy-.004), (.002, .004))])
            face_uv = [((p.x - m.translation.x) / dx, (p.y - m.translation.y) / dy) for p in top]
            base.face(top, cap, face_uv, (1, 1), face_uv, False)
            for k in range(4):
                base.face([low[k-1], low[k], top[2*k-1], top[2*k-2]], 'bezel', uv, (1, 1), uv, False)
                base.face([low[k], top[2*k], top[2*k-1]], 'bezel', uv[:3], (1, 1), uv[:3], False)
            x += units * spacing

    mouse = parts['do_mouse']
    x, y, z = mouse.origin
    # A flattened sole and gently humped palm rest, shaded with the original shell's chart.
    shell = mouse.fmat[0]
    strip_faces(mouse)
    at = T(x, y, z)
    lathe(Patch(mouse, 0), at @ Matrix.Diagonal((.032, .052, .018, 1)), [
        (0, .22), (.82, .22), (.96, .40), (1, .72), (.96, 1.1), (.83, 1.47),
        (.6, 1.72), (.32, 1.87), (0, 1.91)], shell, 20)
    trim = Patch(mouse, 0, (.65, .7, .08, .08))
    ball(trim, at @ T(0, .018, .032), .0045, .011, .004, 'steel', 10, 6)
    tube(trim, xf(at, [(0, .027, .0315), (0, .04, .0275), (0, .049, .020)]), .001, 'steel', 5)


def books(props):
    # A box used to enclose the pages completely. Give each book a rounded spine with gilt bands.
    for f, material in enumerate(props.fmat.copy()):
        if not material.startswith('book_') or len(props.faces[f]) != 4:
            continue
        pts = [Vector(props.verts[i]) for i in props.faces[f]]
        dx, dz = pts[1] - pts[0], pts[3] - pts[0]
        if dx.x < .20 or dz.z < .036:
            continue
        at, w, h = frame(pts[::-1])
        spine = Patch(props, props.fchart[f], (.04, .08, .92, .84))
        # The stack's fore edges are cream paper with a line of cover above and below.
        box(spine, at @ T(.005, -.001, 0), w - .015, .0025, h - .010, 'paper', 'y')
        rod = at @ T(-w/2, .002, 0, ry=90) @ Matrix.Diagonal((1, .5, 1, 1))
        cyl(spine, rod, .0185, w * .24, material, 12, bottom=True)
        for pos in (.015, .024):
            cyl(spine, rod @ T(z=pos), .019, .003, 'brass', 12)


def props_and_lamps(parts):
    cup = parts['do_mug']
    x, y, z = cup.origin
    # Rolled lip, slim painted pinstripes, foot ring and a proper join to the handle.
    glaze = Patch(cup, 0, (0, .72, 1, .25))
    band = cup.fmat[cup.fmat.index('coffee') + 1]
    lathe(glaze, T(x, y, z), [(.042, .094), (.042, .096), (.040, .097), (.038, .096), (.038, .094)], cup.fmat[0], 28)
    for height in (.024, .053):
        lathe(glaze, T(x, y, z + height), [(.0426, 0), (.0426, .002)], band, 24)
    lathe(glaze, T(x, y, z), [(.034, 0), (.038, .002), (.038, .005)], band, 22)
    for height in (.025, .075):
        ball(glaze, T(x + .041, y - .004, z + height), .007, .008, .009, cup.fmat[0], 10, 6)

    for k in range(6):
        pen = parts['do_pens_' + str(k)]
        ring = pen.faces[-1]
        top = sum((Vector(pen.verts[i]) for i in ring), Vector()) / len(ring)
        axis = Vector(pen.verts[pen.faces[0][3]]) - Vector(pen.verts[pen.faces[0][0]])
        at = Matrix.Translation(top) @ axis.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        p = Patch(pen, 0, (0, .8, 1, .18))
        if k % 2:
            cyl(p, at @ T(z=-.025), .006, .026, 'iron', 8)
            cyl(p, at @ T(z=-.025), .0062, .004, 'brass', 8)
        else:
            cyl(p, at, .0052, .014, 'wood_light', 7, r_top=.0015)
            cyl(p, at @ T(z=.014), .0015, .004, 'iron', 7, r_top=.0002)

    if 'do_lantern' in parts:
        logs = parts['firewood']
        for i, name in enumerate(logs.fmat):
            if name == 'log_end':
                w, h = logs.charts[logs.fchart[i]][:2]
                logs.fuv0[i] = [(u / w, v / h) for u, v in logs.fuv0[i]]
        # Give each whorl of the little fir a scalloped silhouette.
        fir = parts['do_fir']
        x, y, z = fir.origin
        clay = patch(fir, 'terracotta', (0, .72, 1, .24))
        lathe(clay, T(x, y, z), [(.059, .087), (.064, .094), (.064, .100),
                                  (.061, .103), (.056, .100)], 'terracotta', 24)
        # More angular samples let the tips turn down independently of the valleys between them.
        levels = list(dict.fromkeys(fir.fchart[fir.fmat.index('conifer'):]))
        strip_faces(fir, fir.fmat.index('conifer'))
        for k, (radius, height, tall) in enumerate(((.085, .14, .13), (.068, .22, .12),
                                                   (.048, .30, .11), (.028, .37, .09))):
            ring = len(fir.verts)
            lathe(Patch(fir, levels[2*k]), T(x, y, z+height),
                  [(radius, 0), (radius*.77, tall*.19), (radius*.46, tall*.45), (0, tall)],
                  'conifer', 24, cap_bottom='conifer')
            for i in range(ring, len(fir.verts)):
                px, py, pz = fir.verts[i]
                dx, dy = px - x, py - y
                factor = min(1, (dx * dx + dy * dy) / (radius * radius))
                wave = cos(6 * atan2(dy, dx) + k * pi/2) * factor
                fir.verts[i] = (px + .13 * wave * dx, py + .13 * wave * dy, pz - .011 * wave)
        part = parts['do_lantern']
        x, y, z = part.origin
        metal = Patch(part, 0, (.6, .4, .3, .5))
        for side in (-1, 1):
            tube(metal, [(x+side*.060, y, z+.20), (x+side*.058, y, z+.169),
                         (x+side*.045, y, z+.163)], .003, 'lantern', 6)
            ball(metal, T(x+side*.051, y, z+.164), .008, .009, .008, 'brass', 8, 6)
            tube(metal, [(x+side*.033, y-.032, z+.035), (x-side*.033, y-.032, z+.155)], .002, 'brass', 5)
        for dz in (.027, .154):
            cyl(metal, T(x, y, z+dz), .056, .006, 'brass', 22)
    if 'do_lamp' in parts:
        part = parts['do_lamp']
        aim = Vector(FX['lamp']['dir'])
        shade = Matrix.Translation(Vector(FX['lamp']['pos']) - aim * .10) @ aim.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        metal = patch(part, 'brass')
        lathe(metal, shade, [(.082, .12), (.088, .128), (.088, .132), (.084, .133)], 'brass', 32)
        lathe(metal, shade, [(.035, .015), (.0365, .022)], 'brass', 24)
        lathe(metal, shade, [(.019, -.037), (.025, -.036), (.029, -.030), (.030, -.023)], 'lamp_green', 24,
              cap_bottom='lamp_green')
        # The swivel pin and the shade's eight pressed vents.
        pin = shade @ T(z=-.049)
        cyl(metal, pin, .010, .014, 'brass', 14, bottom=True, r_top=.008)
        for i in range(8):
            vent = shade @ T(rz=i*45)
            tube(metal, xf(vent, [(.030, 0, -.017), (.033, 0, .005)]), .002, 'iron', 5)

        cactus = parts['do_cactus']
        at = T(*cactus.origin)
        clay = patch(cactus, 'terracotta', (0, .77, 1, .23))
        lathe(clay, at, [(.043, .049), (.048, .052), (.048, .060), (.045, .063), (.041, .060)],
              'terracotta', 20)
        # Stem ribs and a little flower above the pot.
        green = patch(cactus, 'cactus', (.62, .55, .18, .40))
        for i in range(5):
            rib = at @ T(rz=180 + i * 36)
            arc = [(.028*cos(t*.24), 0, .105+.055*sin(t*.24)) for t in range(-3, 6)]
            tube(green, xf(rib, arc), .0017, 'cactus', 4)
            petal = at @ T(rz=i*72) @ T(.008, 0, .161, ry=56)
            ball(green, petal, .005, .006, .010, 'pin_red', 6, 4)
        ball(green, at @ T(z=.163), .006, .006, .006, 'pin_gold', 8, 4)
    if 'do_boat' in parts:
        boat = parts['do_boat']
        at = T(*boat.origin)
        light = patch(boat, 'sail', (.12, .12, .14, .14))
        hull = boat.fmat.index('navy')
        hull_chart = boat.fchart[hull]
        strip_faces(boat, hull, boat.fmat.index('wood_light', hull))
        ball(Patch(boat, hull_chart), at @ T(z=.066), .19, .046, .038, 'navy', 28, 10)
        # Stays tied off at the bow and stern and a painted waterline along the hull.
        for side in (-1, 1):
            tube(light, xf(at, [(.012, -.004, .476), (side*.159, -.024, .094)]), .0018, 'wood_dark', 5)
        hull_arc = [(.173*cos(i*pi/16), -.042*sin(i*pi/16), .052) for i in range(17)]
        tube(light, xf(at, hull_arc), .0027, 'coral', 5)
        box(light, at @ T(.015, 0, .121), .315, .009, .007, 'wood_dark')
        for x in (-.11, -.055, 0, .055, .11):
            cyl(light, at @ T(x, -.035, .071, rx=90), .009, .012, 'brass', 10)
            cyl(light, at @ T(x, -.047, .071, rx=90), .006, .001, 'iron', 10)
        uv = [(0, 0), (1, .5), (0, 1)]
        light.face(xf(at, [(.012, 0, .47), (-.079, 0, .49), (.012, 0, .51)]), 'coral', uv, (1, 1), uv)
        # The wainscot rail protruded through the clipboard. Recess it against the wall.
        wall = parts['room']
        for i, (x, y, z) in enumerate(wall.verts):
            if abs(y + .024) < .0001 and .97 < z < 1.02 and x > .80:
                wall.verts[i] = (x, -.010, z)
        # The old intersection also left an unlit stripe in every hour's atlas. Sample just the
        # clear portion of the clipboard's vertical charts, including its two narrow sides.
        clip = parts['hs_habits']
        page = clip.fchart[clip.fmat.index('label_habits')]
        pw, ph = clip.charts[page][:2]
        for i, chart in enumerate(clip.fchart):
            w, h = clip.charts[chart][:2]
            if h > .45:
                # The board beneath the page is in its shadow. Use the same lit chart for both.
                clip.fchart[i] = page
                clip.fuv1[i] = [(pw * u / w, ph * (.27 + .73 * v / h)) for u, v in clip.fuv1[i]]


def refine():
    parts = {part.name: part for part in PARTS}
    stationery(parts)
    ideas(parts['hs_ideas'])
    clock(parts['hs_schedule'])
    workstation(parts)
    books(parts['props'])
    props_and_lamps(parts)
    timber(parts)
