import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultRoomConfig } from './presets'
import type { RoomConfig } from './roomConfig'
import {
  CLEAR_GLASS,
  DARK_INK,
  LIGHT_INK,
  MAX_TINT_OPACITY,
  MIN_TINT_OPACITY,
  PRESET_LOOKS,
  ROOM_AMBIENCE,
  artColours,
  artToSample,
  contrast,
  deepen,
  lookAt,
  lookFromArt,
  mix,
  parseHex,
  prefersDark,
  readableAccent,
  taskbarLook,
  tintOpacityFor,
  toArgb,
  toHex,
  underScrim,
  type ArtColours,
  type Rgb,
  type TaskbarLookEntry,
  type TaskbarRoomState,
} from './taskbarLook'

const room = (config: Partial<RoomConfig> = {}, state: Partial<TaskbarRoomState> = {}): TaskbarRoomState => ({
  config: { ...defaultRoomConfig, ...config },
  clear: false,
  glass: 'theme',
  themeMode: 'light',
  appliedTheme: 'light',
  ...state,
})

const none = new Map<string, ArtColours>()
const schedule = (looks: TaskbarLookEntry[]) => looks.map((look) => [look.from, look.phase, look.dark])

/** A picture drawn small: `top` above, `bottom` in the band the taskbar sees. */
function pixels(width: number, height: number, colourAt: (x: number, y: number) => Rgb): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set([...colourAt(x, y), 255], (y * width + x) * 4)
    }
  }
  return data
}

describe('colour maths', () => {
  it('reads and writes the file\'s colours', () => {
    expect(parseHex('#3b2318')).toEqual([59, 35, 24])
    expect(toHex([59, 35, 24])).toBe('#3B2318')
    expect(toHex([300, -4, 12.6])).toBe('#FF000D')
    expect(toArgb([255, 255, 255], 0.12)).toBe('#1FFFFFFF')
    expect(toArgb([255, 255, 255], 0.55)).toBe('#8CFFFFFF')
  })

  it('measures contrast as WCAG does', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5)
    expect(contrast([255, 255, 255], [255, 255, 255])).toBe(1)
    expect(contrast(parseHex('#777777'), [255, 255, 255])).toBeCloseTo(4.48, 2)
  })

  it('puts light ink on dark colours and dark ink on light ones', () => {
    expect(prefersDark(parseHex('#1e1710'))).toBe(true)
    expect(prefersDark(parseHex('#2a3a6a'))).toBe(true)
    expect(prefersDark(parseHex('#f6ecdc'))).toBe(false)
    expect(prefersDark(parseHex('#e0c9a0'))).toBe(false)
  })

  it('deepens a colour only as far as its ink needs', () => {
    const walnut = parseHex('#87573a')
    const deep = deepen(walnut, LIGHT_INK, 7, true)
    expect(contrast(deep, LIGHT_INK)).toBeGreaterThanOrEqual(7)
    // Darker, but still the walnut's hue: red over green over blue.
    expect(deep[0]).toBeGreaterThan(deep[1])
    expect(deep[1]).toBeGreaterThan(deep[2])
    const pale = deepen(walnut, DARK_INK, 7, false)
    expect(contrast(pale, DARK_INK)).toBeGreaterThanOrEqual(7)
    // Already deep enough: left as it is.
    expect(deepen(parseHex('#101010'), LIGHT_INK, 7, true)).toEqual(parseHex('#101010'))
  })

  it('uses as little tint as keeps the ink readable over the art\'s worst spot', () => {
    const tint = parseHex('#1e1710')
    // Behind it the same dark: the least veil does.
    expect(tintOpacityFor(tint, tint, LIGHT_INK)).toBe(MIN_TINT_OPACITY)
    // A bright patch behind it: more tint, and the ink holds 4.5:1 over it.
    const sky = parseHex('#cbdfee')
    const opacity = tintOpacityFor(tint, sky, LIGHT_INK)
    expect(opacity).toBeGreaterThan(MIN_TINT_OPACITY)
    expect(opacity).toBeLessThanOrEqual(MAX_TINT_OPACITY)
    expect(contrast(mix(sky, tint, opacity), LIGHT_INK)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(mix(sky, tint, opacity - 0.01), LIGHT_INK)).toBeLessThan(4.5)
    // Never all of it: white behind a mid tint can't be helped.
    expect(tintOpacityFor(parseHex('#808080'), [255, 255, 255], LIGHT_INK)).toBe(MAX_TINT_OPACITY)
  })

  it('makes an accent stand out from its tint', () => {
    const dusk = parseHex('#2e1b13')
    const gold = parseHex('#f0a868')
    expect(readableAccent(gold, dusk)).toEqual(gold)
    const umber = readableAccent(parseHex('#5a3622'), dusk)
    expect(contrast(umber, dusk)).toBeGreaterThanOrEqual(3)
    const onPaper = readableAccent(parseHex('#ffd398'), parseHex('#efe3d0'))
    expect(contrast(onPaper, parseHex('#efe3d0'))).toBeGreaterThanOrEqual(3)
  })
})

describe('a picture\'s colours', () => {
  it('weighs the bottom band, where the taskbar is, and finds its light and dark ends', () => {
    const sky: Rgb = [120, 170, 230]
    const sand: Rgb = [224, 201, 160]
    const shadow: Rgb = [90, 70, 50]
    const data = pixels(10, 10, (x, y) => (y < 6 ? sky : x < 2 ? shadow : sand))
    const colours = artColours(data, 10, 10)
    // The band is sand with a little shadow: nothing of the sky above it.
    expect(colours.base[2]).toBeLessThan(sand[2])
    expect(colours.base[0]).toBeGreaterThan(shadow[0])
    expect(colours.light).toEqual(sand)
    expect(colours.dark).toEqual(shadow)
    // The picture's strongest hue is its sky.
    expect(colours.accent).toEqual(sky)
  })

  it('leaves out see-through pixels, and has no accent in a grey picture', () => {
    const data = pixels(4, 4, () => [128, 128, 128])
    data[(3 * 4 + 1) * 4 + 3] = 0
    data.set([255, 0, 0], (3 * 4 + 1) * 4)
    const colours = artColours(data, 4, 4)
    expect(colours.base).toEqual([128, 128, 128])
    expect(colours.accent).toBeUndefined()
    expect(artColours(new Uint8ClampedArray(16), 2, 2)).toEqual(ROOM_AMBIENCE)
  })

  it('darkens art with no version of its own for the hour as its scrim does', () => {
    const colours: ArtColours = { base: [200, 180, 150], light: [240, 230, 210], dark: [120, 100, 80] }
    expect(underScrim(colours, 'day')).toBe(colours)
    const night = underScrim(colours, 'night')
    expect(night.base[0]).toBeLessThan(colours.base[0])
    expect(night.base[0]).toBeLessThan(underScrim(colours, 'dusk').base[0])
  })

  it('makes a readable look from a dark picture and from a light one', () => {
    const forest: ArtColours = { base: [32, 52, 38], light: [90, 120, 80], dark: [10, 18, 12], accent: [60, 140, 70] }
    const dark = lookFromArt(forest, 'night', 1200)
    expect(dark).toMatchObject({ from: 1200, phase: 'night', dark: true, ink: toHex(LIGHT_INK), edge: '#1FFFFFFF' })
    expect(contrast(parseHex(dark.tint), LIGHT_INK)).toBeGreaterThanOrEqual(7)
    expect(contrast(parseHex(dark.fallback), LIGHT_INK)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(parseHex(dark.accent), parseHex(dark.fallback))).toBeGreaterThanOrEqual(3)

    const beach: ArtColours = { base: [224, 201, 160], light: [250, 240, 220], dark: [150, 120, 90] }
    const light = lookFromArt(beach, 'day', 420)
    expect(light).toMatchObject({ dark: false, ink: toHex(DARK_INK), edge: '#8CFFFFFF' })
    expect(contrast(parseHex(light.tint), DARK_INK)).toBeGreaterThanOrEqual(7)
    expect(contrast(parseHex(light.fallback), DARK_INK)).toBeGreaterThanOrEqual(4.5)
    // No vivid hue of its own: the amber that reads on paper.
    expect(contrast(parseHex(light.accent), parseHex(light.fallback))).toBeGreaterThanOrEqual(3)
  })
})

describe('the Study Loft\'s looks', () => {
  const loft = PRESET_LOOKS['study-loft']

  it('is light by day and dark at dusk and night', () => {
    expect(loft.day.dark).toBe(false)
    expect(loft.dusk.dark).toBe(true)
    expect(loft.night.dark).toBe(true)
  })

  it('holds its ink at 7:1 on each tint and on each fallback, and its accent at 3:1', () => {
    for (const look of Object.values(loft)) {
      expect(contrast(parseHex(look.tint), parseHex(look.ink))).toBeGreaterThanOrEqual(7)
      expect(contrast(parseHex(look.fallback), parseHex(look.ink))).toBeGreaterThanOrEqual(7)
      expect(contrast(parseHex(look.accent), parseHex(look.fallback))).toBeGreaterThanOrEqual(3)
    }
  })

  it('keeps white icons readable over the dark floor of the art at night and dusk', () => {
    // The loft's lowest band (under the desk) at its lightest.
    const floor = parseHex('#5a3622')
    for (const look of [loft.dusk, loft.night]) {
      expect(contrast(mix(floor, parseHex(look.tint), look.tintOpacity), [255, 255, 255])).toBeGreaterThanOrEqual(7)
    }
  })
})

describe('the room\'s schedule', () => {
  it('follows the clock with a look from each hour\'s start', () => {
    const look = taskbarLook(room(), none)
    expect(look?.enabled).toBe(true)
    expect(schedule(look!.looks)).toEqual([
      [420, 'day', false],
      [1020, 'dusk', true],
      [1200, 'night', true],
    ])
    expect(look!.looks[1]).toMatchObject({ ...PRESET_LOOKS['study-loft'].dusk, from: 1020, phase: 'dusk' })
  })

  it('keeps one look all day for a room held at an hour', () => {
    expect(schedule(taskbarLook(room({ followDaylight: false, fixedPhase: 'night' }), none)!.looks)).toEqual([
      [0, 'night', true],
    ])
    // Set to none: the loft's base art is its dusk.
    expect(schedule(taskbarLook(room({ followDaylight: false }), none)!.looks)).toEqual([[0, 'dusk', true]])
  })

  it('picks the look in force by the clock, wrapping past midnight', () => {
    const looks = taskbarLook(room(), none)!.looks
    expect(lookAt(looks, 0)?.phase).toBe('night')
    expect(lookAt(looks, 419)?.phase).toBe('night')
    expect(lookAt(looks, 420)?.phase).toBe('day')
    expect(lookAt(looks, 1019)?.phase).toBe('day')
    expect(lookAt(looks, 1020)?.phase).toBe('dusk')
    expect(lookAt(looks, 1439)?.phase).toBe('night')
    expect(lookAt([...looks].reverse(), 600)?.phase).toBe('day')
    expect(lookAt([], 600)).toBeUndefined()
  })
})

describe('a custom picture\'s looks', () => {
  const main = 'data:image/png;base64,MAIN'
  const night = 'data:video/mp4;base64,NIGHT'
  const custom = { wallpaperId: 'custom', customWallpaper: main, customKind: 'image' as const }
  const bright: ArtColours = { base: [224, 201, 160], light: [250, 240, 220], dark: [150, 120, 90], accent: [70, 130, 200] }
  const dark: ArtColours = { base: [20, 24, 40], light: [60, 70, 100], dark: [8, 8, 16] }

  it('reads each picture the room shows once, and the presets\' never', () => {
    expect(artToSample(room().config, false)).toEqual([])
    expect(artToSample(room(custom).config, false)).toEqual([{ src: main, kind: 'image' }])
    expect(artToSample(room({ ...custom, customByPhase: { night } }).config, false)).toEqual([
      { src: main, kind: 'image' },
      { src: night, kind: 'video' },
    ])
    expect(artToSample(room(custom).config, true)).toEqual([])
  })

  it('waits for its art, then makes each hour from that hour\'s picture', () => {
    const state = room({ ...custom, customByPhase: { night } })
    expect(taskbarLook(state, new Map([[main, bright]]))).toBeNull()
    const look = taskbarLook(state, new Map([[main, bright], [night, dark]]))!
    expect(schedule(look.looks)).toEqual([
      [420, 'day', false],
      [1020, 'dusk', false],
      [1200, 'night', true],
    ])
    expect(look.looks[0]).toEqual(lookFromArt(bright, 'day', 420))
    // Dusk has no picture of its own: the main one under the dusk scrim.
    expect(look.looks[1]).toEqual(lookFromArt(underScrim(bright, 'dusk'), 'dusk', 1020))
    // Night has its own: no scrim on it.
    expect(look.looks[2]).toEqual(lookFromArt(dark, 'night', 1200))
  })

  it('shows a picture held at no hour untinted, named for the day', () => {
    const look = taskbarLook(room({ ...custom, followDaylight: false }), new Map([[main, bright]]))!
    expect(look.looks).toEqual([lookFromArt(bright, 'day', 0)])
  })
})

describe('clear mode\'s glass', () => {
  const clear = (state: Partial<TaskbarRoomState>) => taskbarLook(room({}, { clear: true, ...state }), none)!.looks

  it('is the app\'s light or dark glass all day', () => {
    expect(clear({ themeMode: 'light', appliedTheme: 'light' })).toEqual([{ from: 0, phase: 'clear', ...CLEAR_GLASS.light }])
    expect(clear({ themeMode: 'dark', appliedTheme: 'dark' })).toEqual([{ from: 0, phase: 'clear', ...CLEAR_GLASS.dark }])
    // Following Windows: whatever it is now (the page says again when it changes).
    expect(clear({ themeMode: 'auto', appliedTheme: 'dark' })[0].dark).toBe(true)
    expect(clear({ themeMode: null, appliedTheme: 'light' })[0].dark).toBe(false)
  })

  it('switches at the daylight theme\'s hours when the app follows them', () => {
    expect(schedule(clear({ themeMode: 'daylight', appliedTheme: 'dark' }))).toEqual([
      [420, 'clear', false],
      [1140, 'clear', true],
    ])
  })

  it('is neutral smoke whatever the theme', () => {
    for (const themeMode of ['light', 'dark', 'daylight'] as const) {
      expect(clear({ glass: 'neutral', themeMode })).toEqual([{ from: 0, phase: 'clear', ...CLEAR_GLASS.neutral }])
    }
  })

  it('matches the glass tokens in index.css', () => {
    const css = readFileSync(new URL('../../styles/index.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    const rule = (selector: string) => {
      const start = css.indexOf(`${selector} {`)
      expect(start, selector).toBeGreaterThanOrEqual(0)
      return css.slice(start, css.indexOf('}', start))
    }
    const rgb = (block: string, token: string) => {
      const found = new RegExp(`${token}: rgb\\((\\d+) (\\d+) (\\d+)(?: / ([\\d.]+))?\\)`).exec(block)
      expect(found, token).not.toBeNull()
      return { hex: toHex([Number(found![1]), Number(found![2]), Number(found![3])]), alpha: Number(found![4] ?? 1) }
    }
    const solid = (block: string, token: string) => new RegExp(`${token}: (#[0-9a-f]{6})`).exec(block)?.[1].toUpperCase()

    const light = rule(":root[data-backdrop='see-through']")
    expect(rgb(light, '--color-glass')).toEqual({ hex: CLEAR_GLASS.light.tint, alpha: CLEAR_GLASS.light.tintOpacity })
    const dark = rule(":root[data-theme='dark'][data-backdrop='see-through']")
    expect(rgb(dark, '--color-glass')).toEqual({ hex: CLEAR_GLASS.dark.tint, alpha: CLEAR_GLASS.dark.tintOpacity })
    const neutral = rule(":root[data-glass='neutral'][data-backdrop='see-through']")
    expect(rgb(neutral, '--color-glass')).toEqual({ hex: CLEAR_GLASS.neutral.tint, alpha: CLEAR_GLASS.neutral.tintOpacity })

    const neutralBase = rule(":root[data-glass='neutral'],\n:root[data-glass='neutral'][data-backdrop]")
    const edge = rgb(neutralBase, '--color-glass-edge')
    expect(toArgb(parseHex(edge.hex), edge.alpha)).toBe(CLEAR_GLASS.neutral.edge)
    expect(solid(neutralBase, '--color-glass-ink')).toBe(CLEAR_GLASS.neutral.ink)

    // Transparency effects off: the solid surfaces.
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-transparency: reduce)'))
    expect(solid(reduced.slice(reduced.indexOf(':root,')), '--color-glass')).toBe(CLEAR_GLASS.light.fallback)
    expect(solid(reduced.slice(reduced.indexOf(":root[data-theme='dark'][data-backdrop]")), '--color-glass')).toBe(
      CLEAR_GLASS.dark.fallback,
    )
    expect(solid(reduced.slice(reduced.indexOf(":root[data-glass='neutral'],")), '--color-glass')).toBe(
      CLEAR_GLASS.neutral.fallback,
    )
  })
})
