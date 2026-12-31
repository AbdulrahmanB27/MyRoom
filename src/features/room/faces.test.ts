import { describe, expect, it } from 'vitest'
import { faceInk, quadTransform, restQuad, type RoomFace } from './faces'

describe('3D surface ink for previews and editing', () => {
  it.each(['day', 'dusk', 'night'] as const)('keeps dark ink on paper and light ink on the monitor at %s', (phase) => {
    expect(faceInk({}, phase, false)).toBe('dark')
    expect(faceInk({}, phase, true)).toBe('light')
    expect(faceInk(undefined, phase, false)).toBe('dark') // clock panel
  })

  it('uses measurements on uploaded surfaces, including a light monitor', () => {
    expect(faceInk({ dark: [] }, 'night', true)).toBe('dark')
    expect(faceInk({ dark: ['night'] }, 'night', false)).toBe('light')
    expect(faceInk({ dark: ['night'] }, 'day', false)).toBe('dark')
  })
})

/** Where a CSS `matrix3d(...)` puts a point of the box (as a browser would: divide by w). */
function apply(transform: string, x: number, y: number): [number, number] {
  if (transform.startsWith('matrix(')) {
    const [a, b, c, d, e, f] = transform.slice('matrix('.length, -1).split(',').map(Number)
    return [a * x + c * y + e, b * x + d * y + f]
  }
  const m = transform.slice('matrix3d('.length, -1).split(',').map(Number)
  const w = m[3] * x + m[7] * y + m[15]
  return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w]
}

describe('a box laid onto four points of the picture', () => {
  it('puts each corner of the box on its point, in perspective', () => {
    // A sheet leaning away: narrower at the top, as the pad on its stand is seen.
    const quad = [120, 80, 300, 90, 330, 400, 100, 380]
    const transform = quadTransform(200, 260, quad)
    expect(transform).toBeDefined()
    const corners: [number, number][] = [[0, 0], [200, 0], [200, 260], [0, 260]]
    corners.forEach(([x, y], index) => {
      const [px, py] = apply(transform!, x, y)
      expect(px).toBeCloseTo(quad[index * 2], 4)
      expect(py).toBeCloseTo(quad[index * 2 + 1], 4)
    })
    // Its middle lands inside the quad, not at the corners' average: that is the perspective.
    const [mx, my] = apply(transform!, 100, 130)
    expect(mx).toBeGreaterThan(100)
    expect(mx).toBeLessThan(330)
    expect(my).toBeGreaterThan(80)
    expect(my).toBeLessThan(400)
  })

  it('is a plain move and scale for a box seen square on', () => {
    const transform = quadTransform(100, 50, [10, 20, 210, 20, 210, 120, 10, 120])!
    expect(apply(transform, 50, 25)).toEqual([110, 70])
    expect(apply(transform, 100, 50)).toEqual([210, 120])
    // No perspective in it: a plain 2D matrix, which every browser draws text under.
    expect(transform.startsWith('matrix(')).toBe(true)
  })

  it('lays a face flat where perspective breaks text (Firefox): the nearest 2D transform', () => {
    const quad = [120, 80, 300, 90, 330, 400, 100, 380]
    const transform = quadTransform(200, 260, quad, true)!
    expect(transform.startsWith('matrix(')).toBe(true)
    // Each corner off by the same quarter of how far the quad is from a parallelogram, and the middle exact.
    const [mx, my] = apply(transform, 100, 130)
    expect(mx).toBeCloseTo((120 + 300 + 330 + 100) / 4, 4)
    expect(my).toBeCloseTo((80 + 90 + 400 + 380) / 4, 4)
    const [x0, y0] = apply(transform, 0, 0)
    expect(Math.hypot(x0 - 120, y0 - 80)).toBeCloseTo(Math.hypot(120 - 300 + 330 - 100, 80 - 90 + 400 - 380) / 4, 4)
  })

  it('has no place for a face seen edge-on or folded over', () => {
    expect(quadTransform(100, 100, [0, 0, 100, 0, 200, 0, 300, 0])).toBeUndefined()
    // Two corners swapped: a bow tie.
    expect(quadTransform(100, 100, [0, 0, 100, 0, 0, 100, 100, 100])).toBeUndefined()
  })

  it("reads a face's corners off the picture at the size it is drawn", () => {
    const face: RoomFace = { w: 100, h: 50, quad: [[10, 20], [30, 20], [30, 40], [10, 40]] }
    expect(restQuad(face, 1920, 1080)).toEqual([192, 216, 576, 216, 576, 432, 192, 432])
  })
})
