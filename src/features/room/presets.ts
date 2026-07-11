import { DASHBOARD_TARGET, type RoomConfig, type RoomHotspot } from './roomConfig'

export interface WallpaperPreset {
  id: string
  name: string
  src: string
  /** Intrinsic aspect ratio (SVG <img> elements don't always report one). */
  aspect: number
  /** Hotspots aligned to this artwork, in percent of the image. */
  defaultHotspots: RoomHotspot[]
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
    aspect: 1920 / 1080,
    defaultHotspots: spots([
      [DASHBOARD_TARGET, 51.8, 47.6, 14.9, 20.0], // monitor
      ['tasks', 35.4, 58.5, 11.4, 7.5], // notepad
      ['goals', 77.8, 39.3, 16.3, 24.3], // pinboard
      ['quotes', 81.0, 67.6, 9.8, 12.6], // framed quote
      ['ideas', 7.3, 44.4, 14.1, 14.8], // card box on shelf
      ['habits', 9.3, 27.6, 8.0, 16.1], // wall calendar
    ]),
  },
  {
    id: 'sunset-loft',
    name: 'Sunset Loft',
    src: 'wallpapers/sunset-loft.svg',
    aspect: 1920 / 1080,
    defaultHotspots: spots([
      [DASHBOARD_TARGET, 45.0, 64.8, 11.5, 8.3], // turntable
      ['tasks', 34.9, 73.7, 7.4, 5.6], // notebook
      ['ideas', 59.6, 71.3, 11.0, 8.0], // sketchbook + jar
      ['goals', 3.1, 16.7, 12.5, 20.6], // pinboard
      ['quotes', 4.3, 41.9, 10.2, 22.0], // poster
      ['habits', 86.0, 17.8, 8.9, 17.8], // calendar
    ]),
  },
  {
    id: 'cozy-library',
    name: 'Cozy Library',
    src: 'wallpapers/cozy-library.svg',
    aspect: 1920 / 1080,
    defaultHotspots: spots([
      [DASHBOARD_TARGET, 76.9, 51.4, 18.8, 15.5], // reading desk + screen
      ['tasks', 19.2, 62.0, 8.8, 6.5], // notebook on side table
      ['ideas', 4.5, 58.3, 9.9, 20.4], // card box
      ['goals', 46.9, 9.8, 11.3, 9.4], // roadmap board
      ['quotes', 31.0, 10.9, 9.2, 8.3], // framed quote
      ['habits', 61.5, 22.4, 8.2, 10.0], // calendar
    ]),
  },
]

export function getPreset(id: string): WallpaperPreset | undefined {
  return wallpaperPresets.find((preset) => preset.id === id)
}

export const defaultRoomConfig: RoomConfig = {
  wallpaperId: wallpaperPresets[0].id,
  hotspots: wallpaperPresets[0].defaultHotspots,
  showHints: true,
}

export function resolveWallpaper(config: RoomConfig): { src: string; aspect: number; kind: 'image' | 'video' } {
  if (config.wallpaperId === 'custom' && config.customWallpaper) {
    return {
      src: config.customWallpaper,
      aspect: config.customAspect ?? 16 / 9,
      kind: config.customKind ?? 'image',
    }
  }
  const preset = getPreset(config.wallpaperId) ?? wallpaperPresets[0]
  return { src: preset.src, aspect: preset.aspect, kind: 'image' }
}
