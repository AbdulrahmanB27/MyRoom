import { DASHBOARD_TARGET, type RoomConfig, type RoomHotspot } from './roomConfig'
import type { WeatherKind, WeatherRegion } from './WeatherLayer'
import type { DayPhase } from '@/core/theme/daylight'

/** What weather this artwork can host, and where. */
export interface PresetWeather {
  /** Window glass rects (percent) — where weather lives, behind the panes. */
  regions: WeatherRegion[]
  /** Conditions that fit the artwork. */
  supported: WeatherKind[]
  /** Played when the user hasn't chosen; also the unsupported-fallback. */
  default?: WeatherKind
}

export interface WallpaperPreset {
  id: string
  name: string
  src: string
  /** The same room at other hours; hotspots line up across all of them. */
  srcByPhase?: Partial<Record<DayPhase, string>>
  /** Intrinsic aspect ratio (SVG <img> elements don't always report one). */
  aspect: number
  /** Hotspots aligned to this artwork, in percent of the image. */
  defaultHotspots: RoomHotspot[]
  weather?: PresetWeather
}

function spots(list: [target: string, x: number, y: number, w: number, h: number][]): RoomHotspot[] {
  return list.map(([target, x, y, w, h], index) => ({ id: `preset-${target}-${index}`, target, x, y, w, h }))
}

/**
 * The bundled wallpaper: one study loft drawn at three hours, with a
 * hotspot map matching its artwork, so the room works the moment it
 * opens. Users can swap in their own image and map their own hotspots in
 * the room editor.
 */
export const wallpaperPresets: WallpaperPreset[] = [
  {
    id: 'study-loft',
    name: 'Study Loft',
    src: 'wallpapers/study-loft-dusk.svg',
    srcByPhase: {
      day: 'wallpapers/study-loft-day.svg',
      dusk: 'wallpapers/study-loft-dusk.svg',
      night: 'wallpapers/study-loft-night.svg',
    },
    aspect: 1920 / 1080,
    // Measured from the artwork's own geometry (SVG units on 1920×1080).
    defaultHotspots: spots([
      [DASHBOARD_TARGET, 57.29, 43.52, 15.63, 16.85], // monitor (bezel 1100,470 300×182): the clock sits on its screen
      ['tasks', 36.77, 67.04, 13.33, 8.7], // to-do pad
      ['ideas', 22.29, 57.22, 12.71, 17.04], // index-card box and the jar of notes
      ['goals', 56.88, 13.52, 15.42, 22.78], // cork board climbing to a summit
      ['quotes', 7.4, 18.15, 7.6, 21.85], // framed handwritten quote
      ['habits', 73.85, 29.44, 7.92, 14.81], // habit clipboard
      ['calendar', 83.33, 13.89, 8.13, 22.59], // wall calendar
      ['schedule', 73.96, 14.07, 7.29, 12.96], // wall clock
    ]),
    // The window glass (SVG rect 347,93 694×527), above the sill and the
    // card lifted out of the ideas box.
    weather: {
      regions: [{ x: 18.07, y: 8.61, w: 36.15, h: 48.8 }],
      supported: ['rain', 'snow', 'thunder', 'cloudy', 'sunny'],
    },
  },
]

/**
 * Presets that have been retired for the study loft. A room still saved
 * on one reads as the loft with the loft's own hotspots — the old ones
 * were mapped onto artwork that no longer ships. Applied on every read;
 * the stored room keeps the old id until it is next saved whole.
 */
const RETIRED_PRESETS = new Set(['midnight-study', 'sunset-loft', 'cozy-library'])

export function withCurrentPreset(config: RoomConfig): RoomConfig {
  return RETIRED_PRESETS.has(config.wallpaperId) ? withPreset(config, config.wallpaperId) : config
}

/**
 * The room shown on a preset (Wallpaper Engine's Room artwork forces one,
 * an unknown id the first): that preset's own hotspots come with it,
 * unless it already is the room's.
 */
export function withPreset(config: RoomConfig, id: string): RoomConfig {
  const preset = getPreset(id) ?? wallpaperPresets[0]
  return preset.id === config.wallpaperId
    ? config
    : { ...config, wallpaperId: preset.id, hotspots: preset.defaultHotspots }
}

export function getPreset(id: string): WallpaperPreset | undefined {
  return wallpaperPresets.find((preset) => preset.id === id)
}

export const defaultRoomConfig: RoomConfig = {
  wallpaperId: wallpaperPresets[0].id,
  hotspots: wallpaperPresets[0].defaultHotspots,
  followDaylight: true,
  showHints: true,
  showClock: true,
  // showLiveCards stays unset: effective default is per-wallpaper
  // (on for presets, off for customs) until the user chooses.
}

/**
 * A room no one has set up yet: clear, the glass dock over the desktop's
 * own picture (the owner's call for a fresh install, 2026-10-22). A room
 * that has been saved at all keeps `defaultRoomConfig` under its own
 * fields — unset `background` there still means the illustrated room. An
 * older dataset that never saved its room is given one at boot that says
 * illustrated (keepIllustratedRoom in src/core/storage/migrations.ts).
 */
export const firstRoomConfig: RoomConfig = { ...defaultRoomConfig, background: 'clear', clearLayout: 'dock' }

export interface ResolvedWallpaper {
  src: string
  aspect: number
  kind: 'image' | 'video'
  /** True when the art itself is phase-specific — no ambient tint needed. */
  phaseArt: boolean
  /** Preset weather rules; undefined = custom art (particle kinds, full scene). */
  weather?: PresetWeather
}

/**
 * Pick the artwork for right now. Pass `phase` only when the room
 * follows daylight; without it the base art is used untinted.
 */
export function resolveWallpaper(config: RoomConfig, phase?: DayPhase): ResolvedWallpaper {
  if (config.wallpaperId === 'custom' && config.customWallpaper) {
    const phaseSrc = phase ? config.customByPhase?.[phase] : undefined
    return {
      src: phaseSrc ?? config.customWallpaper,
      aspect: config.customAspect ?? 16 / 9,
      kind: config.customKind ?? 'image',
      phaseArt: Boolean(phaseSrc),
    }
  }
  const preset = getPreset(config.wallpaperId) ?? wallpaperPresets[0]
  const phaseSrc = phase ? preset.srcByPhase?.[phase] : undefined
  return {
    src: phaseSrc ?? preset.src,
    aspect: preset.aspect,
    kind: 'image',
    phaseArt: Boolean(phaseSrc),
    weather: preset.weather,
  }
}

/**
 * Ambient tint approximating the hour for art that has no true phase
 * variant (typically a single custom image). Day leaves it untouched.
 */
export const phaseScrims: Record<DayPhase, string | undefined> = {
  day: undefined,
  dusk: 'linear-gradient(180deg, rgb(255 153 80 / 0.12), rgb(122 46 66 / 0.22))',
  night: 'linear-gradient(180deg, rgb(10 16 38 / 0.34), rgb(5 8 22 / 0.46))',
}
