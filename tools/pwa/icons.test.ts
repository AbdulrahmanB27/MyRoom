import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { appIconPng, appIconSvg, encodePng, outline, rgb } from './icons'

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

/** A PNG's size and its pixels, three bytes each, row by row. */
function decode(png: Uint8Array) {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  // One IDAT, straight after the 13-byte IHDR: signature 8 + (4 + 4 + 13 + 4).
  const length = view.getUint32(33)
  const rows = inflateSync(png.subarray(41, 41 + length))
  const pixel = (x: number, y: number) => [...rows.subarray(y * (width * 3 + 1) + 1 + x * 3).subarray(0, 3)]
  return { width, height, pixel }
}

describe('a lucide drawing as lines', () => {
  it('reads the plain shapes', () => {
    expect(outline('<line x1="1" y1="2" x2="3" y2="4"></line>')).toEqual([[[1, 2], [3, 4]]])
    expect(outline('<path d="M13 6h8"></path><path d="m3 17 2 2 4-4"/>')).toEqual([
      [[13, 6], [21, 6]],
      [[3, 17], [5, 19]],
      [[5, 19], [9, 15]],
    ])
    // A polygon closes; a polyline does not.
    expect(outline('<polygon points="0,0 4,0 4,4"></polygon>')).toHaveLength(3)
    expect(outline('<polyline points="0,0 4,0 4,4"></polyline>')).toHaveLength(2)
  })

  it('keeps a circle and a rounded corner on their curves', () => {
    const circle = outline('<circle cx="12" cy="12" r="6"></circle>')
    expect(circle.length).toBeGreaterThan(24)
    for (const [[x, y]] of circle) expect(near(Math.hypot(x - 12, y - 12), 6)).toBe(true)
    // Closed: the last line ends where the first began.
    expect(circle[circle.length - 1][1]).toEqual(circle[0][0])

    const rect = outline('<rect x="3" y="5" width="6" height="6" rx="1"></rect>')
    for (const [[x, y]] of rect) {
      expect(x).toBeGreaterThanOrEqual(3 - 1e-9)
      expect(x).toBeLessThanOrEqual(9 + 1e-9)
      expect(y).toBeGreaterThanOrEqual(5 - 1e-9)
      expect(y).toBeLessThanOrEqual(11 + 1e-9)
    }
    // The corner itself is cut off by the arc.
    expect(rect.some(([[x, y]]) => near(x, 3) && near(y, 5))).toBe(false)
  })

  it('follows an arc around its centre, flags written apart or run together', () => {
    for (const d of ['M2 2a2 2 0 0 1 2 2', 'M2 2a2 2 0 012 2', 'M2 2A2 2 0 0 1 4 4']) {
      const arc = outline(`<path d="${d}"></path>`)
      expect(arc[0][0]).toEqual([2, 2])
      expect(arc[arc.length - 1][1]).toEqual([4, 4])
      // Clockwise from (2,2) to (4,4) with radius 2 turns about (2,4).
      for (const [, [x, y]] of arc) expect(near(Math.hypot(x - 2, y - 4), 2)).toBe(true)
    }
  })

  it('ends a curve where the path says, and mirrors the smooth ones', () => {
    const cubic = outline('<path d="M0 0C0 4 4 4 4 0S8 -4 8 0"></path>')
    expect(cubic[cubic.length - 1][1]).toEqual([8, 0])
    // The first curve bulges down (y > 0), its mirrored continuation up.
    expect(cubic.slice(0, 20).every(([, [, y]]) => y >= 0)).toBe(true)
    expect(cubic.slice(20).every(([, [, y]]) => y <= 1e-9)).toBe(true)
  })

  it('starts again from the subpath after a close', () => {
    const lines = outline('<path d="M1 1h2v2zh-1"></path>')
    expect(lines[2]).toEqual([[3, 3], [1, 1]])
    expect(lines[3]).toEqual([[1, 1], [0, 1]])
  })

  it('refuses what it would draw wrong', () => {
    expect(() => outline('<text x="1" y="1">a</text>')).toThrow(/cannot be drawn/)
    expect(() => outline('<path d="M1 1x2"></path>')).toThrow(/cannot read the path/)
    expect(() => outline('<path d="M1 1z2 2"></path>')).toThrow(/cannot read the path/)
  })
})

describe('an app icon', () => {
  const LINE = '<path d="M12 4v16"></path>'

  it('is the drawing in ink, centred on the accent', () => {
    const svg = appIconSvg(LINE, '#3d6cb4', '#fffdf8')
    expect(svg).toContain('<rect width="512" height="512" fill="#3d6cb4"/>')
    expect(svg).toContain('translate(128 128) scale(10.667)')
    expect(svg).toContain(`stroke="#fffdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LINE}</g>`)
  })

  it('paints the same picture as pixels', () => {
    // 96px: two pixels a unit, the drawing from 24 to 72 — the line runs down x = 48, 4 pixels wide.
    const png = decode(appIconPng(LINE, '#3d6cb4', '#fffdf8', 96))
    expect([png.width, png.height]).toEqual([96, 96])
    expect(png.pixel(0, 0)).toEqual(rgb('#3d6cb4'))
    expect(png.pixel(47, 48)).toEqual(rgb('#fffdf8'))
    expect(png.pixel(48, 48)).toEqual(rgb('#fffdf8'))
    expect(png.pixel(44, 48)).toEqual(rgb('#3d6cb4'))
    // The round cap reaches two pixels past the line's end at y = 32, and no further.
    expect(png.pixel(48, 31)).toEqual(rgb('#fffdf8'))
    expect(png.pixel(48, 28)).toEqual(rgb('#3d6cb4'))
  })

  it('stays inside the middle a masked icon keeps', () => {
    // A box around the whole lucide square, the widest a drawing can be.
    const png = decode(appIconPng('<rect x="1" y="1" width="22" height="22"></rect>', '#000', '#fff', 200))
    const lit: number[] = []
    for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) if (png.pixel(x, y)[0] > 0) lit.push(Math.hypot(x - 99.5, y - 99.5))
    expect(Math.max(...lit)).toBeLessThanOrEqual(80)
  })
})

describe('the PNG writer', () => {
  it('writes a file a decoder accepts', () => {
    const png = encodePng(Uint8Array.of(255, 0, 0, 0, 255, 0), 2, 1)
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    // The empty closing chunk, checksum and all, is the same in every PNG.
    expect([...png.subarray(-12)]).toEqual([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82])
    const read = decode(png)
    expect([read.width, read.height]).toEqual([2, 1])
    expect(read.pixel(0, 0)).toEqual([255, 0, 0])
    expect(read.pixel(1, 0)).toEqual([0, 255, 0])
  })

  it('reads a colour written short or long, and nothing else', () => {
    expect(rgb('#3d6cb4')).toEqual([0x3d, 0x6c, 0xb4])
    expect(rgb('#fa0')).toEqual([0xff, 0xaa, 0x00])
    expect(() => rgb('teal')).toThrow(/not a hex colour/)
  })
})
