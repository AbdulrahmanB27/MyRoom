import { describe, expect, it } from 'vitest'
import { assignArt, defaultRoomConfig, heldPhase, phaseFromName, resolveWallpaper, roomPhase } from './presets'
import type { RoomConfig } from './roomConfig'

const custom: RoomConfig = {
  ...defaultRoomConfig,
  wallpaperId: 'custom',
  customWallpaper: 'data:image/png;base64,MAIN',
  customAspect: 2,
  customKind: 'image',
}

describe('the hour the room shows', () => {
  it('follows the clock by default, and keeps the hour it was set to otherwise', () => {
    expect(roomPhase(defaultRoomConfig, 'night')).toBe('night')
    expect(roomPhase({ ...defaultRoomConfig, followDaylight: false, fixedPhase: 'day' }, 'night')).toBe('day')
    expect(roomPhase({ ...defaultRoomConfig, followDaylight: false }, 'night')).toBeUndefined()
  })

  it('says which hour a room set to none shows: the base art', () => {
    expect(heldPhase({ ...defaultRoomConfig, followDaylight: false })).toBe('dusk')
    expect(heldPhase({ ...custom, followDaylight: false })).toBe('day')
    expect(heldPhase({ ...custom, followDaylight: false, fixedPhase: 'night' })).toBe('night')
  })

  it("shows a set hour's own version of a custom picture, a video one as a video", () => {
    const room = { ...custom, customByPhase: { night: 'data:video/mp4;base64,NIGHT' } }
    expect(resolveWallpaper(room, 'night')).toMatchObject({ src: 'data:video/mp4;base64,NIGHT', kind: 'video', phaseArt: true })
    expect(resolveWallpaper(room, 'dusk')).toMatchObject({ src: custom.customWallpaper, kind: 'image', phaseArt: false })
  })
})

describe('pictures chosen together, by their names', () => {
  it('reads the hour from a name', () => {
    expect(phaseFromName('Loft-Morning.png')).toBe('day')
    expect(phaseFromName('loft_sunset.jpg')).toBe('dusk')
    expect(phaseFromName('LoftMidnight.webp')).toBe('night')
    expect(phaseFromName('twilight.png')).toBe('dusk')
    expect(phaseFromName('room-dark.png')).toBe('night')
    expect(phaseFromName('room.png')).toBeUndefined()
  })

  it('makes the day one the main picture and gives the others their hours', () => {
    expect(assignArt(['night.png', 'day.png', 'dusk.png'])).toEqual({ main: 1, phases: { dusk: 2, night: 0 }, unused: [] })
  })

  it('fills the hours left with the files whose names say none, in the order of the day', () => {
    expect(assignArt(['a.png', 'night.png', 'b.png'])).toEqual({ main: 0, phases: { dusk: 2, night: 1 }, unused: [] })
  })

  it('takes the first picture as the main one when none is for the day', () => {
    expect(assignArt(['night.png', 'dusk.png'])).toEqual({ main: 0, phases: { dusk: 1, night: 0 }, unused: [] })
  })

  it('leaves out a second picture for an hour, and any beyond three', () => {
    expect(assignArt(['day.png', 'day-2.png', 'a.png', 'b.png', 'c.png'])).toEqual({
      main: 0,
      phases: { dusk: 2, night: 3 },
      unused: [1, 4],
    })
  })
})
