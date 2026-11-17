import { afterEach, describe, expect, it, vi } from 'vitest'
import { installedRoom, lookForRoom, offeredPresets } from './installedRooms'
import { defaultRoomConfig, wallpaperPresets, withPreset } from './presets'

const answer = (status: number, body: string) => new Response(body, { status, headers: { 'content-type': 'text/plain' } })

afterEach(() => vi.unstubAllGlobals())

describe('whether a 3D room is installed', () => {
  it('is, when its folder answers with its own description', async () => {
    const fetched = vi.fn(async () => answer(200, '{"camera":{"hfov":53},"fx":{}}'))
    vi.stubGlobal('fetch', fetched)
    expect(await lookForRoom('wallpapers/pine-cabin-3d/')).toBe('here')
    expect(fetched).toHaveBeenCalledWith('wallpapers/pine-cabin-3d/room.json')
  })

  it('is not, when the folder is not there — or a server answers every path with the app itself', async () => {
    vi.stubGlobal('fetch', async () => answer(404, 'not found'))
    expect(await lookForRoom('wallpapers/pine-cabin-3d/')).toBe('absent')
    vi.stubGlobal('fetch', async () => answer(200, '<!doctype html><title>MyRoom</title>'))
    expect(await lookForRoom('wallpapers/pine-cabin-3d/')).toBe('absent')
    vi.stubGlobal('fetch', async () => answer(200, '[1, 2]'))
    expect(await lookForRoom('wallpapers/pine-cabin-3d/')).toBe('absent')
  })

  it('is not known, when the question could not be put at all', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await lookForRoom('wallpapers/pine-cabin-3d/')).toBeUndefined()
  })
})

describe('a room whose 3D preset was left out', () => {
  const cabin = withPreset(defaultRoomConfig, 'pine-cabin-3d')

  it('is shown on the first preset, with that preset’s own hotspots', () => {
    const shown = installedRoom({ ...cabin, showClock: false }, { 'pine-cabin-3d': 'absent' })
    expect(shown.wallpaperId).toBe(wallpaperPresets[0].id)
    expect(shown.hotspots).toBe(wallpaperPresets[0].defaultHotspots)
    // Everything else about the room is its own.
    expect(shown.showClock).toBe(false)
  })

  it('is itself while its preset is here, or not yet known', () => {
    expect(installedRoom(cabin, { 'pine-cabin-3d': 'here' })).toBe(cabin)
    expect(installedRoom(cabin, {})).toBe(cabin)
    expect(installedRoom(cabin, { 'seaside-studio-3d': 'absent' })).toBe(cabin)
    expect(installedRoom(defaultRoomConfig, { 'pine-cabin-3d': 'absent' })).toBe(defaultRoomConfig)
  })
})

describe('the wallpapers the editor offers', () => {
  it('are the drawn ones, and each 3D room once it is found here', () => {
    expect(offeredPresets({}).map((preset) => preset.id)).toEqual(['study-loft'])
    expect(offeredPresets({ 'study-loft-3d': 'here', 'pine-cabin-3d': 'absent' }).map((preset) => preset.id)).toEqual([
      'study-loft',
      'study-loft-3d',
    ])
    expect(offeredPresets({ 'study-loft-3d': 'here', 'pine-cabin-3d': 'here', 'seaside-studio-3d': 'here' })).toEqual(wallpaperPresets)
  })
})
