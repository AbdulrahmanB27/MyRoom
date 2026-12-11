import { describe, expect, it } from 'vitest'
import {
  assignArt,
  defaultRoomConfig,
  firstRoomConfig,
  getPreset,
  heldPhase,
  ownArt,
  phaseFromName,
  resolveWallpaper,
  roomArtBytes,
  roomPhase,
  sameShape,
  wallpaperPresets,
  withPreset,
} from './presets'
import { anchorOf, CUSTOM_3D, type RoomConfig, type RoomModel } from './roomConfig'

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

describe('the rooms in three dimensions', () => {
  it('are presets to choose, never the room anyone starts in', () => {
    expect(wallpaperPresets[0].id).toBe('study-loft')
    expect(defaultRoomConfig.wallpaperId).toBe('study-loft')
    expect(firstRoomConfig.wallpaperId).toBe('study-loft')
    expect(getPreset('study-loft')?.scene).toBeUndefined()
    expect(resolveWallpaper(defaultRoomConfig, 'dusk').scene).toBeUndefined()
    expect(wallpaperPresets.filter((preset) => preset.scene).map((preset) => preset.id)).toEqual([
      'study-loft-3d',
      'pine-cabin-3d',
      'seaside-studio-3d',
    ])
  })

  it("anchors what rides on a room at a hotspot's centre", () => {
    expect(anchorOf({ x: 10, y: 20, w: 30, h: 40 })).toBe('25,40')
  })

  it('snows on the cabin unless it is told otherwise; the others keep the weather they are given', () => {
    expect(resolveWallpaper(withPreset(defaultRoomConfig, 'pine-cabin-3d')).weather?.default).toBe('snow')
    expect(resolveWallpaper(withPreset(defaultRoomConfig, 'study-loft-3d')).weather?.default).toBeUndefined()
    expect(resolveWallpaper(withPreset(defaultRoomConfig, 'seaside-studio-3d')).weather?.default).toBeUndefined()
  })

  // The drawn loft's objects are part of its picture: nothing is written on them.
  it('are the only presets with faces', () => {
    expect(resolveWallpaper(defaultRoomConfig, 'day').faces).toBeUndefined()
  })
})

describe.each(['study-loft-3d', 'pine-cabin-3d', 'seaside-studio-3d'])('the 3D room %s', (id) => {
  const room = withPreset(defaultRoomConfig, id)
  const folder = `wallpapers/${id}/`

  it('comes with its own hotspots, one for the dashboard and each module object', () => {
    expect(room.wallpaperId).toBe(id)
    expect(room.hotspots.map((hotspot) => hotspot.target).sort()).toEqual(
      defaultRoomConfig.hotspots.map((hotspot) => hotspot.target).sort(),
    )
    for (const hotspot of room.hotspots) {
      expect(hotspot.x).toBeGreaterThanOrEqual(0)
      expect(hotspot.y).toBeGreaterThanOrEqual(0)
      expect(hotspot.x + hotspot.w).toBeLessThanOrEqual(100)
      expect(hotspot.y + hotspot.h).toBeLessThanOrEqual(100)
    }
  })

  it('shows a still picture of its scene at each hour, with the scene to draw over it', () => {
    for (const phase of ['day', 'dusk', 'night'] as const) {
      const art = resolveWallpaper(room, phase)
      expect(art).toMatchObject({ kind: 'image', phaseArt: true, scene: { kind: 'baked', base: folder } })
      expect(art.src).toBe(`${folder}poster-${phase}.webp`)
    }
    // Set to no hour, it is the dusk it was made at.
    expect(resolveWallpaper(room).src).toBe(`${folder}poster-dusk.webp`)
    expect(heldPhase({ ...room, followDaylight: false })).toBe('dusk')
  })

  // The desktop installer's "3D rooms" box leaves out every wallpapers\*-3d folder (windows/hooks.nsh),
  // and the app asks that folder whether the room is there (installedRooms.ts).
  it('keeps its files in a folder of its own, named for it and ending in -3d', () => {
    expect(getPreset(id)?.scene).toBe(`wallpapers/${id}/`)
    expect(id).toMatch(/-3d$/)
  })

  it('hosts its own weather: every kind, no window regions for the flat layer', () => {
    const { weather } = resolveWallpaper(room)
    expect(weather?.regions).toEqual([])
    expect(weather?.supported).toEqual(['rain', 'snow', 'thunder', 'cloudy', 'sunny'])
  })

  it('has a face for the dashboard and every module but the clock, on its object and inside the picture', () => {
    const { faces } = resolveWallpaper(room, 'day')
    // The clock tells the time: nothing is written on it.
    const written = room.hotspots.filter((hotspot) => hotspot.target !== 'schedule')
    expect(Object.keys(faces ?? {}).sort()).toEqual(written.map((hotspot) => hotspot.target).sort())
    for (const hotspot of written) {
      const face = faces![hotspot.target]
      // The box of ideas only says how many are in it: its label is small.
      expect(face.count).toBe(hotspot.target === 'ideas' ? true : undefined)
      expect(face.w).toBeGreaterThan(100)
      expect(face.h).toBeGreaterThan(face.count ? 45 : 100)
      for (const [x, y] of face.quad) {
        // A face is part of its object: within the hotspot's outline (a point of slack for rounding).
        expect(x).toBeGreaterThanOrEqual(hotspot.x - 1)
        expect(x).toBeLessThanOrEqual(hotspot.x + hotspot.w + 1)
        expect(y).toBeGreaterThanOrEqual(hotspot.y - 1)
        expect(y).toBeLessThanOrEqual(hotspot.y + hotspot.h + 1)
        // And well inside the picture: the camera leans, and a face at its very edge would slide out.
        expect(x).toBeGreaterThan(1.5)
        expect(x).toBeLessThan(98)
      }
      // Corners clockwise from the top left.
      const [topLeft, topRight, bottomRight, bottomLeft] = face.quad
      expect(topRight[0]).toBeGreaterThan(topLeft[0])
      expect(bottomRight[1]).toBeGreaterThan(topRight[1])
      expect(bottomLeft[0]).toBeLessThan(bottomRight[0])
    }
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

  it("fills the hours in the names' order, not the order the files arrived in", () => {
    // Windows hands back a Shift-click selection of 1 to 3 starting with the last one clicked.
    expect(assignArt(['room 3.jpg', 'room 1.jpg', 'room 2.jpg'])).toEqual({
      main: 1,
      phases: { dusk: 2, night: 0 },
      unused: [],
    })
    expect(assignArt(['room 10.jpg', 'room 2.jpg', 'room 9.jpg'])).toEqual({
      main: 1,
      phases: { dusk: 2, night: 0 },
      unused: [],
    })
  })

  it('leaves out a second picture for an hour, and any beyond three', () => {
    expect(assignArt(['day.png', 'day-2.png', 'a.png', 'b.png', 'c.png'])).toEqual({
      main: 0,
      phases: { dusk: 2, night: 3 },
      unused: [1, 4],
    })
  })
})

describe("a custom room's art", () => {
  it('weighs its main picture and every version, as files', () => {
    expect(roomArtBytes({})).toBe(0)
    // 8 base64 characters are 6 bytes.
    const eight = 'data:image/png;base64,AAAAAAAA'
    expect(roomArtBytes({ customWallpaper: eight })).toBe(6)
    // A version that is the main picture again is stored again.
    expect(roomArtBytes({ customWallpaper: eight, customByPhase: { dusk: eight, night: eight } })).toBe(18)
  })

  it("takes a version of the main picture's shape, give or take 2%", () => {
    expect(sameShape(16 / 9, 16 / 9)).toBe(true)
    expect(sameShape(1919 / 1080, 16 / 9)).toBe(true)
    expect(sameShape(16 / 10, 16 / 9)).toBe(false)
    expect(sameShape(9 / 16, 16 / 9)).toBe(false)
  })
})

describe("a 3D room of the user's own", () => {
  const eight = 'AAAAAAAA'
  const model: RoomModel = {
    id: 'upload-1',
    name: 'den.glb',
    model: `data:model/gltf-binary;base64,${eight}`,
    posters: { day: `data:image/webp;base64,${eight}`, dusk: 'data:image/webp;base64,DUSK', night: 'data:image/webp;base64,NITE' },
    hotspots: [{ id: 'model-tasks', target: 'tasks', x: 10, y: 20, w: 12, h: 18 }],
    faces: { tasks: { w: 150, h: 200, dark: ['night'], quad: [[11, 21], [21, 21], [21, 37], [11, 37]] } },
  }
  const room: RoomConfig = { ...defaultRoomConfig, wallpaperId: CUSTOM_3D, customRoom: model, hotspots: model.hotspots }

  it('is its model, drawn over the picture of it at the hour, with the faces its check measured', () => {
    expect(resolveWallpaper(room, 'night')).toEqual({
      src: model.posters.night,
      aspect: 16 / 9,
      kind: 'image',
      phaseArt: true,
      weather: { regions: [], supported: [] },
      scene: { kind: 'model', url: model.model, id: 'upload-1' },
      faces: model.faces,
    })
    // Set to no hour, it is shown by day.
    expect(resolveWallpaper(room).src).toBe(model.posters.day)
    expect(heldPhase({ ...room, followDaylight: false })).toBe('day')
    expect(ownArt(room)).toBe('model')
  })

  it('falls back to the first preset when the model is gone', () => {
    const gone: RoomConfig = { ...defaultRoomConfig, wallpaperId: CUSTOM_3D }
    expect(ownArt(gone)).toBeUndefined()
    expect(resolveWallpaper(gone).src).toBe(wallpaperPresets[0].src)
    expect(resolveWallpaper(gone).scene).toBeUndefined()
  })

  it('is kept, unshown, while the room is on another wallpaper', () => {
    const elsewhere = withPreset(room, 'study-loft')
    expect(elsewhere.customRoom).toBe(model)
    expect(ownArt(elsewhere)).toBeUndefined()
    expect(ownArt(custom)).toBe('picture')
  })

  it("weighs with the room's other art: the model and its three pictures", () => {
    // 8 base64 characters are 6 bytes; the dusk and night pictures here are 4 characters, 3 bytes, each.
    expect(roomArtBytes({ customRoom: model })).toBe(6 + 6 + 3 + 3)
    expect(roomArtBytes({ customWallpaper: `data:image/png;base64,${eight}`, customRoom: model })).toBe(24)
  })
})
