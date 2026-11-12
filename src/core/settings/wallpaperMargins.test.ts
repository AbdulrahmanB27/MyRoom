import { describe, expect, it } from 'vitest'
import { marginsPatch, readMargins, readScreenMargins, screenMargins } from './wallpaperMargins'

const shared = { top: 0, right: 0, bottom: 10, left: 0 }
const laptop = { top: 40, right: 0, bottom: 0, left: 0 }

describe('wallpaper margins per screen', () => {
  it("gives a screen its own margins, and every other screen the shared ones", () => {
    const stored = { shared, screens: { laptop } }
    expect(screenMargins(stored, 'laptop')).toBe(laptop)
    expect(screenMargins(stored, 'pc-left')).toBe(shared)
    // Off the desktop app's wallpaper there is no screen to name.
    expect(screenMargins(stored, undefined)).toBe(shared)
  })

  it("writes a screen's own margins beside the others', and the shared ones with no screen", () => {
    const pc = { top: 0, right: 0, bottom: 0, left: 64 }
    expect(marginsPatch({ screenMargins: { laptop } }, 'pc', pc)).toEqual({ screenMargins: { laptop, pc } })
    expect(marginsPatch({}, 'laptop', laptop)).toEqual({ screenMargins: { laptop } })
    expect(marginsPatch({ screenMargins: { laptop } }, undefined, shared)).toEqual({ wallpaperMargins: shared })
  })

  it('reads whatever was stored as whole pixels from 0 to 600', () => {
    expect(readMargins(undefined)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
    expect(readMargins({ top: 12.6, right: -4, bottom: 9000, left: 'x' })).toEqual({
      top: 13,
      right: 0,
      bottom: 600,
      left: 0,
    })
    expect(readScreenMargins({ laptop: { top: 40 }, '': laptop })).toEqual({ laptop: { ...laptop } })
    expect(readScreenMargins(['nonsense'])).toEqual({})
  })
})
