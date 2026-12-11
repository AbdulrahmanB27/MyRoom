import { describe, expect, it } from 'vitest'
import {
  leftOver,
  readDeviceMargins,
  readMargins,
  readScreenMargins,
  screenMargins,
  useWallpaperMargins,
  withMargins,
  withUnderBars,
} from './wallpaperMargins'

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
    const underBars = ['laptop']
    expect(withMargins({ shared, screens: { laptop }, underBars }, 'pc', pc)).toEqual({ shared, screens: { laptop, pc }, underBars })
    expect(withMargins({ shared: none, screens: {}, underBars }, 'laptop', laptop)).toEqual({ shared: none, screens: { laptop }, underBars })
    expect(withMargins({ shared: none, screens: { laptop }, underBars }, undefined, shared)).toEqual({ shared, screens: { laptop }, underBars })
  })

  it('reads what the device stored, and knows a device that has stored nothing', () => {
    // Nothing yet: the one case in which the room's old shared margins are taken over.
    expect(readDeviceMargins(null)).toBeUndefined()
    expect(readDeviceMargins('not json')).toBeUndefined()
    // Zeros are margins too: a device that set none keeps none, whatever another PC has.
    expect(readDeviceMargins('{}')).toEqual({ shared: { top: 0, right: 0, bottom: 0, left: 0 }, screens: {}, underBars: [] })
    // (0.1.20 stored no `underBars`.)
    expect(readDeviceMargins(JSON.stringify({ shared, screens: { laptop } }))).toEqual({ shared, screens: { laptop }, underBars: [] })
    const stored = { shared, screens: { laptop }, underBars: ['laptop'] }
    expect(readDeviceMargins(JSON.stringify(stored))).toEqual(stored)
  })

  it("never takes over margins that were for every PC's screens, only those of screens", () => {
    // The settings the room carried from PC to PC until 0.1.19: `wallpaperMargins` was any screen's, anywhere.
    const settings = { wallpaperMargins: shared, screenMargins: { laptop } }
    expect(leftOver(settings)).toEqual({ shared: { top: 0, right: 0, bottom: 0, left: 0 }, screens: { laptop }, underBars: [] })
  })

  it('runs a screen under other apps’ bars only when that screen was told to', () => {
    const stored = { shared, screens: {}, underBars: [] }
    const told = withUnderBars(stored, 'laptop', true)
    expect(told.underBars).toEqual(['laptop'])
    expect(withUnderBars(told, 'laptop', true).underBars).toEqual(['laptop'])
    expect(withUnderBars(told, 'laptop', false).underBars).toEqual([])

    const state = useWallpaperMargins.getState()
    state.setStored(told)
    state.setMonitor('pc')
    expect(useWallpaperMargins.getState().underBars).toBe(false)
    state.setMonitor('laptop')
    expect(useWallpaperMargins.getState().underBars).toBe(true)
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
