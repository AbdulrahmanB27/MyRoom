"""Export detail for the sleeping cat. Its simple shapes still receive the Cycles bake."""
from math import cos, pi, sin, sqrt

from mathutils import Matrix, Vector
from mathutils.geometry import interpolate_bezier

from kit import Patch, PARTS, T, ball, lathe, mat, tube, xf


def stripe(patch, material, rows):
    """A tapered strip of fur following the skin. Rows are pairs of points, one per edge."""
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        uv = [(i, 0), (i + 1, 0), (i + 1, 1), (i, 1)]
        patch.face([a[0], b[0], b[1], a[1]], material, uv, (len(rows) - 1, 1), uv)


def refine_cat():
    parts = {part.name: part for part in PARTS}
    if 'cat' not in parts:
        return
    body, head, tail = parts['cat'], parts['cat_head'], parts['cat_tail']
    x, y, z = body.origin
    # Keep the three interactive pivots, part order and all the original chart rectangles.
    for part in (body, head, tail):
        part.verts, part.faces, part.fmat, part.fuv0, part.fchart, part.fuv1, part.fsmooth = [], [], [], [], [], [], []

    ginger = 'cat'
    cinnamon = mat('cat_stripe', '#984323')
    cream = mat('cat_cream', '#fff0cf')
    cocoa = mat('cat_eyes', '#361c22')
    rose = mat('cat_ear', '#ee9181')

    # The five stripes follow the baked arcs, tapering and curling at different heights on the flank.
    ball(Patch(body, 0, (0, .012, 1, .976)), T(x, y, z + .075), .19, .125, .082, ginger, 32, 16)
    for i in range(5):
        rows = []
        for j in range(13):
            t = j / 12
            a = .47 + (2.55 - .35 * (i % 2)) * t
            width = .001 + (.012 - .002 * (i % 2)) * sin(pi * t) ** .55
            centre = -.06 + i * .05 - .012 * t ** 10
            row = []
            for dx in (centre - width, centre + width):
                r = sqrt(1 - (dx / .19) ** 2)
                row.append((x + dx, y + (.125 * r + .001) * cos(a), z + .075 + (.082 * r + .001) * sin(a)))
            rows.append(row)
        stripe(Patch(body, i + 1, (0, .3, 1, .4)), cinnamon, rows)

    # Turn toward the desk's centre, chin nestled between two paws. The visible cheek of the
    # proxy is lit evenly, clear of the shadows of its little ears and muzzle.
    yaw = -21 if x > 0 else 17
    at = T(x - .158, y - .063, z + .075, rz=yaw, rx=-9, ry=5)
    rx, ry, rz = .083, .069, .064
    ball(Patch(head, 0, (.52, 0, .25, .69)), at, rx, ry, rz, ginger, 28, 16)
    face = Patch(head, 0, (.62, .45, .14, .23))
    muzzle = Patch(head, 3, (.41, .04, .29, .62))

    def skin(u, v):
        return u, -ry * sqrt(1 - (u / rx) ** 2 - (v / rz) ** 2) - .001, v

    for s in (-1, 1):
        paw = T(x - .158, y - .063, z + .021, rz=yaw) @ T(s * .037, -.03, rx=9)
        ball(Patch(body, 0, (.64, .21, .21, .43)), paw, .034, .056, .021, cream, 16, 8)
        for dx in (-.009, .009):
            crease = [(dx, -.05, -.006), (dx, -.055, 0), (dx, -.052, .007), (dx, -.045, .011)]
            tube(Patch(body, 0, (.66, .33, .1, .1)), xf(paw, crease), .0013, cinnamon, 4)
        ear = at @ T(s * .046, -.011, .033, ry=21 * s) @ Matrix.Diagonal((1, .59, 1, 1))
        outer = Patch(head, 1 if s < 0 else 2, (0, .35, 1, .65))
        lathe(outer, ear, [(.033, 0), (.025, .024), (.009, .052), (.005, .056), (0, .057)], ginger, 12)
        lathe(face, ear @ T(0, -.012, .006), [(.021, 0), (.014, .024), (0, .046)], rose, 10)
        # Closed lids and cream whisker pads.
        lid = [skin(s * (.03 + .015 * t), .005 + .006 * t * t) for t in (-1, -.5, 0, .5, 1)]
        tube(face, xf(at, lid), .0035, cocoa)
        ball(muzzle, at @ T(s * .013, -.061, -.015), .022, .017, .016, cream, 14, 8)
        for h in (0, .012):
            whisker = [(s * .026, -.07, -.023 + h), (s * .057, -.063, -.024 + h), (s * .09, -.061, -.033 + 1.7 * h)]
            tube(face, xf(at, whisker), .0012, cream, 4)
    ball(face, at @ T(0, -.078, -.007), .009, .005, .006, cocoa, 10, 6)
    for s in (-1, 0, 1):
        rows = []
        for j in range(9):
            t = j / 8
            a = -.14 + (1.32 - .13 * abs(s)) * t
            u = s * (.017 + .006 * t)
            width = (.007 - .006 * t) * (1.2 if s == 0 else 1)
            row = []
            for dx in (u - width, u + width):
                r = sqrt(1 - (dx / rx) ** 2)
                row.append((dx, -(ry * r + .001) * sin(a), (rz * r + .001) * cos(a)))
            rows.append(xf(at, row))
        stripe(face, cinnamon, rows)

    # One continuous sweep from the original hinge, with a rounded white tip.
    curve = [(.17, .01, .03), (.23, -.15, .02), (.062, -.161, .022), (-.076, -.138, .023)]
    path = interpolate_bezier(*xf(T(x, y, z), curve), 21)
    sides = 10
    tube(Patch(tail, 0), path, .023, ginger, sides)
    for i, uv in enumerate(tail.fuv1):
        t = uv[0][0] / tail.charts[0][0]
        if t > .87:
            tail.fmat[i] = cream
        elif (t * 5) % 1 < .4:
            tail.fmat[i] = cinnamon
    # Continue the last ring into a hemisphere. Carry its lighting over to the tip.
    end = path[-1]
    axis = (end - path[-2]).normalized() * .023
    w, h = tail.charts[0][:2]
    for quad, uv in zip(tail.faces[-sides:], tail.fuv1[-sides:]):
        base = [Vector(tail.verts[k]) - end for k in (quad[3], quad[2])]
        v0, v1 = uv[3][1], uv[2][1]
        points, coords = [tail.verts[quad[3]], tail.verts[quad[2]]], [uv[3], uv[2]]
        for a in (pi / 6, pi / 3):
            next_points = [end + radial * cos(a) + axis * sin(a) for radial in base]
            next_coords = [(w, .4 * h + (v - .4 * h) * cos(a)) for v in (v0, v1)]
            tex = coords + next_coords[::-1]
            tail.face(points + next_points[::-1], cream, tex, 0, tex, True)
            points, coords = next_points, next_coords
        tex = coords + [(w, .4 * h)]
        tail.face(points + [end + axis], cream, tex, 0, tex, True)
