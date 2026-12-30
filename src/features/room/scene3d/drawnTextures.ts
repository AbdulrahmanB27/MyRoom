import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, type Texture } from 'three'
import type { DayPhase } from '@/core/theme/daylight'
import type { SceneryKind } from './windowView'

/**
 * The baked rooms' surfaces, drawn on canvases as a room asks for them:
 * the models carry no pictures, so brick, boards, plaster and every sheet
 * of paper stay sharp at any screen size — and the calendar can show
 * today. The baked lightmaps (scripts/room3d/build.py) shade whatever is
 * drawn here. A surface is drawn the first time a room uses it, so a
 * cabin never draws the loft's brick.
 *
 * The sheets the modules live on (the quote, the calendar, the pads and
 * cards) are stationery only — paper, rulings, a picture — because what
 * is written on them is the module's own widget, drawn by the page over
 * the sheet (RoomFaces).
 */

/** A small seeded random stream: the room looks the same every time. */
function stream(seed: number) {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void

function canvasOf(w: number, h: number, draw: Draw, scale = 1): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = w * scale
  canvas.height = h * scale
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.scale(scale, scale)
    draw(ctx, w, h)
  }
  return canvas
}

function textureOf(canvas: HTMLCanvasElement, tiled: boolean, anisotropy: number): CanvasTexture {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  // The model's UVs put v = 1 at the top of the picture.
  texture.flipY = false
  texture.anisotropy = anisotropy
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  if (tiled) texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

function hsl(h: number, s: number, l: number, a = 1): string {
  return `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}% / ${a})`
}

/** Fine grain over a whole canvas, so flat paint reads as a material. */
function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, count: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = rnd() < 0.5 ? `rgb(0 0 0 / ${alpha * rnd()})` : `rgb(255 240 220 / ${alpha * rnd()})`
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2)
  }
}

/** A line of handwriting nobody has to read. */
function scribble(ctx: CanvasRenderingContext2D, x: number, y: number, length: number, rnd: () => number, height = 5) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  let cursor = x
  while (cursor < x + length) {
    const step = 6 + rnd() * 10
    ctx.quadraticCurveTo(cursor + step / 2, y + (rnd() - 0.5) * height * 2, Math.min(cursor + step, x + length), y + (rnd() - 0.5) * 2)
    cursor += step
    if (rnd() < 0.16) {
      cursor += 8 + rnd() * 6
      ctx.moveTo(cursor, y)
    }
  }
  ctx.stroke()
}

// ---- tiled surfaces ----------------------------------------------------------

/** Running-bond brick, 3.6 m by 2.7 m to the tile. */
const brick: Draw = (ctx, w, h) => {
  const rnd = stream(11)
  const courses = 36
  const perCourse = 16
  const bh = h / courses
  const bw = w / perCourse
  const gap = Math.max(2, bh * 0.14)
  ctx.fillStyle = '#6a463a'
  ctx.fillRect(0, 0, w, h)
  for (let row = 0; row < courses; row++) {
    const offset = row % 2 ? bw / 2 : 0
    for (let col = -1; col < perCourse; col++) {
      const x = col * bw + offset
      const y = row * bh
      const tone = rnd()
      // Mostly one clay; now and then a brick fired darker or paler.
      const light = 35.5 + tone * 5 + (rnd() < 0.07 ? -5 : 0) + (rnd() < 0.05 ? 4 : 0)
      const fill = hsl(14 + rnd() * 5, 33 + tone * 6, light)
      const draw = (dx: number) => {
        ctx.fillStyle = fill
        ctx.fillRect(x + dx + gap / 2, y + gap / 2, bw - gap, bh - gap)
        // Lit along the top, shaded underneath: the wall's relief, drawn.
        ctx.fillStyle = 'rgb(255 214 180 / 0.07)'
        ctx.fillRect(x + dx + gap / 2, y + gap / 2, bw - gap, Math.max(1.5, bh * 0.07))
        ctx.fillStyle = 'rgb(30 12 8 / 0.13)'
        ctx.fillRect(x + dx + gap / 2, y + bh - gap / 2 - Math.max(1.5, bh * 0.08), bw - gap, Math.max(1.5, bh * 0.08))
      }
      draw(0)
      if (x + bw > w) draw(-w)
    }
  }
  speckle(ctx, w, h, rnd, 26000, 0.07)
}

/** A desk's top: long planks, the grain running with them — in the wood given (hue, saturation, lightness). */
const deskTop = (hue: number, saturation: number, lightness: number): Draw => (ctx, w, h) => {
  const rnd = stream(23)
  const planks = 4
  for (let p = 0; p < planks; p++) {
    const y = (p * h) / planks
    const light = lightness + rnd() * 5
    ctx.fillStyle = hsl(hue + rnd() * 3, saturation, light)
    ctx.fillRect(0, y, w, h / planks)
    for (let i = 0; i < 90; i++) {
      const gy = y + rnd() * (h / planks)
      ctx.strokeStyle = rnd() < 0.5 ? `rgb(60 30 12 / ${0.05 + rnd() * 0.09})` : `rgb(255 220 170 / ${0.03 + rnd() * 0.06})`
      ctx.lineWidth = 0.6 + rnd() * 1.6
      ctx.beginPath()
      // Continue the same fibres across adjacent UV tiles, including the slope at the seam.
      const fibre = Array.from({ length: 16 }, (_, x) => gy + Math.sin(x * Math.PI / 8 + i) * 2.5 + (rnd() - 0.5) * 1.5)
      ctx.moveTo(-w / 16, fibre[15])
      for (let x = 0; x <= 17; x++) ctx.lineTo((x * w) / 16, fibre[x % 16])
      ctx.stroke()
    }
    ctx.fillStyle = 'rgb(40 20 8 / 0.35)'
    ctx.fillRect(0, y, w, 1.5)
  }
}

/** Floorboards, running towards the camera, in the wood given. */
const floorBoards = (hue: number, saturation: number, lightness: number): Draw => (ctx, w, h) => {
  const rnd = stream(31)
  const boards = 8
  for (let b = 0; b < boards; b++) {
    const x = (b * w) / boards
    let y = -rnd() * h * 0.5
    while (y < h) {
      const length = h * (0.35 + rnd() * 0.4)
      ctx.fillStyle = hsl(hue + rnd() * 5, saturation, lightness + rnd() * 6)
      ctx.fillRect(x, y, w / boards, length)
      ctx.fillStyle = 'rgb(15 6 2 / 0.5)'
      ctx.fillRect(x, y, w / boards, 2)
      y += length
    }
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgb(20 8 2 / ${0.05 + rnd() * 0.08})`
      ctx.lineWidth = 0.6 + rnd()
      const gx = x + rnd() * (w / boards)
      ctx.beginPath()
      ctx.moveTo(gx, 0)
      ctx.lineTo(gx + (rnd() - 0.5) * 3, h)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgb(15 6 2 / 0.55)'
    ctx.fillRect(x, 0, 2, h)
  }
}

/** The rug: a border and a lattice of diamonds, one picture for the whole of it. */
const rug: Draw = (ctx, w, h) => {
  const rnd = stream(41)
  ctx.fillStyle = '#93503f'
  ctx.fillRect(0, 0, w, h)
  const band = h * 0.06
  ctx.strokeStyle = '#d9a26a'
  ctx.lineWidth = band * 0.18
  ctx.strokeRect(band, band, w - band * 2, h - band * 2)
  ctx.strokeStyle = '#6e3a44'
  ctx.lineWidth = band * 0.3
  ctx.strokeRect(band * 1.7, band * 1.7, w - band * 3.4, h - band * 3.4)
  const step = w / 14
  for (let row = 0; row * step * 0.9 < h - band * 5; row++) {
    for (let col = 0; col < 13; col++) {
      const cx = band * 2.6 + step * (col + (row % 2 ? 0.5 : 0)) + step * 0.2
      const cy = band * 3 + row * step * 0.9
      if (cx > w - band * 2.8) continue
      ctx.fillStyle = (row + col) % 3 === 0 ? '#d9a26a' : (row + col) % 3 === 1 ? '#6e3a44' : '#b9705a'
      ctx.beginPath()
      ctx.moveTo(cx, cy - step * 0.3)
      ctx.lineTo(cx + step * 0.22, cy)
      ctx.lineTo(cx, cy + step * 0.3)
      ctx.lineTo(cx - step * 0.22, cy)
      ctx.fill()
    }
  }
  speckle(ctx, w, h, rnd, 16000, 0.12)
}

/** A cabin's wall: pine boards laid along it, 3.2 m by 2.4 m to the tile, a knot here and there. */
const planks: Draw = (ctx, w, h) => {
  const rnd = stream(71)
  const boards = 16
  const bh = h / boards
  for (let b = 0; b < boards; b++) {
    const y = b * bh
    const light = 54 + rnd() * 7
    const hue = 30 + rnd() * 4
    ctx.fillStyle = hsl(hue, 39, light)
    ctx.fillRect(0, y, w, bh)
    // Where one board ends and the next begins.
    let x = rnd() * w
    for (let joint = 0; joint < 2; joint++) {
      ctx.fillStyle = 'rgb(60 30 10 / 0.4)'
      ctx.fillRect(x % w, y, 2, bh)
      x += w * (0.4 + rnd() * 0.3)
    }
    for (let i = 0; i < 46; i++) {
      const gy = y + rnd() * bh
      ctx.strokeStyle = rnd() < 0.55 ? `rgb(96 52 18 / ${0.05 + rnd() * 0.1})` : `rgb(255 226 170 / ${0.04 + rnd() * 0.07})`
      ctx.lineWidth = 0.6 + rnd() * 1.8
      ctx.beginPath()
      ctx.moveTo(0, gy)
      for (let gx = 0; gx <= w; gx += w / 20) ctx.lineTo(gx, gy + Math.sin(gx * 0.003 + i * 1.7) * 3 + (rnd() - 0.5) * 1.6)
      ctx.stroke()
    }
    if (rnd() < 0.4) {
      const kx = rnd() * w
      const ky = y + bh * (0.3 + rnd() * 0.4)
      const size = bh * (0.045 + rnd() * 0.05)
      for (let ring = 3; ring >= 0; ring--) {
        ctx.fillStyle = hsl(24, 44, 30 + ring * 7, 0.3 + (3 - ring) * 0.1)
        ctx.beginPath()
        ctx.ellipse(kx, ky, size * (1 + ring * 0.5) * 1.5, size * (1 + ring * 0.4), 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // The shadow in the joint under each board, and the light on its upper edge.
    ctx.fillStyle = 'rgb(46 22 8 / 0.55)'
    ctx.fillRect(0, y + bh - Math.max(2, bh * 0.045), w, Math.max(2, bh * 0.045))
    ctx.fillStyle = 'rgb(255 232 190 / 0.12)'
    ctx.fillRect(0, y, w, Math.max(1.5, bh * 0.03))
  }
  speckle(ctx, w, h, rnd, 9000, 0.05)
}

/** Painted plaster: nearly flat, a trowel's unevenness in it. 2 m to the tile. */
const plaster = (paint: string): Draw => (ctx, w, h) => {
  const rnd = stream(83)
  ctx.fillStyle = paint
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w
    const y = rnd() * h
    const r = w * (0.04 + rnd() * 0.1)
    const patch = ctx.createRadialGradient(x, y, 0, x, y, r)
    const tone = rnd() < 0.5 ? '255 255 250' : '90 110 120'
    patch.addColorStop(0, `rgb(${tone} / ${0.05 + rnd() * 0.05})`)
    patch.addColorStop(1, `rgb(${tone} / 0)`)
    ctx.fillStyle = patch
    // Drawn again across each edge it crosses, so the tile has no seam.
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) ctx.fillRect(x - r + dx, y - r + dy, r * 2, r * 2)
  }
  speckle(ctx, w, h, rnd, 9000, 0.03)
}

/** White-painted boards up to the sill's height, a groove between each: 0.8 m to the tile. */
const beadboard: Draw = (ctx, w, h) => {
  const rnd = stream(89)
  const boards = 8
  for (let b = 0; b < boards; b++) {
    const x = (b * w) / boards
    ctx.fillStyle = hsl(42 + rnd() * 4, 16, 89 + rnd() * 2.5)
    ctx.fillRect(x, 0, w / boards, h)
    ctx.fillStyle = 'rgb(60 70 80 / 0.3)'
    ctx.fillRect(x, 0, Math.max(2, w * 0.006), h)
    ctx.fillStyle = 'rgb(255 255 255 / 0.5)'
    ctx.fillRect(x + Math.max(2, w * 0.006), 0, Math.max(1.5, w * 0.004), h)
  }
  speckle(ctx, w, h, rnd, 3000, 0.04)
}

/** Linen stretched over a board: threads over and under. Half a metre to the tile. */
const linen: Draw = (ctx, w, h) => {
  const rnd = stream(97)
  ctx.fillStyle = '#d9cfbb'
  ctx.fillRect(0, 0, w, h)
  const step = w / 128
  for (let i = 0; i < 128; i++) {
    ctx.fillStyle = `rgb(${rnd() < 0.5 ? '255 250 235' : '120 100 70'} / ${0.06 + rnd() * 0.1})`
    ctx.fillRect(i * step, 0, step * 0.55, h)
    ctx.fillStyle = `rgb(${rnd() < 0.5 ? '255 250 235' : '120 100 70'} / ${0.06 + rnd() * 0.1})`
    ctx.fillRect(0, i * step, w, step * 0.55)
  }
}

const cork: Draw = (ctx, w, h) => {
  const rnd = stream(53)
  ctx.fillStyle = '#b98654'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = hsl(26 + rnd() * 10, 40 + rnd() * 15, 30 + rnd() * 36, 0.5)
    const size = 1 + rnd() * 4
    ctx.beginPath()
    ctx.ellipse(rnd() * w, rnd() * h, size, size * (0.5 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
}

// ---- paper -------------------------------------------------------------------

const INK = '#4a3a2c'
const PAPER = '#f1e6cf'

function paper(ctx: CanvasRenderingContext2D, w: number, h: number, colour = PAPER, seed = 61) {
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, w, h)
  speckle(ctx, w, h, stream(seed), (w * h) / 260, 0.035)
}

/** Faint rulings down a sheet, from `from` of its height, `step` apart. */
function rulings(ctx: CanvasRenderingContext2D, w: number, h: number, from: number, step: number, colour: string) {
  ctx.strokeStyle = colour
  ctx.lineWidth = Math.max(1.5, h * 0.0028)
  for (let y = h * from; y < h * 0.97; y += h * step) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }
}

/** The framed sheet: a thin border and a sprig in its corner. */
const quote: Draw = (ctx, w, h) => {
  paper(ctx, w, h, '#efe4cc')
  ctx.strokeStyle = 'rgb(74 58 44 / 0.22)'
  ctx.lineWidth = 2
  ctx.strokeRect(w * 0.06, h * 0.045, w * 0.88, h * 0.91)
  ctx.strokeStyle = '#4a8a58'
  ctx.lineWidth = Math.max(2, w * 0.008)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(w * 0.8, h * 0.925)
  ctx.quadraticCurveTo(w * 0.76, h * 0.87, w * 0.82, h * 0.83)
  ctx.stroke()
  ctx.fillStyle = '#c2573f'
  for (const [x, y, angle] of [[0.76, 0.899, 0.7], [0.835, 0.866, -0.35], [0.797, 0.818, -1.84]]) {
    ctx.fillStyle = '#657d59'
    ctx.beginPath()
    ctx.ellipse(x * w, y * h, w * 0.042, h * 0.009, angle, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#bd503b'
  for (const [x, y] of [[0.82, 0.826], [0.785, 0.858], [0.81, 0.885]]) {
    ctx.beginPath()
    ctx.arc(w * x, h * y, w * 0.014, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** The picture's share of the calendar's sheet: the page writes below it (build.py's `band`). */
const CALENDAR_BAND = 0.24

/**
 * The wall calendar: a picture of hills with the month and the day on it,
 * over the page the Calendar writes on — or, with no date (the preset's
 * still pictures), the picture alone.
 */
function calendar(now: Date | null): Draw {
  return (ctx, w, h) => {
    paper(ctx, w, h, '#f3ead8')
    const top = h * CALENDAR_BAND
    const sky = ctx.createLinearGradient(0, 0, 0, top)
    sky.addColorStop(0, '#6b4a8a')
    sky.addColorStop(0.6, '#c96a6a')
    sky.addColorStop(1, '#f0b070')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, top)
    ctx.fillStyle = '#f6d9a0'
    ctx.beginPath()
    ctx.arc(w * 0.6, top * 0.62, w * 0.055, 0, Math.PI * 2)
    ctx.fill()
    for (const [colour, base, peaks] of [
      ['#7a4a78', 0.62, [0.34, 0.3, 0.2, 0.7, 0.3, 1.0]],
      ['#4a2f58', 0.8, [0.1, 0.22, 0.3, 0.52, 0.16, 0.86]],
    ] as const) {
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.moveTo(0, top)
      ctx.lineTo(0, top * base)
      for (let i = 0; i < peaks.length; i += 2) ctx.lineTo(w * peaks[i + 1], top * (base - peaks[i]))
      ctx.lineTo(w, top)
      ctx.fill()
    }
    rulings(ctx, w, h, CALENDAR_BAND + 0.1, 0.066, 'rgb(169 71 90 / 0.1)')
    if (!now) return
    ctx.textBaseline = 'alphabetic'
    ctx.shadowColor = 'rgb(40 16 40 / 0.55)'
    ctx.shadowBlur = h * 0.012
    ctx.fillStyle = '#fff6e6'
    ctx.font = `700 ${h * 0.058}px Georgia, serif`
    ctx.textAlign = 'left'
    ctx.fillText(new Intl.DateTimeFormat(undefined, { month: 'long' }).format(now), w * 0.06, top - h * 0.03)
    ctx.font = `700 ${h * 0.115}px Georgia, serif`
    ctx.textAlign = 'right'
    ctx.fillText(String(now.getDate()), w * 0.94, top - h * 0.026)
    ctx.shadowBlur = 0
    ctx.shadowColor = 'transparent'
  }
}

/** The to-do pad: ruled, a red margin down its left. */
const tasks: Draw = (ctx, w, h) => {
  paper(ctx, w, h, '#f6f1e3')
  rulings(ctx, w, h, 0.115, 0.0585, 'rgb(63 111 168 / 0.2)')
  ctx.fillStyle = 'rgb(200 90 80 / 0.42)'
  ctx.fillRect(w * 0.072, 0, Math.max(2, w * 0.005), h)
}

/** The habit sheet: graph paper, a sprout at its head. */
const habits: Draw = (ctx, w, h) => {
  paper(ctx, w, h, '#f1f4e8')
  ctx.strokeStyle = 'rgb(65 132 90 / 0.14)'
  ctx.lineWidth = 1.5
  const step = w / 14
  ctx.beginPath()
  for (let x = step; x < w; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
  }
  for (let y = step; y < h; y += step) {
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
  }
  ctx.stroke()
  ctx.strokeStyle = '#3f8a5a'
  ctx.lineWidth = Math.max(3, w * 0.011)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(w * 0.87, h * 0.105)
  ctx.lineTo(w * 0.87, h * 0.06)
  ctx.stroke()
  ctx.fillStyle = '#4a9a66'
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(w * (0.87 + side * 0.032), h * 0.058, w * 0.036, w * 0.018, side * -0.5, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** The goals' card on the cork board: an index card, its red rule under the heading. */
const goal: Draw = (ctx, w, h) => {
  paper(ctx, w, h, '#f5ecd6')
  rulings(ctx, w, h, 0.245, 0.068, 'rgb(74 58 44 / 0.1)')
  ctx.fillStyle = 'rgb(194 87 63 / 0.55)'
  ctx.fillRect(0, h * 0.16, w, Math.max(2, h * 0.005))
}

const clockFace: Draw = (ctx, w) => {
  ctx.fillStyle = '#f2ecdf'
  ctx.fillRect(0, 0, w, w)
  const c = w / 2
  const shade = ctx.createRadialGradient(c, c, w * 0.2, c, c, w * 0.5)
  shade.addColorStop(0, 'rgb(0 0 0 / 0)')
  shade.addColorStop(1, 'rgb(60 40 20 / 0.16)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, w)
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#b79767'
  for (const r of [0.445, 0.452, 0.333]) {
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(c, c, w * r, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2
    const major = i % 5 === 0
    ctx.strokeStyle = major ? INK : 'rgb(74 58 44 / 0.45)'
    ctx.lineWidth = major ? w * 0.014 : w * 0.006
    ctx.beginPath()
    ctx.moveTo(c + Math.sin(a) * w * (major ? 0.36 : 0.385), c - Math.cos(a) * w * (major ? 0.36 : 0.385))
    ctx.lineTo(c + Math.sin(a) * w * 0.41, c - Math.cos(a) * w * 0.41)
    ctx.stroke()
  }
  ctx.fillStyle = INK
  ctx.font = `600 ${w * 0.085}px Georgia, serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [label, x, y] of [['12', 0, -1], ['3', 1, 0], ['6', 0, 1], ['9', -1, 0]] as const) {
    ctx.fillText(label, c + x * w * 0.285, c + y * w * 0.285 + w * 0.006)
  }
}

function photo(sky: [string, string], hill: string, flag: boolean): Draw {
  return (ctx, w, h) => {
    ctx.fillStyle = '#f6f0e2'
    ctx.fillRect(0, 0, w, h)
    const x = w * 0.08
    const y = h * 0.07
    const pw = w * 0.84
    const ph = h * 0.68
    const gradient = ctx.createLinearGradient(0, y, 0, y + ph)
    gradient.addColorStop(0, sky[0])
    gradient.addColorStop(1, sky[1])
    ctx.fillStyle = gradient
    ctx.fillRect(x, y, pw, ph)
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, pw, ph)
    ctx.clip()
    ctx.fillStyle = '#f8e2a8'
    ctx.beginPath()
    ctx.arc(x + pw * 0.3, y + ph * 0.34, pw * 0.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = hill
    ctx.beginPath()
    ctx.moveTo(x, y + ph)
    ctx.lineTo(x + pw * 0.28, y + ph * 0.6)
    ctx.lineTo(x + pw * 0.45, y + ph * 0.78)
    ctx.lineTo(x + pw * 0.7, y + ph * 0.3)
    ctx.lineTo(x + pw, y + ph * 0.72)
    ctx.lineTo(x + pw, y + ph)
    ctx.fill()
    if (flag) {
      ctx.fillStyle = '#fff6e6'
      ctx.beginPath()
      ctx.moveTo(x + pw * 0.7, y + ph * 0.3)
      ctx.lineTo(x + pw * 0.62, y + ph * 0.46)
      ctx.lineTo(x + pw * 0.78, y + ph * 0.44)
      ctx.fill()
      ctx.strokeStyle = '#4a3a2c'
      ctx.lineWidth = Math.max(2, w * 0.012)
      ctx.beginPath()
      ctx.moveTo(x + pw * 0.7, y + ph * 0.3)
      ctx.lineTo(x + pw * 0.7, y + ph * 0.12)
      ctx.stroke()
      ctx.fillStyle = '#c2573f'
      ctx.beginPath()
      ctx.moveTo(x + pw * 0.7, y + ph * 0.12)
      ctx.lineTo(x + pw * 0.84, y + ph * 0.17)
      ctx.lineTo(x + pw * 0.7, y + ph * 0.22)
      ctx.fill()
    }
    ctx.restore()
  }
}

const note: Draw = (ctx, w, h) => {
  const rnd = stream(113)
  paper(ctx, w, h)
  ctx.strokeStyle = 'rgb(194 87 63 / 0.5)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, h * 0.24)
  ctx.lineTo(w, h * 0.24)
  ctx.stroke()
  ctx.strokeStyle = INK
  ctx.lineWidth = Math.max(2, h * 0.03)
  ctx.lineCap = 'round'
  for (let i = 0; i < 3; i++) scribble(ctx, w * 0.1, h * (0.42 + i * 0.2), w * (0.5 + rnd() * 0.3), rnd, 4)
}

/** A single contact patch under a keycap, repeated by the model including the wider keys. */
const keyWell: Draw = (ctx, w, h) => {
  ctx.fillStyle = '#302e38'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = '#09081552'
    ctx.fillRect(i + 1, i, w - 2 * i - 2, h - 2 * i)
  }
}

/** The folders share a strip of paper. The tucked ends fall into shade behind the filing box. */
const filing: Draw = (ctx, w, h) => {
  note(ctx, w / 3, h)
  ctx.fillStyle = '#f0cf7a'
  ctx.fillRect(w / 3, 0, w / 3, h)
  ctx.fillStyle = '#b9a2e0'
  ctx.fillRect((w * 2) / 3, 0, w / 3, h)
  const shadow = ctx.createLinearGradient(0, h / 4, 0, h)
  shadow.addColorStop(0, '#39213e00')
  shadow.addColorStop(0.55, '#39213e36')
  shadow.addColorStop(1, '#39213ec0')
  ctx.fillStyle = shadow
  ctx.fillRect(0, 0, w, h)
}

/** Woven cane with interlocking strands. Its scale is shared by the basket and the pendant. */
const cane: Draw = (ctx, w, h) => {
  const n = 22
  const unit = w / n
  ctx.fillStyle = '#775137'
  ctx.fillRect(0, 0, w, h)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      ctx.save()
      ctx.translate((x + 0.5) * unit, (y + 0.5) * unit)
      if ((x + y) % 2) ctx.rotate(Math.PI / 2)
      const strand = ctx.createLinearGradient(-unit / 2, 0, unit / 2, 0)
      strand.addColorStop(0, '#99704a')
      strand.addColorStop(0.55, '#d4b079')
      strand.addColorStop(1, '#a17a4e')
      ctx.fillStyle = strand
      ctx.fillRect(-unit / 2, -unit * 0.42, unit, unit * 0.84)
      ctx.restore()
    }
  }
}

/** Cut timber ends in the cabin. */
const growthRings: Draw = (ctx, w, h) => {
  ctx.fillStyle = '#d3a577'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgb(116 65 30 / 0.40)'
  for (let i = 1; i < 13; i++) {
    ctx.lineWidth = 1.5 + Math.cos(i)
    ctx.beginPath()
    const r = i * w / 22
    ctx.ellipse(w * 0.48, h * 0.48, r, r * 0.88, i * 0.09, 0, Math.PI * 2)
    ctx.stroke()
  }
  speckle(ctx, w, h, stream(31), 1000, 0.12)
}

/** An illustrated desktop for each view, with the left side in shade under the live clock. */
const screen = (kind: SceneryKind, phase: DayPhase): Draw => (ctx, w, h) => {
  const [zenith, horizon, sun, far, near] = {
    day: ['#1c4164', '#83d4d3', '#fff8cf', '#467990', '#203d55'],
    dusk: ['#302757', '#fa9b73', '#ffdf9b', '#804c6d', '#322950'],
    night: ['#0c1735', '#485b91', '#e5edff', '#2a3560', '#111c39'],
  }[phase]
  const wash = ctx.createLinearGradient(0, 0, 0, h * 0.74)
  wash.addColorStop(0, zenith)
  wash.addColorStop(1, horizon)
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, w, h)
  const sx = w * 0.74
  const sy = h * (phase === 'dusk' ? 0.55 : 0.41)
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, h * 0.56)
  glow.addColorStop(0, sun + '88')
  glow.addColorStop(1, sun + '00')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = sun
  ctx.beginPath()
  ctx.arc(sx, sy, h * 0.083, 0, Math.PI * 2)
  ctx.fill()
  const sky = stream(58)
  for (let i = 0; i < (phase === 'night' ? 120 : 10); i++) {
    const x = sky() * w
    const y = sky() * h * 0.61
    const r = 0.6 + sky() ** 2 * 1.8
    ctx.fillStyle = phase === 'night' ? '#dfe3ff99' : '#fff5dd42'
    ctx.beginPath()
    ctx.ellipse(x, y, phase === 'night' ? r : r * 31, r, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const rnd = stream(19)
  function triangle(x: number, y: number, left: number, right: number, base: number, colour: string) {
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(left, base)
    ctx.lineTo(right, base)
    ctx.fill()
  }
  // This canvas is always drawn at 1024 × 600. Terrain stays fixed through changes in the light.
  if (kind === 'city') {
    for (const [base, colour] of [[364, far], [438, near]] as const) {
      for (let x = -8; x < w;) {
        const width = 35 + rnd() * 54
        const top = base + rnd() * 98 - Math.abs(x - sx) * 0.12
        ctx.fillStyle = colour
        ctx.fillRect(x, top, width + 1, h - top)
        if (rnd() < 0.32) ctx.fillRect(x + width * 0.25, top - 16, width * 0.5, 17)
        ctx.fillStyle = phase === 'day' ? '#beded999' : '#ffde9abf'
        for (let y = top + 12; y < h; y += 19) {
          for (let dx = 9; dx < width - 7; dx += 15) if (rnd() < 0.22) ctx.fillRect(x + dx, y, 6, 9)
        }
        x += width
      }
    }
    ctx.fillStyle = near
    ctx.fillRect(874, 309, 48, 141)
    ctx.fillRect(883, 290, 30, 20)
    ctx.fillRect(896, 243, 4, 48)
    ctx.fillStyle = sun
    ctx.fillRect(895, 240, 6, 6)
  } else if (kind === 'forest') {
    for (const [x, y] of [[300, 248], [561, 201], [979, 260]]) {
      triangle(x, y, x - 420, x + 380, h, far)
      triangle(x, y, x - 66, x + 60, y + 63, sun + 'b0')
      triangle(x, y + 40, x - 52, x + 60, y + 65, far)
    }
    for (let x = -20; x < w + 55; x += 38) {
      const top = 465 - (x - sx) ** 2 * 0.0005 - rnd() * 108
      for (let tier = 0; tier < 3; tier++) {
        const half = 26 + tier * 21
        triangle(x, top + tier * 49, x - half, x + half, top + tier * 68 + 96, near)
      }
      ctx.fillStyle = near
      ctx.fillRect(x - 40, top + 191, 80, h)
    }
  } else {
    ctx.fillStyle = far
    ctx.fillRect(0, 403, w, 197)
    ctx.fillStyle = sun + '9f'
    for (let i = 0; i < 35; i++) {
      const y = rnd() * 150
      ctx.fillRect(sx + (rnd() - 0.5) * (125 - y * 0.42) - 25, 410 + y, 10 + rnd() * 52, 3)
    }
    triangle(36, 307, -450, 462, 439, near)
    triangle(1024, 350, 805, 1230, 429, near)
    triangle(627, 342, 624, 565, 468, sun)
    triangle(637, 362, 635, 683, 468, sun + 'c0')
    triangle(621, 499, 558, 693, 475, near)
  }
  const shade = ctx.createLinearGradient(w * 0.21, 0, w * 0.7, 0)
  shade.addColorStop(0, '#0b1736a8')
  shade.addColorStop(1, '#0b173600')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, h)
}

/** A soft round dot: glows, dust, flames. */
const glow: Draw = (ctx, w) => {
  const gradient = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
  gradient.addColorStop(0, 'rgb(255 255 255 / 1)')
  gradient.addColorStop(0.25, 'rgb(255 255 255 / 0.5)')
  gradient.addColorStop(0.6, 'rgb(255 255 255 / 0.12)')
  gradient.addColorStop(1, 'rgb(255 255 255 / 0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, w)
}

/**
 * A skyline: silhouettes in the alpha channel, their windows in the red
 * one, so the page can light them by the hour.
 */
function skyline(seed: number, floors: [number, number], widths: [number, number], windowSize: number, tower: boolean): Draw {
  return (ctx, w, h) => {
    const rnd = stream(seed)
    ctx.clearRect(0, 0, w, h)
    let x = -rnd() * 40
    let placedTower = !tower
    while (x < w) {
      const bw = widths[0] + rnd() * (widths[1] - widths[0])
      const bh = h * (floors[0] + rnd() * (floors[1] - floors[0]))
      const top = h - bh
      ctx.fillStyle = '#000'
      ctx.fillRect(x, top, bw, bh)
      const kind = rnd()
      if (kind < 0.25) ctx.fillRect(x + bw * 0.2, top - bh * 0.12, bw * 0.6, bh * 0.12)
      else if (kind < 0.4) ctx.fillRect(x + bw * 0.45, top - h * 0.1, Math.max(2, bw * 0.03), h * 0.1)
      else if (kind < 0.5) {
        ctx.beginPath()
        ctx.moveTo(x, top)
        ctx.lineTo(x + bw / 2, top - bw * 0.3)
        ctx.lineTo(x + bw, top)
        ctx.fill()
      }
      if (!placedTower && x > w * 0.34) {
        // The water tower every loft looks out on.
        placedTower = true
        const tx = x + bw * 0.5
        const tw = Math.min(bw * 0.5, h * 0.2)
        ctx.fillRect(tx - tw / 2, top - tw * 1.5, tw, tw * 0.85)
        ctx.beginPath()
        ctx.moveTo(tx - tw * 0.6, top - tw * 1.5)
        ctx.lineTo(tx, top - tw * 1.95)
        ctx.lineTo(tx + tw * 0.6, top - tw * 1.5)
        ctx.fill()
        for (const leg of [-0.42, 0, 0.42]) ctx.fillRect(tx + tw * leg - 2, top - tw * 0.7, 4, tw * 0.7)
      }
      // Windows: how bright in the red channel, how cool (a screen, a strip light) in the green.
      const gap = windowSize * 2.3
      const lit = 0.16 + rnd() * 0.3
      for (let wy = top + gap * 0.8; wy < h - gap; wy += gap * 1.35) {
        for (let wx = x + gap * 0.7; wx < x + bw - gap * 0.9; wx += gap) {
          if (rnd() > lit) continue
          ctx.fillStyle = `rgb(${Math.round(120 + rnd() * 135)} ${rnd() < 0.18 ? 255 : Math.round(rnd() * 70)} 0)`
          ctx.fillRect(wx, wy, windowSize, windowSize * 1.4)
        }
      }
      x += bw + (rnd() < 0.3 ? rnd() * 18 : 0)
    }
  }
}

// A layer of scenery is one picture read channel by channel (windowView.ts): its shape in alpha, what is
// lit in red, what is deep (foliage, shadow) in green alone, what is always pale (snow, sails) in blue.
const SHAPE = '#000'
const LIT = 'rgb(255 0 0)'
const DEEP = 'rgb(0 255 0)'
const PALE = 'rgb(0 0 255)'

/** A pine: tiers of boughs widening down a trunk, from its tip at (x, top) to the ground at `base`. Snow lies on each tier. */
function pine(ctx: CanvasRenderingContext2D, x: number, top: number, base: number, width: number, rnd: () => number, snow: number) {
  const tiers = Math.max(3, Math.round((base - top) / (width * 0.42)))
  const tall = base - top
  ctx.fillStyle = SHAPE
  ctx.fillRect(x - width * 0.045, top + tall * 0.5, width * 0.09, tall * 0.5)
  for (let t = 0; t < tiers; t++) {
    const y0 = top + (tall * 0.86 * t) / tiers
    const y1 = top + (tall * 0.86 * (t + 1.5)) / tiers
    const half = (width / 2) * (0.25 + (0.75 * (t + 1)) / tiers) * (0.92 + rnd() * 0.16)
    ctx.fillStyle = SHAPE
    ctx.beginPath()
    ctx.moveTo(x, y0)
    ctx.lineTo(x + half, y1)
    ctx.lineTo(x + half * 0.55, y1 - (y1 - y0) * 0.12)
    ctx.lineTo(x - half * 0.55, y1 - (y1 - y0) * 0.12)
    ctx.lineTo(x - half, y1)
    ctx.fill()
    if (snow <= 0) continue
    // Snow on the boughs' upper side: a sliver down each edge from the tip.
    ctx.fillStyle = PALE
    for (const side of [-1, 1]) {
      ctx.globalAlpha = snow * (0.55 + rnd() * 0.45)
      ctx.beginPath()
      ctx.moveTo(x, y0)
      ctx.lineTo(x + side * half * 0.82, y0 + (y1 - y0) * 0.8)
      ctx.lineTo(x + side * half * 0.5, y0 + (y1 - y0) * 0.74)
      ctx.lineTo(x + side * half * 0.1, y0 + (y1 - y0) * 0.3)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
}

/** A ridge line across the picture: heights (0 at the bottom, 1 at the top) every `step` of its width, jagged by `rough`. */
function ridge(w: number, rnd: () => number, peaks: [number, number][], rough: number): [number, number][] {
  const points: [number, number][] = []
  for (let i = 0; i < peaks.length - 1; i++) {
    const [x0, y0] = peaks[i]
    const [x1, y1] = peaks[i + 1]
    const parts = Math.max(2, Math.round((x1 - x0) * 60))
    for (let k = 0; k < parts; k++) {
      const t = k / parts
      points.push([(x0 + (x1 - x0) * t) * w, y0 + (y1 - y0) * t + (k === 0 ? 0 : (rnd() - 0.5) * rough)])
    }
  }
  points.push([peaks[peaks.length - 1][0] * w, peaks[peaks.length - 1][1]])
  return points
}

function fillUnder(ctx: CanvasRenderingContext2D, w: number, h: number, line: [number, number][], style: string) {
  ctx.fillStyle = style
  ctx.beginPath()
  ctx.moveTo(0, h)
  for (const [x, y] of line) ctx.lineTo(x, h * (1 - y))
  ctx.lineTo(w, h)
  ctx.fill()
}

/** Far off: a range of peaks, snow down to a ragged line on each. */
const mountains: Draw = (ctx, w, h) => {
  const rnd = stream(211)
  ctx.clearRect(0, 0, w, h)
  const peaks: [number, number][] = [
    [0, 0.42], [0.06, 0.6], [0.11, 0.48], [0.18, 0.7], [0.24, 0.52], [0.31, 0.66], [0.36, 0.56], [0.43, 0.82], [0.5, 0.6],
    [0.56, 0.74], [0.62, 0.55], [0.69, 0.68], [0.75, 0.5], [0.82, 0.72], [0.88, 0.5], [0.94, 0.62], [1, 0.44],
  ]
  const line = ridge(w, rnd, peaks, 0.035)
  fillUnder(ctx, w, h, line, SHAPE)
  // Snow: from the ridge down to a line that follows it lower, deepest under the high peaks.
  ctx.fillStyle = PALE
  ctx.beginPath()
  ctx.moveTo(line[0][0], h * (1 - line[0][1]))
  for (const [x, y] of line) ctx.lineTo(x, h * (1 - y))
  for (let i = line.length - 1; i >= 0; i--) {
    const [x, y] = line[i]
    const depth = Math.max(0, y - 0.5) * 0.62 + (rnd() - 0.5) * 0.05
    ctx.lineTo(x, h * (1 - (y - Math.max(0, depth))))
  }
  ctx.fill()
  // The shaded side of each peak, under its snow.
  ctx.globalAlpha = 0.6
  ctx.fillStyle = DEEP
  for (let i = 1; i < peaks.length - 1; i += 2) {
    const [px, py] = peaks[i]
    const [nx, ny] = peaks[i + 1]
    ctx.beginPath()
    ctx.moveTo(px * w, h * (1 - py))
    ctx.lineTo(nx * w, h * (1 - ny))
    ctx.lineTo((px + (nx - px) * 0.35) * w, h * (1 - ny + 0.2))
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

/** Across the valley: a wooded ridge, and a cabin on it with its window lit. */
const pineRidge: Draw = (ctx, w, h) => {
  const rnd = stream(223)
  ctx.clearRect(0, 0, w, h)
  const hill = (x: number) => 0.36 + Math.sin(x * 5.2 + 0.8) * 0.07 + Math.sin(x * 13.1 + 2.1) * 0.03 + Math.sin(x * 2.3) * 0.05
  const line: [number, number][] = []
  for (let i = 0; i <= 80; i++) line.push([(i / 80) * w, hill(i / 80)])
  fillUnder(ctx, w, h, line, SHAPE)
  for (let x = -10; x < w + 10; x += 9 + rnd() * 12) {
    const tall = h * (0.09 + rnd() * 0.1)
    const ground = h * (1 - hill(x / w)) + 4
    pine(ctx, x, ground - tall, ground, tall * (0.42 + rnd() * 0.12), rnd, 0.5)
  }
  // The cabin: a roof of snow, a window with someone home.
  const cx = w * 0.455
  const cy = h * (1 - hill(0.455)) + h * 0.045
  const cw = h * 0.085
  ctx.fillStyle = SHAPE
  ctx.fillRect(cx - cw / 2, cy - cw * 0.5, cw, cw * 0.6)
  ctx.fillStyle = PALE
  ctx.beginPath()
  ctx.moveTo(cx - cw * 0.66, cy - cw * 0.46)
  ctx.lineTo(cx, cy - cw * 0.98)
  ctx.lineTo(cx + cw * 0.66, cy - cw * 0.46)
  ctx.fill()
  ctx.fillStyle = LIT
  ctx.fillRect(cx - cw * 0.12, cy - cw * 0.32, cw * 0.24, cw * 0.24)
  ctx.fillRect(cx + cw * 0.2, cy - cw * 0.3, cw * 0.12, cw * 0.2)
}

/** Close to the glass: tall firs either side of the view, snow on their boughs. */
const firs: Draw = (ctx, w, h) => {
  const rnd = stream(229)
  ctx.clearRect(0, 0, w, h)
  // Across, tip (share of the height from the top), width. The middle of the picture is left open: the valley shows there.
  const trees: [number, number, number][] = [
    [0.03, 0.3, 0.1], [0.11, 0.12, 0.13], [0.2, 0.36, 0.09], [0.27, 0.2, 0.11], [0.345, 0.42, 0.08], [0.39, 0.08, 0.12],
    [0.445, 0.5, 0.07], [0.565, 0.56, 0.06], [0.615, 0.16, 0.115], [0.67, 0.44, 0.08], [0.74, 0.1, 0.13], [0.83, 0.34, 0.1],
    [0.9, 0.18, 0.12], [0.98, 0.4, 0.09],
  ]
  for (const [x, tip, width] of trees.sort((a, b) => b[1] - a[1])) pine(ctx, x * w, h * tip, h * 1.04, w * width * 0.42, rnd, 0.62)
}

/** The sea, to a level horizon half way up the picture: glints of light on it, thicker towards the horizon. */
const seaWater: Draw = (ctx, w, h) => {
  const rnd = stream(307)
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = SHAPE
  ctx.fillRect(0, h * 0.5, w, h * 0.5)
  for (let i = 0; i < 2600; i++) {
    // Most of them near the horizon, where the water is seen edge-on.
    const depth = rnd() ** 2.4
    const y = h * (0.5 + depth * 0.5)
    const length = (4 + rnd() * 26) * (0.35 + depth * 1.6)
    ctx.fillStyle = `rgb(${Math.round(70 + rnd() * 185)} ${rnd() < 0.3 ? 120 : 0} 0)`
    ctx.fillRect(rnd() * w, y, length, Math.max(1, 1 + depth * 2.2))
  }
}

/** On the horizon: a headland and its lighthouse, a low far shore, and two boats under sail. */
const headland: Draw = (ctx, w, h) => {
  const rnd = stream(311)
  ctx.clearRect(0, 0, w, h)
  const sea = h * 0.5
  const land = (from: number, to: number, tall: number, style: string) => {
    ctx.fillStyle = style
    ctx.beginPath()
    ctx.moveTo(from * w, sea)
    for (let i = 0; i <= 40; i++) {
      const t = i / 40
      ctx.lineTo((from + (to - from) * t) * w, sea - h * tall * Math.sin(Math.PI * t) ** 0.7 * (0.85 + Math.sin(t * 19) * 0.08 + rnd() * 0.06))
    }
    ctx.lineTo(to * w, sea)
    ctx.fill()
  }
  land(0.58, 1.02, 0.035, SHAPE)
  land(-0.02, 0.2, 0.05, SHAPE)
  land(0.3, 0.47, 0.13, SHAPE)
  // The lighthouse, white, on the headland's seaward end: its lamp lit.
  const lx = w * 0.445
  const foot = sea - h * 0.07
  const top = sea - h * 0.27
  ctx.fillStyle = PALE
  ctx.beginPath()
  ctx.moveTo(lx - h * 0.02, foot)
  ctx.lineTo(lx - h * 0.012, top)
  ctx.lineTo(lx + h * 0.012, top)
  ctx.lineTo(lx + h * 0.02, foot)
  ctx.fill()
  // Two bands round it, in the headland's own colour: white alone is lost against a pale sky.
  ctx.fillStyle = SHAPE
  for (const band of [0.28, 0.62]) ctx.fillRect(lx - h * 0.022, top + (foot - top) * band, h * 0.044, (foot - top) * 0.16)
  ctx.fillRect(lx - h * 0.02, top - h * 0.042, h * 0.04, h * 0.042)
  ctx.beginPath()
  ctx.moveTo(lx - h * 0.024, top - h * 0.042)
  ctx.lineTo(lx, top - h * 0.07)
  ctx.lineTo(lx + h * 0.024, top - h * 0.042)
  ctx.fill()
  ctx.fillStyle = LIT
  ctx.fillRect(lx - h * 0.013, top - h * 0.036, h * 0.026, h * 0.028)
  // Boats: a dark hull, pale sails.
  for (const [x, size] of [[0.535, 0.05], [0.64, 0.032], [0.24, 0.026]] as const) {
    const bx = w * x
    const s = h * size
    ctx.fillStyle = SHAPE
    ctx.beginPath()
    ctx.moveTo(bx - s * 0.9, sea - s * 0.14)
    ctx.lineTo(bx + s * 0.9, sea - s * 0.14)
    ctx.lineTo(bx + s * 0.6, sea + s * 0.06)
    ctx.lineTo(bx - s * 0.6, sea + s * 0.06)
    ctx.fill()
    ctx.fillStyle = PALE
    ctx.beginPath()
    ctx.moveTo(bx + s * 0.06, sea - s * 0.2)
    ctx.lineTo(bx + s * 0.06, sea - s * 1.5)
    ctx.lineTo(bx + s * 0.8, sea - s * 0.2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(bx - s * 0.04, sea - s * 0.2)
    ctx.lineTo(bx - s * 0.04, sea - s * 1.2)
    ctx.lineTo(bx - s * 0.6, sea - s * 0.2)
    ctx.fill()
  }
}

/** Under the window: the harbour's roofs — tiled, the walls whitewashed, a cypress or two between them. */
const harbour: Draw = (ctx, w, h) => {
  const rnd = stream(313)
  ctx.clearRect(0, 0, w, h)
  let x = -rnd() * 60
  while (x < w) {
    const bw = 90 + rnd() * 150
    const wall = h * (0.2 + rnd() * 0.22)
    const top = h - wall
    const pitch = bw * (0.14 + rnd() * 0.08)
    if (rnd() < 0.2) {
      // A cypress, taller than the roofs.
      const tall = h * (0.5 + rnd() * 0.28)
      ctx.fillStyle = DEEP
      ctx.beginPath()
      ctx.ellipse(x + 22, h - tall * 0.5, 15 + rnd() * 7, tall * 0.52, 0, 0, Math.PI * 2)
      ctx.fill()
      x += 40 + rnd() * 20
      continue
    }
    // The wall, whitewashed; the roof over it stays the layer's own colour (tiles).
    ctx.fillStyle = PALE
    ctx.globalAlpha = 0.82
    ctx.fillRect(x, top, bw, wall)
    ctx.globalAlpha = 1
    ctx.fillStyle = SHAPE
    ctx.beginPath()
    ctx.moveTo(x - 8, top + 2)
    ctx.lineTo(x + bw * 0.5, top - pitch)
    ctx.lineTo(x + bw + 8, top + 2)
    ctx.fill()
    if (rnd() < 0.5) ctx.fillRect(x + bw * (0.2 + rnd() * 0.5), top - pitch * 1.25, 12, pitch * 0.9)
    // Windows, some lit, with their shutters.
    const gap = 34
    for (let wy = top + 16; wy < h - 30; wy += 44) {
      for (let wx = x + 16; wx < x + bw - 26; wx += gap) {
        if (rnd() < 0.3) continue
        ctx.fillStyle = rnd() < 0.55 ? `rgb(${Math.round(150 + rnd() * 105)} 0 0)` : SHAPE
        ctx.fillRect(wx, wy, 13, 20)
        ctx.fillStyle = DEEP
        ctx.fillRect(wx - 4, wy, 3, 20)
        ctx.fillRect(wx + 14, wy, 3, 20)
      }
    }
    x += bw + (rnd() < 0.35 ? rnd() * 26 : 0)
  }
}

export interface DrawnTextures {
  /** A surface's picture, by the name its material's rule gives — drawn the first time it is asked for. */
  map(name: string): Texture | undefined
  glow: Texture
  screen: Texture
  setPhase(next: DayPhase): void
  /** What a window looks out on: three pictures, far to near (windowView.ts). */
  scenery(kind: SceneryKind): Texture[]
  /** Redraw what shows the date. */
  setDate(now: Date): void
  dispose(): void
}

export function createDrawnTextures(
  anisotropy: number, dated: boolean, kind: SceneryKind = 'city', phase: DayPhase = 'dusk', eco = false,
): DrawnTextures {
  const tiled = (w: number, h: number, draw: Draw) => () => textureOf(canvasOf(w, h, draw, eco && w >= 1024 ? 0.5 : 1), true, anisotropy)
  const sheet = (w: number, h: number, draw: Draw) => () => textureOf(canvasOf(w, h, draw), false, anisotropy)
  let calendarCanvas: HTMLCanvasElement | null = null
  let calendarTexture: CanvasTexture | null = null
  const surfaces: Record<string, () => Texture> = {
    brick: tiled(2048, 1536, brick),
    desk_wood: tiled(2048, 512, deskTop(27, 46, 42)),
    desk_oak: tiled(2048, 512, deskTop(33, 40, 62)),
    floor: tiled(1024, 1024, floorBoards(20, 36, 23)),
    floor_oak: tiled(1024, 1024, floorBoards(31, 34, 55)),
    rug: sheet(1024, 672, rug),
    cork: tiled(512, 512, cork),
    planks: tiled(2048, 1536, planks),
    plaster_blue: tiled(1024, 1024, plaster('#bfd4dc')),
    beadboard: tiled(512, 512, beadboard),
    linen: tiled(512, 512, linen),
    label_quote: sheet(444, 600, quote),
    label_calendar: () => {
      calendarCanvas = canvasOf(480, 672, calendar(dated ? new Date() : null))
      calendarTexture = textureOf(calendarCanvas, false, anisotropy)
      return calendarTexture
    },
    label_tasks: sheet(528, 688, tasks),
    label_habits: sheet(532, 700, habits),
    label_goal: sheet(532, 658, goal),
    label_clock: sheet(768, 768, clockFace),
    label_photo_a: sheet(260, 300, photo(['#f0a868', '#f6d9a0'], '#7a4a58', false)),
    label_photo_b: sheet(280, 260, photo(['#8a6ac8', '#d8b8e8'], '#4a3a78', true)),
    label_note: sheet(300, 200, note),
    label_keyboard: sheet(64, 64, keyWell),
    label_filing: sheet(576, 144, filing),
    walnut: tiled(512, 256, deskTop(24, 42, 34)),
    maple: tiled(512, 256, deskTop(32, 45, 54)),
    rosewood: tiled(512, 256, deskTop(20, 37, 22)),
    rattan: tiled(256, 256, cane),
    log_end: sheet(256, 256, growthRings),
  }
  const layer = (draw: Draw) => textureOf(canvasOf(2048, 512, draw, eco ? 0.5 : 1), false, 1)
  const views: Record<SceneryKind, () => Texture[]> = {
    city: () => [
      layer(skyline(7, [0.18, 0.5], [50, 130], 4, false)),
      layer(skyline(19, [0.25, 0.72], [90, 220], 7, false)),
      layer(skyline(29, [0.3, 0.6], [220, 460], 13, true)),
    ],
    forest: () => [layer(mountains), layer(pineRidge), layer(firs)],
    sea: () => [layer(seaWater), layer(headland), layer(harbour)],
  }
  const drawn = new Map<string, Texture>()
  const all: Texture[] = []
  const glowTexture = textureOf(canvasOf(128, 128, glow), false, 1)
  const screenCanvas = canvasOf(1024, 600, screen(kind, phase))
  const screenTexture = textureOf(screenCanvas, false, anisotropy)
  let shownDay = new Date().toDateString()
  return {
    map(name) {
      const made = drawn.get(name)
      if (made || !surfaces[name]) return made
      const texture = surfaces[name]()
      drawn.set(name, texture)
      all.push(texture)
      return texture
    },
    glow: glowTexture,
    screen: screenTexture,
    setPhase(next) {
      if (next === phase) return
      const ctx = screenCanvas.getContext('2d')
      if (!ctx) return
      screen(kind, next)(ctx, screenCanvas.width, screenCanvas.height)
      phase = next
      screenTexture.needsUpdate = true
    },
    scenery(kind) {
      const pictures = (views[kind] ?? views.city)()
      all.push(...pictures)
      return pictures
    },
    setDate(now) {
      if (!dated || now.toDateString() === shownDay) return
      shownDay = now.toDateString()
      const ctx = calendarCanvas?.getContext('2d')
      if (!ctx || !calendarCanvas || !calendarTexture) return
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.textAlign = 'left'
      calendar(now)(ctx, calendarCanvas.width, calendarCanvas.height)
      calendarTexture.needsUpdate = true
    },
    dispose() {
      for (const texture of [...all, glowTexture, screenTexture]) texture.dispose()
    },
  }
}
