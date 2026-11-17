import type { RoomFace } from './faces'
import { CUSTOM_3D, DASHBOARD_TARGET, type RoomConfig, type RoomHotspot } from './roomConfig'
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

/** What draws a 3D room: a preset's baked scene (the folder its files are in), or a model someone uploaded (its file, as a URL). */
export type SceneSource = { kind: 'baked'; base: string } | { kind: 'model'; url: string; id: string }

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
  /**
   * A 3D room: the folder (ending with a slash) its scene's files are in.
   * `src` and `srcByPhase` are then still pictures of the scene from its
   * camera at rest — what shows until the scene is ready, in the editor,
   * and for good where it can't run — and the scene draws over them
   * (RoomSceneLayer), its code and files loaded only for a room that
   * shows this preset. It hosts its own weather: no `regions`.
   */
  scene?: string
  /**
   * A 3D room's faces: the sheet or screen each module's object shows its
   * widget on, as the camera at rest sees it (./faces). Keyed by the
   * module's id, or the dashboard's target.
   */
  faces?: Record<string, RoomFace>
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
 * The rooms in three dimensions, each built and lit in Blender
 * (scripts/room3d/rooms/<name>.py, docs/DEVELOPING.md → "The 3D rooms")
 * and drawn by one scene. A room is its folder: the model, its light at
 * each hour, and three still pictures of it from its camera at rest.
 * `hotspots` are each object's outline and `faces` each face's card from
 * there, as `build.py` prints them — paste them in when a room is rebuilt.
 */
function room3d(
  id: string,
  name: string,
  hotspots: Parameters<typeof spots>[0],
  faces: Record<string, RoomFace>,
  weather?: WeatherKind,
): WallpaperPreset {
  const folder = `wallpapers/${id}/`
  return {
    id,
    name,
    src: `${folder}poster-dusk.webp`,
    srcByPhase: { day: `${folder}poster-day.webp`, dusk: `${folder}poster-dusk.webp`, night: `${folder}poster-night.webp` },
    aspect: 16 / 9,
    defaultHotspots: spots(hotspots),
    // The weather falls outside the room's own window: none of it is the flat layer's.
    weather: { regions: [], supported: ['rain', 'snow', 'thunder', 'cloudy', 'sunny'], default: weather },
    scene: folder,
    faces,
  }
}

wallpaperPresets.push(
  // The loft again: brick, a steel window on the city.
  room3d(
    'study-loft-3d',
    'Study Loft 3D',
    [
      [DASHBOARD_TARGET, 55.63, 45.88, 18.43, 19.61], // the monitor
      ['tasks', 30.54, 55.95, 16.47, 22.32], // the to-do pad on its stand
      ['ideas', 7.1, 55.16, 21.36, 23.32], // the sketchbook, the card box and the jar of notes
      ['goals', 53.01, 8.97, 22.63, 28.48], // the cork board
      ['quotes', 3.53, 13.87, 12.54, 25.53], // the framed quote
      ['habits', 84.81, 42.31, 11.47, 24.31], // the habit clipboard
      ['calendar', 85.79, 10.98, 11.3, 25.7], // the wall calendar: it shows the day
      ['schedule', 74.79, 8.48, 11.4, 40.03], // the wall clock (it tells the time) and the planner under it
    ],
    {
      quotes: { w: 167, h: 231, quad: [[5.28, 15.89], [14.06, 15.89], [14.55, 37.44], [5.89, 37.44]] },
      goals: { w: 172, h: 213, quad: [[56.42, 13.52], [65.46, 13.52], [65.26, 33.47], [56.34, 33.47]] },
      schedule: { w: 171, h: 216, quad: [[76.21, 26.82], [85.19, 26.82], [84.73, 46.88], [75.87, 46.88]] },
      calendar: { w: 181, h: 192, quad: [[86.71, 18.01], [96.18, 18.01], [95.65, 35.97], [86.29, 35.97]] },
      habits: { w: 169, h: 223, quad: [[86.41, 44.93], [95.28, 44.93], [94.68, 65.34], [85.93, 65.34]] },
      [DASHBOARD_TARGET]: { w: 318, h: 184, quad: [[56.54, 47.19], [73.2, 47.19], [72.95, 64.03], [56.47, 64.03]] },
      tasks: { w: 151, h: 197, quad: [[33.38, 57.66], [41.09, 57.89], [40.15, 75.7], [32.13, 75.31]] },
      ideas: { w: 138, h: 184, quad: [[8.24, 56.43], [15.39, 56.27], [15.18, 72.81], [7.94, 73.08]] },
    },
  ),
  // A cabin in the woods: pine boards, a lantern, firs and snow peaks outside — and, unless told otherwise, snow.
  room3d(
    'pine-cabin-3d',
    'Pine Cabin 3D',
    [
      [DASHBOARD_TARGET, 22.22, 45.88, 18.48, 19.61],
      ['tasks', 43.74, 55.97, 16.65, 22.31],
      ['ideas', 5.69, 55.16, 9.15, 19.05],
      ['goals', 16.7, 10.7, 22.87, 28.42],
      ['quotes', 1.64, 14.73, 12.59, 25.5],
      ['habits', 85.25, 43.14, 11.48, 24.29],
      ['calendar', 86.23, 11.84, 11.3, 25.67],
      ['schedule', 41.7, 6.74, 10.93, 40.95],
    ],
    {
      quotes: { w: 167, h: 231, quad: [[3.41, 16.75], [12.18, 16.75], [12.7, 38.27], [4.05, 38.27]] },
      goals: { w: 172, h: 213, quad: [[20.31, 15.24], [29.34, 15.24], [29.6, 35.15], [20.69, 35.15]] },
      schedule: { w: 171, h: 216, quad: [[42.68, 25.97], [51.65, 25.97], [51.63, 46.05], [42.77, 46.05]] },
      calendar: { w: 181, h: 192, quad: [[87.16, 18.87], [96.63, 18.87], [96.09, 36.81], [86.73, 36.81]] },
      habits: { w: 169, h: 222, quad: [[86.86, 45.76], [95.72, 45.76], [95.12, 66.14], [86.37, 66.14]] },
      [DASHBOARD_TARGET]: { w: 318, h: 184, quad: [[23.08, 47.19], [39.74, 47.19], [39.85, 64.03], [23.37, 64.03]] },
      tasks: { w: 154, h: 200, quad: [[44.89, 57.87], [52.73, 57.67], [53.31, 75.34], [45.14, 75.67]] },
      ideas: { w: 138, h: 184, quad: [[6.85, 56.43], [14.01, 56.27], [13.78, 72.81], [6.53, 73.08]] },
    },
    'snow',
  ),
  // A studio by the sea: an arched window on the water, a model boat on the sill, bunting.
  room3d(
    'seaside-studio-3d',
    'Seaside Studio 3D',
    [
      [DASHBOARD_TARGET, 68.33, 45.88, 18.62, 22.61],
      ['tasks', 56.53, 55.96, 17.25, 22.32],
      ['ideas', 17.2, 55.17, 8.97, 19.0],
      ['goals', 2.75, 8.1, 23.24, 28.51],
      ['quotes', 1.86, 37.18, 12.42, 24.88],
      ['habits', 85.94, 43.14, 11.49, 24.29],
      ['calendar', 65.41, 11.84, 10.93, 25.67],
      ['schedule', 76.71, 4.77, 11.46, 40.03],
    ],
    {
      goals: { w: 172, h: 213, quad: [[13.12, 12.66], [22.16, 12.66], [22.52, 32.63], [13.59, 32.63]] },
      quotes: { w: 165, h: 227, quad: [[3.6, 39.1], [12.25, 39.1], [12.76, 60.01], [4.23, 60.01]] },
      calendar: { w: 181, h: 192, quad: [[66.1, 18.87], [75.56, 18.87], [75.27, 36.81], [65.91, 36.81]] },
      schedule: { w: 172, h: 217, quad: [[78.17, 23.0], [87.17, 23.0], [86.69, 43.15], [77.81, 43.15]] },
      habits: { w: 169, h: 222, quad: [[87.56, 45.76], [96.42, 45.76], [95.81, 66.14], [87.06, 66.14]] },
      [DASHBOARD_TARGET]: { w: 318, h: 184, quad: [[69.44, 47.19], [86.1, 47.19], [85.7, 64.03], [69.22, 64.03]] },
      tasks: { w: 151, h: 197, quad: [[57.48, 57.89], [65.2, 57.66], [66.39, 75.31], [58.35, 75.7]] },
      ideas: { w: 131, h: 175, quad: [[18.53, 56.28], [25.32, 56.41], [24.87, 73.05], [18.0, 72.84]] },
    },
  ),
)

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
 * The room shown on a preset (an unknown id: the first): that preset's
 * own hotspots come with it, unless it already is the room's.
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
  /** A 3D room's scene, drawn over the picture: a preset's (WallpaperPreset.scene) or an uploaded model. */
  scene?: SceneSource
  /** And its faces (WallpaperPreset.faces). */
  faces?: Record<string, RoomFace>
}

/**
 * The hour the room shows: the clock's while it follows daylight, else the
 * one it was set to — undefined for a room set to none (its base art).
 */
export function roomPhase(config: RoomConfig, clockPhase: DayPhase): DayPhase | undefined {
  return config.followDaylight ? clockPhase : config.fixedPhase
}

/**
 * The hour a room that doesn't follow the clock is shown at, for the
 * editor's Set time of day: the one it was set to, or — set to none, as an
 * older room may be — the hour its base art is (the loft's is dusk; a
 * custom picture untinted reads as day).
 */
export function heldPhase(config: RoomConfig): DayPhase {
  if (config.fixedPhase) return config.fixedPhase
  const preset = ownArt(config) ? undefined : (getPreset(config.wallpaperId) ?? wallpaperPresets[0])
  const base = preset && Object.entries(preset.srcByPhase ?? {}).find(([, src]) => src === preset.src)
  return base ? (base[0] as DayPhase) : 'day'
}

/**
 * The room shows art of the user's own — their picture or video, or their
 * 3D model — rather than a preset (or, with the art gone, the preset it
 * falls back to).
 */
export function ownArt(config: RoomConfig): 'picture' | 'model' | undefined {
  if (config.wallpaperId === 'custom' && config.customWallpaper) return 'picture'
  if (config.wallpaperId === CUSTOM_3D && config.customRoom) return 'model'
  return undefined
}

/** A custom picture's kind, from its data URL's own MIME type. */
export function artKind(dataUrl: string): 'image' | 'video' {
  return dataUrl.startsWith('data:video/') ? 'video' : 'image'
}

export const DAY_PHASES: DayPhase[] = ['day', 'dusk', 'night']

// Checked in this order, so a "midnight" is night and a "twilight" dusk.
const PHASE_WORDS: [DayPhase, RegExp][] = [
  ['night', /night|moon|dark/],
  ['dusk', /dusk|sunset|evening|golden|twilight/],
  ['day', /day|morning|noon|dawn|sunrise|afternoon|light/],
]

/** The hour a file's name says it is for (day, morning, noon · dusk, sunset, evening · night), if any. */
export function phaseFromName(name: string): DayPhase | undefined {
  const stem = name.toLowerCase().replace(/\.[a-z0-9]+$/, '')
  return PHASE_WORDS.find(([, words]) => words.test(stem))?.[0]
}

/** Several pictures chosen at once, as one room at its hours: indexes into the files. */
export interface ArtAssignment {
  /** The main picture: the day one (or, with none, the first used). */
  main: number
  /** Each hour's own version — the day's left out when it is the main picture. */
  phases: Partial<Record<DayPhase, number>>
  /** Files with no hour left for them. */
  unused: number[]
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/**
 * Assign pictures to the hours by their names; the ones whose names say
 * no hour fill the hours still empty, in the day's order — taken in their
 * names' order ("room 2" before "room 10"), not the order they arrived
 * in: Windows' file dialog hands a selection back starting with the file
 * last clicked.
 */
export function assignArt(names: string[]): ArtAssignment {
  const byPhase: Partial<Record<DayPhase, number>> = {}
  const unnamed: number[] = []
  const unused: number[] = []
  names.forEach((name, index) => {
    const phase = phaseFromName(name)
    if (!phase) unnamed.push(index)
    else if (byPhase[phase] === undefined) byPhase[phase] = index
    else unused.push(index)
  })
  unnamed.sort((a, b) => byName.compare(names[a], names[b]) || a - b)
  for (const phase of DAY_PHASES) {
    if (byPhase[phase] === undefined && unnamed.length > 0) byPhase[phase] = unnamed.shift()
  }
  unused.push(...unnamed)
  const main = byPhase.day ?? Math.min(...Object.values(byPhase))
  const phases = { ...byPhase }
  if (phases.day === main) delete phases.day
  return { main, phases, unused: unused.sort((a, b) => a - b) }
}

/**
 * The most a custom room's pictures and videos may weigh together — the
 * main one and every hour's version, and a 3D room's model with them.
 * They live in the room's settings record as data URLs, which every
 * settings read carries and every save of the companion's store writes
 * out whole.
 */
export const MAX_ROOM_ART_BYTES = 100 * 1024 * 1024

/** About what a custom room's art weighs as files (a data URL is base64: 4 characters for 3 bytes). */
export function roomArtBytes(config: Pick<RoomConfig, 'customWallpaper' | 'customByPhase' | 'customRoom'>): number {
  const room = config.customRoom
  const urls = [
    config.customWallpaper,
    ...DAY_PHASES.map((phase) => config.customByPhase?.[phase]),
    room?.model,
    ...DAY_PHASES.map((phase) => room?.posters[phase]),
  ]
  return urls.reduce((sum, url) => sum + (url ? Math.ceil(((url.length - url.indexOf(',') - 1) * 3) / 4) : 0), 0)
}

/** Whether an hour's version has its main picture's shape (width over height, within 2%): stretched otherwise. */
export function sameShape(aspect: number, mainAspect: number): boolean {
  return Math.abs(aspect / mainAspect - 1) <= 0.02
}

/**
 * Pick the artwork for an hour (roomPhase); without one the base art is
 * used untinted.
 */
export function resolveWallpaper(config: RoomConfig, phase?: DayPhase): ResolvedWallpaper {
  if (config.wallpaperId === 'custom' && config.customWallpaper) {
    const phaseSrc = phase ? config.customByPhase?.[phase] : undefined
    return {
      src: phaseSrc ?? config.customWallpaper,
      aspect: config.customAspect ?? 16 / 9,
      // A version for an hour may be a video over a still picture, or the other way round.
      kind: phaseSrc ? artKind(phaseSrc) : (config.customKind ?? 'image'),
      phaseArt: Boolean(phaseSrc),
    }
  }
  if (config.wallpaperId === CUSTOM_3D && config.customRoom) {
    const room = config.customRoom
    return {
      // Its own light changes with the hour: a picture of it for each.
      src: room.posters[phase ?? 'day'],
      aspect: 16 / 9,
      kind: 'image',
      phaseArt: true,
      // A model has no window of ours to put weather behind.
      weather: { regions: [], supported: [] },
      scene: { kind: 'model', url: room.model, id: room.id },
      faces: room.faces,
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
    scene: preset.scene ? { kind: 'baked', base: preset.scene } : undefined,
    faces: preset.faces,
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
