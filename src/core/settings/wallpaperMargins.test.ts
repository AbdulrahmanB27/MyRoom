import { describe, expect, it } from 'vitest'
import { readDeviceMargins, readMargins, readScreenMargins, screenMargins, withMargins } from './wallpaperMargins'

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

  it("keeps a screen's new margins beside the others', and the shared ones with no screen", () => {
    const pc = { top: 0, right: 0, bottom: 0, left: 64 }
    const none = { top: 0, right: 0, bottom: 0, left: 0 }
    expect(withMargins({ shared, screens: { laptop } }, 'pc', pc)).toEqual({ shared, screens: { laptop, pc } })
    expect(withMargins({ shared: none, screens: {} }, 'laptop', laptop)).toEqual({ shared: none, screens: { laptop } })
    expect(withMargins({ shared: none, screens: { laptop } }, undefined, shared)).toEqual({ shared, screens: { laptop } })
  })

  it('reads what the device stored, and knows a device that has stored nothing', () => {
    // Nothing yet: the one case in which the room's old shared margins are taken over.
    expect(readDeviceMargins(null)).toBeUndefined()
    expect(readDeviceMargins('not json')).toBeUndefined()
    // Zeros are margins too: a device that set none keeps none, whatever another PC has.
    expect(readDeviceMargins('{}')).toEqual({ shared: { top: 0, right: 0, bottom: 0, left: 0 }, screens: {} })
    expect(readDeviceMargins(JSON.stringify({ shared, screens: { laptop } }))).toEqual({ shared, screens: { laptop } })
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
