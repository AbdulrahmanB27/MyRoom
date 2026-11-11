import { DAY_STARTS, DUSK_STARTS, NIGHT_STARTS, THEME_DARK_STARTS, type DayPhase } from '@/core/theme/daylight'
import type { AppliedTheme } from '@/core/theme/themeStore'
import type { ThemeMode } from '@/core/types'
import { DAY_PHASES, getPreset, heldPhase, resolveWallpaper, wallpaperPresets } from './presets'
import type { ClearGlass, RoomConfig } from './roomConfig'

/**
 * The room's look for the Windows taskbar and Start menu: what the desktop
 * app writes to %APPDATA%\MyRoom\taskbar-theme.json for the MyRoom
 * Windhawk mods (desktop/src-tauri/src/taskbar.rs, docs/WINDHAWK.md).
 * Pure: the room's state in, the file's looks out. A room that follows
 * the clock gives a schedule — one look from each hour's start — so the
 * mods switch by themselves while the wallpaper's page is paused behind a
 * maximized window, which is exactly when the taskbar is what shows.
 */

/** One look, exactly as the file has it. */
export interface TaskbarLookEntry {
  /** Minutes after local midnight it starts; the latest start at or before now is in force, wrapping round. */
  from: number
  /** The hour it is for — or 'clear', the glass over the desktop's own picture. */
  phase: DayPhase | 'clear'
  /** Light icons and text on a dark tint. */
  dark: boolean
  /** The blur's colour, #RRGGBB, and how much of it covers what is behind. */
  tint: string
  tintOpacity: number
  /** The solid colour when transparency effects are off, #RRGGBB. */
  fallback: string
  /** Labels, the clock, tray glyphs. */
  ink: string
  /** The running-app indicator. */
  accent: string
  /** The top hairline, #AARRGGBB. */
  edge: string
  blur: number
  /** The task buttons' corners, in pixels. */
  radius: number
}

export interface TaskbarLook {
  enabled: boolean
  looks: TaskbarLookEntry[]
}

// ---- colour maths -------------------------------------------------------

export type Rgb = [r: number, g: number, b: number]

export function parseHex(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1, 7), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

const byte = (value: number) =>
  Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase()

export function toHex([r, g, b]: Rgb): string {
  return `#${byte(r)}${byte(g)}${byte(b)}`
}

/** #AARRGGBB, the file's form for a colour with its own alpha. */
export function toArgb(colour: Rgb, alpha: number): string {
  return `#${byte(alpha * 255)}${toHex(colour).slice(1)}`
}

/** `a` moved toward `b` by `t` (0 = a, 1 = b). */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

const channel = (value: number) => {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** The room's two inks (src/styles/index.css: --color-room-ink, --color-ink). */
export const LIGHT_INK: Rgb = parseHex('#f3e7d3')
export const DARK_INK: Rgb = parseHex('#32291e')
const BLACK: Rgb = [0, 0, 0]
const WHITE: Rgb = [255, 255, 255]
/** The accents when the art has no vivid hue: the room's lamp glow, and the focus amber that reads on paper. */
const LAMP: Rgb = parseHex('#ffb95e')
const AMBER: Rgb = parseHex('#9a6a10')

/** Whether a colour wants light ink on it (a dark look) rather than dark ink. */
export function prefersDark(colour: Rgb): boolean {
  return contrast(colour, LIGHT_INK) >= contrast(colour, DARK_INK)
}

const STEPS = 25

/**
 * `colour` taken toward black (`dark`) or white, in small steps, until
 * `ink` on it reaches `target` — the same hue, only as deep or as pale as
 * it needs to be.
 */
export function deepen(colour: Rgb, ink: Rgb, target: number, dark: boolean): Rgb {
  const toward = dark ? BLACK : WHITE
  for (let step = 0; step <= STEPS; step++) {
    const next = mix(colour, toward, step / STEPS)
    if (contrast(next, ink) >= target) return next
  }
  return toward
}

/** A tint is never less than a veil, and never so much that the room doesn't show through. */
export const MIN_TINT_OPACITY = 0.45
export const MAX_TINT_OPACITY = 0.9

/**
 * The least of the tint that keeps `ink` readable (`target`) over what the
 * blur may have behind it at its worst — the lightest of the art under a
 * dark look, the darkest under a light one.
 */
export function tintOpacityFor(tint: Rgb, behind: Rgb, ink: Rgb, target = 4.5): number {
  for (let percent = MIN_TINT_OPACITY * 100; percent <= MAX_TINT_OPACITY * 100; percent += 1) {
    if (contrast(mix(behind, tint, percent / 100), ink) >= target) return percent / 100
  }
  return MAX_TINT_OPACITY
}

/** An accent that still reads as a mark (3:1, WCAG's for non-text) on `against`. */
export function readableAccent(accent: Rgb, against: Rgb, target = 3): Rgb {
  if (contrast(accent, against) >= target) return accent
  const toward = prefersDark(against) ? WHITE : BLACK
  for (let step = 1; step <= STEPS; step++) {
    const next = mix(accent, toward, step / STEPS)
    if (contrast(next, against) >= target) return next
  }
  return toward
}

// ---- the art's own colours ---------------------------------------------

/** What a picture shows along its bottom, where the taskbar sits, and its strongest colour. */
export interface ArtColours {
  /** The bottom band's weighted average: most of what the blur has behind it. */
  base: Rgb
  /** The band's light and dark ends (its 90th and 10th percentile by luminance): the worst the blur may meet. */
  light: Rgb
  dark: Rgb
  /** The picture's most present vivid hue, if it has one. */
  accent?: Rgb
}

/** Where the bottom band starts, as a share of the height: the taskbar's blur sees the lowest part of the art. */
const BAND_FROM = 0.6
const HUE_BUCKETS = 12

function hsv([r, g, b]: Rgb): [hue: number, saturation: number, value: number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  let hue = 0
  if (delta > 0) {
    if (max === r) hue = ((g - b) / delta + 6) % 6
    else if (max === g) hue = (b - r) / delta + 2
    else hue = (r - g) / delta + 4
  }
  return [hue / 6, max === 0 ? 0 : delta / max, max / 255]
}

/**
 * A picture's colours, from its pixels drawn small (RGBA, row by row —
 * what a canvas's getImageData gives). The band's rows weigh more the
 * lower they are; the accent is the hue bucket with the most saturated,
 * bright pixels in the whole picture, averaged.
 */
export function artColours(pixels: ArrayLike<number>, width: number, height: number): ArtColours {
  const first = Math.min(height - 1, Math.floor(height * BAND_FROM))
  const band: { colour: Rgb; weight: number; luminance: number }[] = []
  const sum: Rgb = [0, 0, 0]
  let total = 0
  const buckets = Array.from({ length: HUE_BUCKETS }, () => ({ sum: [0, 0, 0] as Rgb, weight: 0 }))
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      if (pixels[at + 3] < 128) continue
      const colour: Rgb = [pixels[at], pixels[at + 1], pixels[at + 2]]
      if (y >= first) {
        const weight = (y - first + 1) / (height - first)
        band.push({ colour, weight, luminance: luminance(colour) })
        for (let i = 0; i < 3; i++) sum[i] += colour[i] * weight
        total += weight
      }
      const [hue, saturation, value] = hsv(colour)
      if (saturation < 0.25 || value < 0.25) continue
      const bucket = buckets[Math.floor(hue * HUE_BUCKETS) % HUE_BUCKETS]
      const weight = saturation * saturation * value
      for (let i = 0; i < 3; i++) bucket.sum[i] += colour[i] * weight
      bucket.weight += weight
    }
  }
  if (total === 0) return { ...ROOM_AMBIENCE }
  band.sort((a, b) => a.luminance - b.luminance)
  const percentile = (share: number) => band[Math.min(band.length - 1, Math.floor(share * band.length))].colour
  const strongest = buckets.reduce((best, bucket) => (bucket.weight > best.weight ? bucket : best))
  // A hue only a few pixels have is a detail, not the picture's colour.
  const pixelsCounted = width * height
  const mean = (colour: Rgb, weight: number): Rgb => [
    Math.round(colour[0] / weight),
    Math.round(colour[1] / weight),
    Math.round(colour[2] / weight),
  ]
  return {
    base: mean(sum, total),
    light: percentile(0.9),
    dark: percentile(0.1),
    accent: strongest.weight > pixelsCounted * 0.02 ? mean(strongest.sum, strongest.weight) : undefined,
  }
}

/** For art that couldn't be read: the room's own ambience (index.css --color-room-bg, --color-room-wall, glow). */
export const ROOM_AMBIENCE: ArtColours = {
  base: parseHex('#1e1710'),
  light: parseHex('#362a1e'),
  dark: parseHex('#1e1710'),
  accent: LAMP,
}

/**
 * The colour the hour's scrim lays over art with no version of its own
 * for that hour (presets.ts phaseScrims) — the gradient's bottom stop,
 * where the taskbar is.
 */
const SCRIM_FLOOR: Record<DayPhase, { colour: Rgb; alpha: number } | undefined> = {
  day: undefined,
  dusk: { colour: [122, 46, 66], alpha: 0.22 },
  night: { colour: [5, 8, 22], alpha: 0.46 },
}

export function underScrim(colours: ArtColours, phase: DayPhase): ArtColours {
  const scrim = SCRIM_FLOOR[phase]
  if (!scrim) return colours
  const lay = (colour: Rgb) => mix(colour, scrim.colour, scrim.alpha)
  return {
    base: lay(colours.base),
    light: lay(colours.light),
    dark: lay(colours.dark),
    accent: colours.accent && lay(colours.accent),
  }
}

const BLUR = 18
const RADIUS = 8
/** The glass's hairlines (index.css --color-glass-edge, light and dark). */
const LIGHT_EDGE = toArgb(WHITE, 0.55)
const DARK_EDGE = toArgb(WHITE, 0.12)

/**
 * A look made from a picture's colours: light or dark by which ink reads
 * better on what is behind, the tint that colour deepened until the ink
 * on it reads at 7:1, as much of it as keeps 4.5:1 over the art's worst
 * spot, and the accent made to stand out from it.
 */
export function lookFromArt(colours: ArtColours, phase: DayPhase, from: number): TaskbarLookEntry {
  const dark = prefersDark(colours.base)
  const ink = dark ? LIGHT_INK : DARK_INK
  const tint = deepen(colours.base, ink, 7, dark)
  const tintOpacity = tintOpacityFor(tint, dark ? colours.light : colours.dark, ink)
  const fallback = mix(colours.base, tint, tintOpacity)
  const accent = readableAccent(colours.accent ?? (dark ? LAMP : AMBER), fallback)
  return {
    from,
    phase,
    dark,
    tint: toHex(tint),
    tintOpacity,
    fallback: toHex(fallback),
    ink: toHex(ink),
    accent: toHex(accent),
    edge: dark ? DARK_EDGE : LIGHT_EDGE,
    blur: BLUR,
    radius: RADIUS,
  }
}

// ---- the hand-tuned palettes ----------------------------------------------

type Palette = Omit<TaskbarLookEntry, 'from' | 'phase'>

/**
 * The Study Loft at its three hours (scripts/study-loft.mjs). Day: warm
 * paper in the window's white daylight, dark ink, the terracotta of the
 * pot. Dusk: the desk's shadowed walnut, the low gold sun on the edge.
 * Night: the plum dark under the desk once the lamps are on, the lamp's
 * amber, moonlight on the hairline. Each tint holds its ink at 7:1 or
 * more, over the art's dark floor as much as on its own.
 */
const STUDY_LOFT: Record<DayPhase, Palette> = {
  day: {
    dark: false,
    tint: '#F6ECDC',
    tintOpacity: 0.78,
    fallback: '#EFE3D0',
    ink: '#32291E',
    accent: '#A0522D',
    edge: LIGHT_EDGE,
    blur: BLUR,
    radius: RADIUS,
  },
  dusk: {
    dark: true,
    tint: '#3B2318',
    tintOpacity: 0.66,
    fallback: '#2E1B13',
    ink: '#F6E6CF',
    accent: '#F0A868',
    edge: toArgb(parseHex('#f0a868'), 0.2),
    blur: BLUR,
    radius: RADIUS,
  },
  night: {
    dark: true,
    tint: '#1E1721',
    tintOpacity: 0.7,
    fallback: '#1A141C',
    ink: '#F3E7D3',
    accent: '#FFC47A',
    edge: toArgb(parseHex('#a8bcf0'), 0.18),
    blur: BLUR,
    radius: RADIUS,
  },
}

/** Hand-tuned looks by preset id; a preset without one is read from its art like a custom picture. */
export const PRESET_LOOKS: Record<string, Record<DayPhase, Palette>> = { 'study-loft': STUDY_LOFT }

/**
 * Clear mode's glass as the desktop layer shows it — see-through, so the
 * see-through tints (index.css :root[data-backdrop='see-through'] and
 * the neutral glass's), with Windows' transparency off the solid
 * surfaces of `prefers-reduced-transparency`.
 */
export const CLEAR_GLASS: Record<'light' | 'dark' | 'neutral', Palette> = {
  light: {
    dark: false,
    tint: '#FFFDF8',
    tintOpacity: 0.82,
    fallback: '#FFFDF8',
    ink: '#32291E',
    accent: '#9A6A10',
    edge: LIGHT_EDGE,
    blur: BLUR,
    radius: RADIUS,
  },
  dark: {
    dark: true,
    tint: '#18140F',
    tintOpacity: 0.82,
    fallback: '#221C15',
    ink: '#F3E7D3',
    accent: '#E0B257',
    edge: DARK_EDGE,
    blur: BLUR,
    radius: RADIUS,
  },
  neutral: {
    dark: true,
    tint: '#1A1A1C',
    tintOpacity: 0.44,
    fallback: '#2B2B2E',
    ink: '#FFFFFF',
    accent: '#E0B257',
    edge: toArgb(WHITE, 0.24),
    blur: BLUR,
    radius: RADIUS,
  },
}

// ---- the room's schedule --------------------------------------------------

const PHASE_STARTS: Record<DayPhase, number> = { day: DAY_STARTS * 60, dusk: DUSK_STARTS * 60, night: NIGHT_STARTS * 60 }

/** One look the room needs: the hour it is named for, and the hour (if any) its art is shown at. */
interface RoomHour {
  phase: DayPhase
  shown: DayPhase | undefined
  from: number
}

/** The room's hours: each from its start while it follows the clock, else the one it holds, all day. */
function roomHours(config: RoomConfig): RoomHour[] {
  if (config.followDaylight) return DAY_PHASES.map((phase) => ({ phase, shown: phase, from: PHASE_STARTS[phase] }))
  return [{ phase: heldPhase(config), shown: config.fixedPhase, from: 0 }]
}

function handTuned(config: RoomConfig): Record<DayPhase, Palette> | undefined {
  if (config.wallpaperId === 'custom' && config.customWallpaper) return undefined
  return PRESET_LOOKS[(getPreset(config.wallpaperId) ?? wallpaperPresets[0]).id]
}

/** What the room's look needs read from its art — each picture or video once — before `taskbarLook` can give it. */
export function artToSample(config: RoomConfig, clear: boolean): { src: string; kind: 'image' | 'video' }[] {
  if (clear || handTuned(config)) return []
  const seen = new Map<string, 'image' | 'video'>()
  for (const hour of roomHours(config)) {
    const art = resolveWallpaper(config, hour.shown)
    seen.set(art.src, art.kind)
  }
  return [...seen].map(([src, kind]) => ({ src, kind }))
}

export interface TaskbarRoomState {
  config: RoomConfig
  /** Clear mode: the desktop's own picture behind glass. */
  clear: boolean
  glass: ClearGlass
  /** The app's theme setting (null until loaded) and what it resolves to now. */
  themeMode: ThemeMode | null
  appliedTheme: AppliedTheme
}

/**
 * The look for the room as it stands. Clear mode: its glass — neutral,
 * or light and dark with the app, switching at the daylight theme's hours
 * when the app follows them. The illustrated room: its palette (the Study
 * Loft's by hand, a custom picture's from `sampled`, by src), one look
 * per hour. Null while art it needs is still being read.
 */
export function taskbarLook(state: TaskbarRoomState, sampled: ReadonlyMap<string, ArtColours>): TaskbarLook | null {
  if (state.clear) {
    const at = (from: number, scheme: keyof typeof CLEAR_GLASS): TaskbarLookEntry => ({
      from,
      phase: 'clear',
      ...CLEAR_GLASS[scheme],
    })
    if (state.glass === 'neutral') return { enabled: true, looks: [at(0, 'neutral')] }
    if (state.themeMode === 'daylight') {
      return { enabled: true, looks: [at(DAY_STARTS * 60, 'light'), at(THEME_DARK_STARTS * 60, 'dark')] }
    }
    return { enabled: true, looks: [at(0, state.appliedTheme)] }
  }
  const palette = handTuned(state.config)
  const looks: TaskbarLookEntry[] = []
  for (const hour of roomHours(state.config)) {
    if (palette) {
      looks.push({ from: hour.from, phase: hour.phase, ...palette[hour.phase] })
      continue
    }
    const art = resolveWallpaper(state.config, hour.shown)
    const colours = sampled.get(art.src)
    if (!colours) return null
    looks.push(lookFromArt(hour.shown && !art.phaseArt ? underScrim(colours, hour.shown) : colours, hour.phase, hour.from))
  }
  return { enabled: true, looks }
}

/** The look in force at `minutes` after midnight: the latest start at or before it, wrapping round to the day's last. */
export function lookAt(looks: TaskbarLookEntry[], minutes: number): TaskbarLookEntry | undefined {
  const sorted = [...looks].sort((a, b) => a.from - b.from)
  return sorted.filter((look) => look.from <= minutes).at(-1) ?? sorted.at(-1)
}
