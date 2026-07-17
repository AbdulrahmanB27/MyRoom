import { DASHBOARD_TARGET, type RoomConfig, type RoomHotspot } from './roomConfig'
import type { WeatherKind, WeatherRegion } from './WeatherLayer'
import type { DayPhase } from '@/core/theme/daylight'

/** What weather this artwork can host, and where. */
export interface PresetWeather {
  /** Window glass rects (percent) — where weather lives, behind the panes. */
  regions: WeatherRegion[]
  /** Conditions that fit the artwork (no sun over the midnight study). */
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
 * Bundled wallpapers. Each ships with a hotspot map matching its own
 * artwork, so a preset works the moment it's selected. Users can swap in
 * their own image and map their own hotspots in the room editor.
 */
export const wallpaperPresets: WallpaperPreset[] = [
  {
    id: 'midnight-study',
    name: 'Midnight Study',
    src: 'wallpapers/midnight-study.svg',
    srcByPhase: {
      day: 'wallpapers/midnight-study-day.svg',
      dusk: 'wallpapers/midnight-study-dusk.svg',
      night: 'wallpapers/midnight-study.svg',
    },
    aspect: 1920 / 1080,
    defaultHotspots: spots([
      [DASHBOARD_TARGET, 51.8, 47.6, 14.9, 20.0], // monitor
      ['tasks', 35.4, 58.5, 11.4, 7.5], // notepad
      ['goals', 77.8, 39.3, 16.3, 24.3], // pinboard
      ['quotes', 81.0, 67.6, 9.8, 12.6], // framed quote
      ['ideas', 7.3, 44.4, 14.1, 14.8], // card box on shelf
      ['habits', 9.3, 27.6, 8.0, 16.1], // wall calendar
    ]),
    // The skylight glass (SVG rect 566,64 788×332 on 1920×1080). A rainy
    // night room by nature: rain is its resting state, sun never fits.
    weather: {
      regions: [{ x: 29.5, y: 5.9, w: 41.0, h: 30.8 }],
      supported: ['rain', 'snow', 'thunder', 'cloudy'],
      default: 'rain',
    },
  },
  {
    id: 'sunset-loft',
    name: 'Sunset Loft',
    src: 'wallpapers/sunset-loft.svg',
    srcByPhase: {
      day: 'wallpapers/sunset-loft-day.svg',
      dusk: 'wallpapers/sunset-loft.svg',
      night: 'wallpapers/sunset-loft-night.svg',
    },
    aspect: 1920 / 1080,
    defaultHotspots: spots([
      [DASHBOARD_TARGET, 45.0, 64.8, 11.5, 8.3], // turntable
      ['tasks', 34.9, 73.7, 7.4, 5.6], // notebook
      ['ideas', 59.6, 71.3, 11.0, 8.0], // sketchbook + jar
      ['goals', 3.1, 16.7, 12.5, 20.6], // pinboard
      ['quotes', 4.3, 41.9, 10.2, 22.0], // poster
      ['habits', 86.0, 17.8, 8.9, 17.8], // calendar
    ]),
    // The loft's floor-to-ceiling glass (SVG rect 372,72 1176×796).
    weather: {
      regions: [{ x: 19.4, y: 6.7, w: 61.2, h: 73.7 }],
      supported: ['rain', 'snow', 'thunder', 'cloudy', 'sunny'],
    },
  },
  {
    id: 'cozy-library',
    name: 'Cozy Library',
    src: 'wallpapers/cozy-library.svg',
    srcByPhase: {
      day: 'wallpapers/cozy-library.svg',
      dusk: 'wallpapers/cozy-library-dusk.svg',
      night: 'wallpapers/cozy-library-night.svg',
    },
    aspect: 1920 / 1080,
    defaultHotspots: spots([
      [DASHBOARD_TARGET, 76.9, 51.4, 18.8, 15.5], // reading desk + screen
      ['tasks', 19.2, 62.0, 8.8, 6.5], // notebook on side table
      ['ideas', 4.5, 58.3, 9.9, 20.4], // card box
      ['goals', 46.9, 9.8, 11.3, 9.4], // roadmap board
      ['quotes', 31.0, 10.9, 9.2, 8.3], // framed quote
      ['habits', 61.5, 22.4, 8.2, 10.0], // calendar
    ]),
    // The tall side window (SVG rect 56,140 212×450).
    weather: {
      regions: [{ x: 2.9, y: 13.0, w: 11.0, h: 41.7 }],
      supported: ['rain', 'snow', 'thunder', 'cloudy', 'sunny'],
    },
  },
]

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
