import { useEffect } from 'react'
import { create } from 'zustand'
import { useHostProperties } from '../desktop/hostProperties'
import { useAppSettingsMirror } from './settingsService'
import type { AppSettings, StorageInterface, WallpaperMargins } from '../types'

/**
 * Extra edge space the app keeps clear when it is a wallpaper, mirroring
 * the persisted margins so the frame around every shell can read them
 * synchronously. Bars Windows knows about (taskbar, app bars) are reported
 * by the host as insets already; this is for anything else that covers an
 * edge — a floating dock, an info strip — or just breathing room. Applied
 * on top of the host's insets (core/runtime/WallpaperFrame).
 *
 * Kept per screen: what covers a screen's edges is that screen's own, and
 * the room is shared by every screen of every PC that shows it (a laptop
 * following a PC's room included). A screen's own margins sit under the
 * monitor key the desktop app tells its page (`AppSettings.screenMargins`);
 * `AppSettings.wallpaperMargins` is for every screen without its own.
 */
interface WallpaperMarginsState {
  /** For every screen without margins of its own. */
  shared: WallpaperMargins
  /** Each screen's own, by monitor key. */
  screens: Record<string, WallpaperMargins>
  /** This page's screen, when the desktop app said which. */
  monitor?: string
  /** This page's screen's margins: what WallpaperFrame applies. */
  margins: WallpaperMargins
  setStored: (shared: WallpaperMargins, screens: Record<string, WallpaperMargins>) => void
  setMonitor: (monitor: string | undefined) => void
}

export const NO_MARGINS: WallpaperMargins = { top: 0, right: 0, bottom: 0, left: 0 }
/** The most a margin may be, in CSS px. */
export const MAX_MARGIN = 600

const SIDES = ['top', 'right', 'bottom', 'left'] as const

/** One margin as stored: a whole number of px from 0 to MAX_MARGIN; anything else is 0. */
export function clampMargin(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(MAX_MARGIN, Math.round(number))) : 0
}

/** Margins as stored, whatever was stored: every side there, each clamped. */
export function readMargins(value: unknown): WallpaperMargins {
  const stored = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return Object.fromEntries(SIDES.map((side) => [side, clampMargin(stored[side])])) as unknown as WallpaperMargins
}

/** The screens' own margins as stored, read the same way. */
export function readScreenMargins(value: unknown): Record<string, WallpaperMargins> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const entries = Object.entries(value).filter(([key]) => key)
  return Object.fromEntries(entries.map(([key, entry]) => [key, readMargins(entry)]))
}

/**
 * The margins of the screen `monitor` (its key; undefined off the desktop
 * app's wallpaper): its own, else the shared ones.
 */
export function screenMargins(
  stored: { shared: WallpaperMargins; screens: Record<string, WallpaperMargins> },
  monitor: string | undefined,
): WallpaperMargins {
  return monitor && Object.hasOwn(stored.screens, monitor) ? stored.screens[monitor] : stored.shared
}

/**
 * What to write for new margins on the screen `monitor`: that screen's own
 * (every other screen's kept as stored now) — or, with no screen to name
 * (the app's window, a browser tab), the shared ones.
 */
export function marginsPatch(
  current: Pick<AppSettings, 'screenMargins'>,
  monitor: string | undefined,
  margins: WallpaperMargins,
): Partial<AppSettings> {
  const next = readMargins(margins)
  if (!monitor) return { wallpaperMargins: next }
  return { screenMargins: { ...readScreenMargins(current.screenMargins), [monitor]: next } }
}

export const useWallpaperMargins = create<WallpaperMarginsState>((set) => ({
  shared: NO_MARGINS,
  screens: {},
  margins: NO_MARGINS,
  setStored: (shared, screens) =>
    set((state) => ({ shared, screens, margins: screenMargins({ shared, screens }, state.monitor) })),
  setMonitor: (monitor) => set((state) => ({ monitor, margins: screenMargins(state, monitor) })),
}))

/**
 * New margins for the screen `monitor`, shown at once: the frame follows
 * before the write lands (the caller writes `marginsPatch`).
 */
export function showMargins(monitor: string | undefined, margins: WallpaperMargins): void {
  const { shared, screens, setStored } = useWallpaperMargins.getState()
  const next = readMargins(margins)
  if (monitor) setStored(shared, { ...screens, [monitor]: next })
  else setStored(next, screens)
}

const applyMargins = (settings: AppSettings) =>
  useWallpaperMargins
    .getState()
    .setStored(readMargins(settings.wallpaperMargins), readScreenMargins(settings.screenMargins))

/**
 * Mirrors the persisted margins (and follows changes from sibling windows),
 * and which screen this page is on; mounted by RuntimeProvider.
 */
export function useWallpaperMarginsController(storage: StorageInterface): void {
  useAppSettingsMirror(storage, applyMargins)
  const monitor = useHostProperties((state) => state.monitorKey)
  useEffect(() => useWallpaperMargins.getState().setMonitor(monitor), [monitor])
}
