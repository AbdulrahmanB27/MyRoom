/**
 * Faces: the flat sheets and screens a 3D room's objects show their
 * modules on — the calendar's page, the monitor's screen, the pad on its
 * stand. From across the room a face carries the module's widget; opened,
 * the camera comes up to it and the module itself is laid on it
 * (docs/NAVIGATION_MODEL.md → "Study Loft 3D"). The page's own elements
 * are drawn there, so this is the one piece of geometry both sides share:
 * a box laid onto four points of the picture.
 */

import type { DayPhase } from '@/core/theme/daylight'

/** A point of the picture: percent across and down. */
export type FacePoint = [x: number, y: number]

/** A face as the camera at rest sees it. */
export interface RoomFace {
  /**
   * The hours at which the surface is dark where the face lies, so what
   * is written on it is written in light. Measured for a model someone
   * uploaded (scene3d/modelCheck.ts), whose surfaces and light are its
   * own; a preset's faces leave it out: paper takes ink, a screen glows.
   */
  dark?: DayPhase[]
  /** The size its content is laid out at, CSS px: its width on a 1920-wide picture, so type is true to size there. */
  w: number
  h: number
  /** Too small for a widget (the label on a box): only how many of its things the module has is written on it. */
  count?: true
  /** Its corners on the picture: top left, top right, bottom right, bottom left. */
  quad: [FacePoint, FacePoint, FacePoint, FacePoint]
}

/** Use the 3D surface's lighting for both its widget and its editable view. */
export function faceInk(face: Pick<RoomFace, 'dark'> | undefined, phase: DayPhase, screen: boolean): 'light' | 'dark' {
  return (face?.dark ? face.dark.includes(phase) : screen) ? 'light' : 'dark'
}

export interface FaceMaterial {
  ink: 'light' | 'dark'
  phase: DayPhase
  custom: boolean
}

/**
 * Gecko (Firefox) draws text in pieces under any transform that has
 * perspective in it — stems and whole letters missing, however small the
 * perspective, whether or not the element is a layer of its own
 * (tasks/lessons.md, 2026-11-16). A plain 2D transform it draws
 * perfectly. So there a face is always laid flat: the 2D transform
 * nearest to the true one, which for a sheet seen from across the room
 * is within a pixel or two at its corners.
 */
const FLAT_ONLY = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('-moz-appearance', 'none')

/** How far (px) a corner may sit from its true place before perspective is worth having, where it works. */
const FLAT_ENOUGH = 0.4

const text = (value: number) => (Math.abs(value) < 1e-9 ? '0' : value.toPrecision(9))

/**
 * The CSS transform (for `transform-origin: 0 0`) that lays a `w`×`h` box
 * onto four points — x0, y0, … clockwise from its top left, in the px of
 * the box's own offset parent. In perspective where the points call for
 * it; as a plain 2D transform where they hardly do, or `flat` says so
 * (the least-squares fit: each corner off by a quarter of how far the
 * quad is from a parallelogram). Undefined for points no box can lie on
 * (a face seen edge-on, or folded).
 */
export function quadTransform(w: number, h: number, q: ArrayLike<number>, flat = FLAT_ONLY): string | undefined {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q as unknown as number[]
  // How far the quad is from a parallelogram: none of it, and the mapping has no perspective.
  const dx3 = x0 - x1 + x2 - x3
  const dy3 = y0 - y1 + y2 - y3
  // The unit square onto the quad (Heckbert's projective mapping).
  const dx1 = x1 - x2
  const dx2 = x3 - x2
  const dy1 = y1 - y2
  const dy2 = y3 - y2
  const det = dx1 * dy2 - dx2 * dy1
  if (!(Math.abs(det) > 1e-6)) return undefined
  const g = (dx3 * dy2 - dx2 * dy3) / det
  const k = (dx1 * dy3 - dx3 * dy1) / det
  // A corner at or beyond the horizon of the mapping: nothing to draw.
  if (!(1 + g > 0.01 && 1 + k > 0.01 && 1 + g + k > 0.01)) return undefined

  if (flat || Math.hypot(dx3, dy3) / 4 <= FLAT_ENOUGH) {
    // Opposite edges averaged; the box's middle on the quad's.
    const ax = (x1 - x0 + x2 - x3) / (2 * w)
    const ay = (y1 - y0 + y2 - y3) / (2 * w)
    const bx = (x3 - x0 + x2 - x1) / (2 * h)
    const by = (y3 - y0 + y2 - y1) / (2 * h)
    if (!(Math.abs(ax * by - bx * ay) > 1e-9)) return undefined
    const tx = (x0 + x1 + x2 + x3) / 4 - (ax * w + bx * h) / 2
    const ty = (y0 + y1 + y2 + y3) / 4 - (ay * w + by * h) / 2
    return `matrix(${text(ax)},${text(ay)},${text(bx)},${text(by)},${text(tx)},${text(ty)})`
  }

  const a = (x1 - x0 + g * x1) / w
  const b = (y1 - y0 + g * y1) / w
  const c = (x3 - x0 + k * x3) / h
  const d = (y3 - y0 + k * y3) / h
  return `matrix3d(${text(a)},${text(b)},0,${text(g / w)},${text(c)},${text(d)},0,${text(k / h)},0,0,1,0,${text(x0)},${text(y0)},0,1)`
}

/** A face's corners at rest, in the px of a picture drawn `width`×`height`. */
export function restQuad(face: RoomFace, width: number, height: number): number[] {
  return face.quad.flatMap(([x, y]) => [(x / 100) * width, (y / 100) * height])
}
