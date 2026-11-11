/**
 * The shared clock behind everything that follows the time of day:
 * the daylight theme mode and the room's wallpaper phases.
 */

/** Wallpaper phase. Morning counts as day; dusk is the golden-hour band. */
export type DayPhase = 'day' | 'dusk' | 'night'

/** The hours each phase starts (also the taskbar's schedule, features/room/taskbarLook.ts). */
export const DAY_STARTS = 7 // 07:00 — the study wakes up
export const DUSK_STARTS = 17 // 17:00 — golden hour
export const NIGHT_STARTS = 20 // 20:00 — lamps on

export function dayPhase(now: Date = new Date()): DayPhase {
  const hour = now.getHours()
  if (hour >= NIGHT_STARTS || hour < DAY_STARTS) return 'night'
  if (hour >= DUSK_STARTS) return 'dusk'
  return 'day'
}

/**
 * The daylight theme flips later than the wallpaper starts its dusk —
 * reading in light mode through golden hour feels right; full dark
 * arrives with the evening.
 */
export const THEME_DARK_STARTS = 19 // 19:00

export function daylightTheme(now: Date = new Date()): 'light' | 'dark' {
  const hour = now.getHours()
  return hour >= THEME_DARK_STARTS || hour < DAY_STARTS ? 'dark' : 'light'
}
