import type { Quad, RoomHotspot } from './roomConfig'

/**
 * Geometry for freeform (quadrilateral) hotspots. All coordinates are
 * percent of the room area; a hotspot's x/y/w/h must always equal its
 * quad's bounding box — these helpers keep that contract cheap.
 */

export function quadBounds(quad: Quad): Pick<RoomHotspot, 'x' | 'y' | 'w' | 'h'> {
  const xs = quad.map((point) => point.x)
  const ys = quad.map((point) => point.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** The rectangle's own corners — the starting quad when going freeform. */
export function rectQuad(rect: Pick<RoomHotspot, 'x' | 'y' | 'w' | 'h'>): Quad {
  return [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h },
  ]
}

/**
 * Corners as percentages of the hotspot's own bounding box (0–100) —
 * the space its positioned element renders in.
 */
export function quadWithinBounds(hotspot: RoomHotspot): { x: number; y: number }[] {
  const quad = hotspot.quad ?? rectQuad(hotspot)
  const w = hotspot.w || 1
  const h = hotspot.h || 1
  return quad.map((point) => ({
    x: ((point.x - hotspot.x) / w) * 100,
    y: ((point.y - hotspot.y) / h) * 100,
  }))
}

/** CSS clip-path for the quad, relative to the hotspot's element. */
export function quadClipPath(hotspot: RoomHotspot): string {
  return `polygon(${quadWithinBounds(hotspot)
    .map((point) => `${point.x}% ${point.y}%`)
    .join(', ')})`
}

/** SVG polygon points for a 0–100 viewBox over the hotspot's element. */
export function quadSvgPoints(hotspot: RoomHotspot): string {
  return quadWithinBounds(hotspot)
    .map((point) => `${point.x},${point.y}`)
    .join(' ')
}
