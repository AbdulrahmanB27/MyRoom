import { useEffect } from 'react'
import { create } from 'zustand'
import { wallpaperPresets, withPreset, type WallpaperPreset } from './presets'
import type { RoomConfig } from './roomConfig'

/**
 * Which of the 3D rooms are here. Their files — a model, its light, three
 * pictures, a few megabytes each — are a part of the app the desktop
 * installer can leave out ("3D rooms", ticked unless someone unticks it:
 * docs/COMPANION.md). A room whose folder is not there is not offered in
 * the editor, and a saved room that names one — set up on another PC, or
 * before the rooms were left out — shows the first preset instead.
 *
 * Nothing is asked about until it matters: the room that is shown, when it
 * is a 3D one, and all of them when the editor opens its list.
 */
export type Presence = 'here' | 'absent'

const useRooms = create<{ rooms: Record<string, Presence> }>(() => ({ rooms: {} }))
const asked = new Set<string>()

/**
 * A room is here when its folder answers with its own description. (Not
 * merely "200": a dev server answers any path with the app's page.) A
 * request that could not be made at all — offline, a companion out of
 * reach — says nothing either way.
 */
export async function lookForRoom(folder: string): Promise<Presence | undefined> {
  let response: Response
  try {
    response = await fetch(`${folder}room.json`)
  } catch {
    return undefined
  }
  if (!response.ok) return 'absent'
  try {
    const room: unknown = await response.json()
    return typeof room === 'object' && room !== null && 'camera' in room ? 'here' : 'absent'
  } catch {
    return 'absent'
  }
}

/** Ask, once each, whether these 3D presets' files are here. */
export function checkRooms(presets: WallpaperPreset[]): void {
  for (const preset of presets) {
    const folder = preset.scene
    if (!folder || asked.has(preset.id)) continue
    asked.add(preset.id)
    void lookForRoom(folder).then((presence) => {
      // Unanswered: asked again the next time it matters.
      if (presence === undefined) asked.delete(preset.id)
      else useRooms.setState((state) => ({ rooms: { ...state.rooms, [preset.id]: presence } }))
    })
  }
}

/** The room as it can be shown here: itself, or — its 3D preset's files left out — on the first preset. */
export function installedRoom(config: RoomConfig, rooms: Record<string, Presence>): RoomConfig {
  return rooms[config.wallpaperId] === 'absent' ? withPreset(config, wallpaperPresets[0].id) : config
}

/** The presets to offer: every drawn one, and the 3D ones found here. */
export function offeredPresets(rooms: Record<string, Presence>): WallpaperPreset[] {
  return wallpaperPresets.filter((preset) => !preset.scene || rooms[preset.id] === 'here')
}

/** `installedRoom`, asking about the room's preset when it is a 3D one. */
export function useInstalledRoom(config: RoomConfig): RoomConfig {
  const rooms = useRooms((state) => state.rooms)
  const preset = wallpaperPresets.find((candidate) => candidate.id === config.wallpaperId)
  const scene = preset?.scene
  useEffect(() => {
    if (preset && scene) checkRooms([preset])
  }, [preset, scene])
  return installedRoom(config, rooms)
}

/** `offeredPresets`, asking about every 3D preset: the editor's list. */
export function useOfferedPresets(): WallpaperPreset[] {
  const rooms = useRooms((state) => state.rooms)
  useEffect(() => checkRooms(wallpaperPresets), [])
  return offeredPresets(rooms)
}
