import { createSettingsService } from '@/core/settings/settingsService'
import type { StorageInterface } from '@/core/types'

/** What a hotspot opens: a module overlay or the widget dashboard. */
export type HotspotTarget = string

/** Region on the wallpaper, in percent of the room area (0–100). */
export interface RoomHotspot {
  id: string
  target: HotspotTarget
  x: number
  y: number
  w: number
  h: number
}

export interface RoomConfig {
  /** Preset id, or 'custom' when the user supplied their own image. */
  wallpaperId: string
  /** Data URL of the user-supplied wallpaper (only when wallpaperId === 'custom'). */
  customWallpaper?: string
  /** Aspect ratio of the custom wallpaper, measured at upload time. */
  customAspect?: number
  /** Custom wallpapers can be still images or looping videos. */
  customKind?: 'image' | 'video'
  /**
   * The wallpaper follows the clock: presets swap to their day/dusk/night
   * art, customs use per-phase variants below or an ambient tint.
   */
  followDaylight: boolean
  /** Optional per-phase custom art (same room, different hour). */
  customByPhase?: { day?: string; dusk?: string; night?: string }
  hotspots: RoomHotspot[]
  /** Faint outlines on interactive regions even without hover. */
  showHints: boolean
  /** Live clock centered in the dashboard (monitor) hotspot. Default on. */
  showClock?: boolean
  /**
   * Ambient weather: a fixed condition, or 'auto' following the real
   * local weather (Open-Meteo, keyless) at the coordinates below.
   * Unset = the wallpaper's own default (the midnight study rains).
   * Lives inside preset window regions; sparse full-scene on customs.
   */
  weatherMode?: WeatherMode
  weatherLat?: number
  weatherLon?: number
}

export type WeatherMode = 'off' | 'rain' | 'snow' | 'thunder' | 'cloudy' | 'sunny' | 'auto'

export const DASHBOARD_TARGET = 'dashboard'
const ROOM_SCOPE = 'room'

export function newHotspotId(): string {
  return crypto.randomUUID()
}

export function createRoomConfigService(storage: StorageInterface, defaults: RoomConfig) {
  const settings = createSettingsService(storage)
  return {
    async load(): Promise<RoomConfig> {
      const stored = await settings.getScoped(ROOM_SCOPE, defaults as unknown as Record<string, unknown>)
      return stored as unknown as RoomConfig
    },
    async save(config: RoomConfig): Promise<void> {
      await settings.updateScoped(ROOM_SCOPE, config as unknown as Record<string, unknown>)
    },
  }
}
