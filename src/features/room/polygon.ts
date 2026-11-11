import type { Quad, QuadPoint, RoomHotspot } from './roomConfig'

/**
 * Geometry for shaped hotspots: outlines of three or more points, in
 * percent of the room area. A hotspot's x/y/w/h always hold its outline's
 * bounding box — the clock, the overlays' origins and clear mode's tiles
 * read the box — and these helpers keep that contract cheap.
 */

export type Box = Pick<RoomHotspot, 'x' | 'y' | 'w' | 'h'>

/** The fewest points a shape keeps. */
export const MIN_POINTS = 3

/** An older room's four corners (TL, TR, BR, BL) as an outline. */
export function quadToPoints(quad: Quad): QuadPoint[] {
  return quad.map((point) => ({ x: point.x, y: point.y }))
}

/**
 * A hotspot's own shape: its points, an older room's corners, or none for
 * a plain rectangle — fitted to its box. The box has the last word: a
 * version that knew no shapes moved or resized the hotspot by its box
 * alone and kept the points it didn't understand, which would otherwise
 * be drawn off where the hotspot now is.
 */
export function shapeOf(hotspot: RoomHotspot): QuadPoint[] | undefined {
  const points =
    hotspot.points && hotspot.points.length >= MIN_POINTS
      ? hotspot.points
      : hotspot.quad
        ? quadToPoints(hotspot.quad)
        : undefined
  if (!points) return undefined
  const bounds = boundsOf(points)
  return sameBox(bounds, hotspot) ? points : scalePoints(points, bounds, hotspot)
}

/** Two boxes alike, within rounding. */
function sameBox(a: Box, b: Box): boolean {
  const near = (p: number, q: number) => Math.abs(p - q) < 0.01
  return near(a.x, b.x) && near(a.y, b.y) && near(a.w, b.w) && near(a.h, b.h)
}

/** A box's corners, clockwise from the top left. */
export function rectPoints(box: Box): QuadPoint[] {
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.w, y: box.y },
    { x: box.x + box.w, y: box.y + box.h },
    { x: box.x, y: box.y + box.h },
  ]
}

/** The outline a hotspot draws: its shape, or its rectangle's corners. */
export function outlineOf(hotspot: RoomHotspot): QuadPoint[] {
  return shapeOf(hotspot) ?? rectPoints(hotspot)
}

export function boundsOf(points: QuadPoint[]): Box {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/**
 * The hotspot with this outline: the points written, an older room's quad
 * dropped (points supersede it), the box following.
 */
export function withShape(hotspot: RoomHotspot, points: QuadPoint[]): RoomHotspot {
  return { ...hotspot, quad: undefined, points, ...boundsOf(points) }
}

/** Back to a plain rectangle: the shape's bounding box. */
export function asRectangle(hotspot: RoomHotspot): RoomHotspot {
  return { ...hotspot, quad: undefined, points: undefined }
}

/** The middle of edge `edge`: from point `edge` to the next, the last edge closing the shape. */
export function edgeMidpoint(points: QuadPoint[], edge: number): QuadPoint {
  const from = points[edge]
  const to = points[(edge + 1) % points.length]
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
}

/** A new point on edge `edge` (its middle unless given), placed after point `edge`. */
export function insertPoint(points: QuadPoint[], edge: number, point = edgeMidpoint(points, edge)): QuadPoint[] {
  return [...points.slice(0, edge + 1), point, ...points.slice(edge + 1)]
}

/** The outline without point `index` — unless that would leave fewer than three. */
export function removePoint(points: QuadPoint[], index: number): QuadPoint[] {
  return points.length <= MIN_POINTS ? points : points.filter((_, at) => at !== index)
}

export function translatePoints(points: QuadPoint[], dx: number, dy: number): QuadPoint[] {
  return points.map((point) => ({ x: point.x + dx, y: point.y + dy }))
}

/** The points stretched with their box from `from` to `to`. */
export function scalePoints(points: QuadPoint[], from: Box, to: Box): QuadPoint[] {
  const sx = to.w / (from.w || 1)
  const sy = to.h / (from.h || 1)
  return points.map((point) => ({ x: to.x + (point.x - from.x) * sx, y: to.y + (point.y - from.y) * sy }))
}

/** The points as percent of a box (0–100): the space a hotspot's own element renders in. */
export function withinBox(points: QuadPoint[], box: Box): QuadPoint[] {
  const w = box.w || 1
  const h = box.h || 1
  return points.map((point) => ({ x: ((point.x - box.x) / w) * 100, y: ((point.y - box.y) / h) * 100 }))
}

/** CSS clip-path for points already relative to the element (withinBox). */
export function clipPathOf(points: QuadPoint[]): string {
  return `polygon(${points.map((point) => `${point.x}% ${point.y}%`).join(', ')})`
}

/** SVG polygon points for a 0–100 viewBox. */
export function svgPointsOf(points: QuadPoint[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(' ')
}
