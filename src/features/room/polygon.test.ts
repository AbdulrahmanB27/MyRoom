import { describe, expect, it } from 'vitest'
import {
  asRectangle,
  boundsOf,
  insertPoint,
  outlineOf,
  quadToPoints,
  rectPoints,
  removePoint,
  scalePoints,
  shapeOf,
  withinBox,
  withShape,
} from './polygon'
import type { Quad, RoomHotspot } from './roomConfig'

const rect: RoomHotspot = { id: 'a', target: 'ideas', x: 10, y: 20, w: 30, h: 40 }
const triangle = [
  { x: 10, y: 60 },
  { x: 25, y: 20 },
  { x: 40, y: 60 },
]

describe('shaped hotspots', () => {
  it('boxes an outline', () => {
    expect(boundsOf(triangle)).toEqual({ x: 10, y: 20, w: 30, h: 40 })
    expect(boundsOf(rectPoints(rect))).toEqual({ x: 10, y: 20, w: 30, h: 40 })
  })

  it("reads an older room's four corners as a four-point outline", () => {
    const quad: Quad = [
      { x: 1, y: 2 },
      { x: 9, y: 1 },
      { x: 10, y: 8 },
      { x: 2, y: 9 },
    ]
    expect(quadToPoints(quad)).toEqual(quad)
    expect(shapeOf({ ...rect, ...boundsOf(quad), quad })).toEqual(quad)
    expect(shapeOf({ ...rect, quad, points: triangle })).toEqual(triangle)
  })

  it('fits the shape to its box, which an older version moved or resized alone', () => {
    // Moved 5 right and 10 down by its box; the points stayed behind.
    expect(shapeOf({ ...rect, x: 15, y: 30, points: triangle })).toEqual([
      { x: 15, y: 70 },
      { x: 30, y: 30 },
      { x: 45, y: 70 },
    ])
    // Resized to half its width.
    expect(shapeOf({ ...rect, w: 15, points: triangle })).toEqual([
      { x: 10, y: 60 },
      { x: 17.5, y: 20 },
      { x: 25, y: 60 },
    ])
  })

  it('draws a plain rectangle by its corners, with no shape of its own', () => {
    expect(shapeOf(rect)).toBeUndefined()
    expect(outlineOf(rect)).toEqual(rectPoints(rect))
  })

  it('adds a point in the middle of an edge, the last edge closing the shape', () => {
    expect(insertPoint(triangle, 0)).toEqual([triangle[0], { x: 17.5, y: 40 }, triangle[1], triangle[2]])
    expect(insertPoint(triangle, 2)).toEqual([...triangle, { x: 25, y: 60 }])
    expect(insertPoint(triangle, 1, { x: 1, y: 1 })).toEqual([triangle[0], triangle[1], { x: 1, y: 1 }, triangle[2]])
  })

  it('removes a point, never leaving fewer than three', () => {
    const square = rectPoints(rect)
    expect(removePoint(square, 1)).toEqual([square[0], square[2], square[3]])
    expect(removePoint(triangle, 0)).toBe(triangle)
  })

  it('writes points, drops the older corners and keeps the box on the outline', () => {
    const quad = rectPoints(rect) as Quad
    const shaped = withShape({ ...rect, quad }, triangle)
    expect(shaped.points).toEqual(triangle)
    expect(shaped.quad).toBeUndefined()
    expect(shaped).toMatchObject({ x: 10, y: 20, w: 30, h: 40 })
    expect(asRectangle(shaped)).toMatchObject({ x: 10, y: 20, w: 30, h: 40, points: undefined, quad: undefined })
  })

  it('stretches an outline with its box, and places it inside the box', () => {
    const to = { x: 0, y: 0, w: 60, h: 20 }
    expect(scalePoints(triangle, boundsOf(triangle), to)).toEqual([
      { x: 0, y: 20 },
      { x: 30, y: 0 },
      { x: 60, y: 20 },
    ])
    expect(withinBox(triangle, boundsOf(triangle))).toEqual([
      { x: 0, y: 100 },
      { x: 50, y: 0 },
      { x: 100, y: 100 },
    ])
  })
})
