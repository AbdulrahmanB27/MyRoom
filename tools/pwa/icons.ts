import { deflateSync } from 'node:zlib'

/**
 * A module's app icon: its lucide icon in the surface colour on its accent
 * colour, full-bleed like MyRoom's own (public/icons/icon.svg), so one
 * picture serves a launcher that shows it whole and one that masks it — the
 * drawing stays inside the middle 80% a mask keeps.
 *
 * The PNG is drawn here rather than by a rasteriser the build would have to
 * install: a lucide icon is strokes only — round caps, round joins — and a
 * round stroke is exactly the points within half its width of the line, so
 * the distance to the line is all there is to compute.
 */

/** The side of a lucide icon's own box. */
const BOX = 24
/** How much of the app icon the lucide box takes. */
const GLYPH = 0.5
/** lucide's stroke, in its own units. */
const STROKE = 2

type Point = [number, number]
type Segment = [Point, Point]

/** The app icon as an SVG. `drawing` is the markup inside the lucide icon's <svg>. */
export function appIconSvg(drawing: string, accent: string, ink: string, size = 512): string {
  const scale = (size * GLYPH) / BOX
  const offset = (size * (1 - GLYPH)) / 2
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">`,
    `<rect width="${size}" height="${size}" fill="${accent}"/>`,
    `<g transform="translate(${offset} ${offset}) scale(${round(scale)})" fill="none" stroke="${ink}" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">${drawing}</g>`,
    `</svg>`,
  ].join('')
}

/** The same picture as a PNG, `size` pixels a side. */
export function appIconPng(drawing: string, accent: string, ink: string, size: number): Uint8Array {
  const scale = (size * GLYPH) / BOX
  const offset = (size * (1 - GLYPH)) / 2
  const radius = (STROKE / 2) * scale
  const segments = outline(drawing).map(
    ([a, b]): Segment => [
      [offset + a[0] * scale, offset + a[1] * scale],
      [offset + b[0] * scale, offset + b[1] * scale],
    ],
  )

  // Each pixel's distance to the nearest line; a segment only reaches the pixels around it.
  const distance = new Float32Array(size * size).fill(Infinity)
  const reach = radius + 1
  for (const [[ax, ay], [bx, by]] of segments) {
    const dx = bx - ax
    const dy = by - ay
    const length2 = dx * dx + dy * dy
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach))
    const x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx) + reach))
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - reach))
    const y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by) + reach))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - ax
        const py = y + 0.5 - ay
        const along = length2 === 0 ? 0 : Math.min(1, Math.max(0, (px * dx + py * dy) / length2))
        const d = Math.hypot(px - along * dx, py - along * dy)
        if (d < distance[y * size + x]) distance[y * size + x] = d
      }
    }
  }

  const back = rgb(accent)
  const front = rgb(ink)
  const pixels = new Uint8Array(size * size * 3)
  for (let i = 0; i < distance.length; i++) {
    // One pixel of falloff across the stroke's edge.
    const cover = Math.min(1, Math.max(0, radius + 0.5 - distance[i]))
    for (let channel = 0; channel < 3; channel++) {
      pixels[i * 3 + channel] = Math.round(back[channel] + (front[channel] - back[channel]) * cover)
    }
  }
  return encodePng(pixels, size, size)
}

/** `#rgb` or `#rrggbb` as three bytes. */
export function rgb(colour: string): [number, number, number] {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim())?.[1]
  if (!hex) throw new Error(`"${colour}" is not a hex colour`)
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex
  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [number, number, number]
}

/** An opaque RGB picture as a PNG file. `pixels` is three bytes a pixel, row by row. */
export function encodePng(pixels: Uint8Array, width: number, height: number): Uint8Array {
  const rows = new Uint8Array((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) {
    // Each row starts with its filter: 0, none.
    rows.set(pixels.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1)
  }
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header[8] = 8 // bits a channel
  header[9] = 2 // colour type: RGB
  return concat([
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ])
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = concat([new TextEncoder().encode(type), data])
  const framed = new Uint8Array(body.length + 8)
  const view = new DataView(framed.buffer)
  view.setUint32(0, data.length)
  framed.set(body, 4)
  view.setUint32(body.length + 4, crc32(body))
  return framed
}

function concat(parts: Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  let at = 0
  for (const part of parts) {
    whole.set(part, at)
    at += part.length
  }
  return whole
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const round = (value: number) => Math.round(value * 1000) / 1000

// ---- the drawing as line segments -----------------------------------------

const SHAPE = /<(path|circle|ellipse|line|rect|polyline|polygon)\b([^>]*?)\/?>(?:<\/\1>)?/g

/**
 * Every line of a lucide drawing, curves flattened, in the icon's own units.
 * Throws on markup it does not draw, so an icon is never drawn wrong quietly.
 */
export function outline(drawing: string): Segment[] {
  const segments: Segment[] = []
  const trace = (points: Point[], closed = false) => {
    for (let i = 1; i < points.length; i++) segments.push([points[i - 1], points[i]])
    if (closed && points.length > 1) segments.push([points[points.length - 1], points[0]])
  }
  const rest = drawing.replace(SHAPE, (_, tag: string, attributes: string) => {
    const attribute = Object.fromEntries([...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]))
    const n = (name: string, fallback = 0) => (attribute[name] === undefined ? fallback : Number(attribute[name]))
    switch (tag) {
      case 'path':
        for (const subpath of flattenPath(attribute.d ?? '')) trace(subpath.points, subpath.closed)
        break
      case 'line':
        trace([
          [n('x1'), n('y1')],
          [n('x2'), n('y2')],
        ])
        break
      case 'circle':
        trace(ellipse(n('cx'), n('cy'), n('r'), n('r')), true)
        break
      case 'ellipse':
        trace(ellipse(n('cx'), n('cy'), n('rx'), n('ry')), true)
        break
      case 'rect': {
        const rx = Math.min(n('rx', n('ry')), n('width') / 2)
        const ry = Math.min(n('ry', n('rx')), n('height') / 2)
        trace(roundedRect(n('x'), n('y'), n('width'), n('height'), rx, ry), true)
        break
      }
      default: {
        const numbers = (attribute.points ?? '').match(NUMBER)?.map(Number) ?? []
        const points: Point[] = []
        for (let i = 0; i + 1 < numbers.length; i += 2) points.push([numbers[i], numbers[i + 1]])
        trace(points, tag === 'polygon')
      }
    }
    return ''
  })
  if (rest.trim() !== '') throw new Error(`an app icon cannot be drawn from: ${rest.trim().slice(0, 80)}`)
  return segments
}

const NUMBER = /[+-]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?/gi
const ARC_STEP = Math.PI / 24
const CURVE_STEPS = 20

function ellipse(cx: number, cy: number, rx: number, ry: number): Point[] {
  const steps = Math.round((Math.PI * 2) / ARC_STEP)
  return Array.from({ length: steps }, (_, i): Point => {
    const angle = (i / steps) * Math.PI * 2
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]
  })
}

function roundedRect(x: number, y: number, width: number, height: number, rx: number, ry: number): Point[] {
  if (rx <= 0 || ry <= 0) {
    return [
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ]
  }
  // Clockwise from the top edge, a quarter turn at each corner.
  const corners: [number, number, number][] = [
    [x + width - rx, y + ry, -Math.PI / 2],
    [x + width - rx, y + height - ry, 0],
    [x + rx, y + height - ry, Math.PI / 2],
    [x + rx, y + ry, Math.PI],
  ]
  const steps = Math.round(Math.PI / 2 / ARC_STEP)
  return corners.flatMap(([cx, cy, from]) =>
    Array.from({ length: steps + 1 }, (_, i): Point => {
      const angle = from + (i / steps) * (Math.PI / 2)
      return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]
    }),
  )
}

/** An SVG path's subpaths as points. Every command of the path grammar is read. */
function flattenPath(d: string): { points: Point[]; closed: boolean }[] {
  const subpaths: { points: Point[]; closed: boolean }[] = []
  let at = 0
  const skip = () => {
    while (at < d.length && /[\s,]/.test(d[at])) at++
  }
  const number = (): number => {
    skip()
    NUMBER.lastIndex = at
    const match = NUMBER.exec(d)
    if (!match || match.index !== at) throw new Error(`cannot read the path "${d}" at ${at}`)
    at = NUMBER.lastIndex
    return Number(match[0])
  }
  // An arc's two flags are single digits, and may be written with nothing between them.
  const flag = (): boolean => {
    skip()
    const digit = d[at++]
    if (digit !== '0' && digit !== '1') throw new Error(`cannot read the path "${d}" at ${at - 1}`)
    return digit === '1'
  }
  let current: Point = [0, 0]
  let start: Point = [0, 0]
  let points: Point[] | undefined
  /** The last curve's second control point, for the smooth commands that mirror it. */
  let control: Point | undefined
  let command = ''
  const to = (point: Point) => {
    if (!points) {
      points = [current]
      subpaths.push({ points, closed: false })
    }
    points.push(point)
    current = point
  }
  const curve = (pointAt: (t: number) => Point) => {
    for (let step = 1; step <= CURVE_STEPS; step++) to(pointAt(step / CURVE_STEPS))
  }

  for (skip(); at < d.length; skip()) {
    if (/[a-z]/i.test(d[at])) command = d[at++]
    else if (command === '') throw new Error(`cannot read the path "${d}"`)
    const relative = command === command.toLowerCase()
    const point = (): Point => {
      const x = number()
      const y = number()
      return relative ? [current[0] + x, current[1] + y] : [x, y]
    }
    const from = current
    const kind = command.toUpperCase()
    switch (kind) {
      case 'M':
        current = point()
        start = current
        points = undefined
        control = undefined
        // Further pairs after a move are lines.
        command = relative ? 'l' : 'L'
        break
      case 'L':
        to(point())
        control = undefined
        break
      case 'H': {
        const x = number()
        to([relative ? current[0] + x : x, current[1]])
        control = undefined
        break
      }
      case 'V': {
        const y = number()
        to([current[0], relative ? current[1] + y : y])
        control = undefined
        break
      }
      case 'C':
      case 'S': {
        const c1 = kind === 'C' ? point() : mirror(control, from)
        const c2 = point()
        const end = point()
        curve((t) => bezier(t, [from, c1, c2, end]))
        control = c2
        break
      }
      case 'Q':
      case 'T': {
        const c = kind === 'Q' ? point() : mirror(control, from)
        const end = point()
        curve((t) => bezier(t, [from, c, end]))
        control = c
        break
      }
      case 'A': {
        const rx = number()
        const ry = number()
        const turn = (number() * Math.PI) / 180
        const large = flag()
        const sweep = flag()
        for (const next of arc(from, rx, ry, turn, large, sweep, point())) to(next)
        control = undefined
        break
      }
      case 'Z':
        if (points) subpaths[subpaths.length - 1].closed = true
        current = start
        points = undefined
        control = undefined
        // Nothing may follow a close but another command.
        command = ''
        break
      default:
        throw new Error(`cannot read the path "${d}": ${command}`)
    }
  }
  return subpaths
}

const mirror = (control: Point | undefined, about: Point): Point =>
  control ? [2 * about[0] - control[0], 2 * about[1] - control[1]] : about

/** A point on a quadratic (three points) or cubic (four) curve. */
function bezier(t: number, points: Point[]): Point {
  let level = points
  while (level.length > 1) {
    level = level.slice(1).map((point, i): Point => [
      level[i][0] + (point[0] - level[i][0]) * t,
      level[i][1] + (point[1] - level[i][1]) * t,
    ])
  }
  return level[0]
}

/** An SVG arc's points after its start (SVG 1.1, appendix F.6.5: endpoints to centre). */
function arc(from: Point, rx: number, ry: number, turn: number, large: boolean, sweep: boolean, end: Point): Point[] {
  if (rx === 0 || ry === 0 || (from[0] === end[0] && from[1] === end[1])) return [end]
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const hx = (from[0] - end[0]) / 2
  const hy = (from[1] - end[1]) / 2
  const x1 = cos * hx + sin * hy
  const y1 = -sin * hx + cos * hy
  // Radii too small to span the two points are scaled up until they do.
  const stretch = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (stretch > 1) {
    rx *= Math.sqrt(stretch)
    ry *= Math.sqrt(stretch)
  }
  const over = rx * rx * y1 * y1 + ry * ry * x1 * x1
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - over) / over))
  const cx1 = (factor * rx * y1) / ry
  const cy1 = (-factor * ry * x1) / rx
  const cx = cos * cx1 - sin * cy1 + (from[0] + end[0]) / 2
  const cy = sin * cx1 + cos * cy1 + (from[1] + end[1]) / 2
  const start = Math.atan2((y1 - cy1) / ry, (x1 - cx1) / rx)
  let span = Math.atan2((-y1 - cy1) / ry, (-x1 - cx1) / rx) - start
  if (!sweep && span > 0) span -= Math.PI * 2
  if (sweep && span < 0) span += Math.PI * 2
  const steps = Math.max(2, Math.ceil(Math.abs(span) / ARC_STEP))
  const points = Array.from({ length: steps - 1 }, (_, i): Point => {
    const angle = start + (span * (i + 1)) / steps
    const x = rx * Math.cos(angle)
    const y = ry * Math.sin(angle)
    return [cx + cos * x - sin * y, cy + sin * x + cos * y]
  })
  // The last point is the one the path names, not one a rounding moved.
  return [...points, end]
}
