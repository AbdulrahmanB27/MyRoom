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
 * on top of the host's insets (core/runtime/WallpaperFrame) — of which a
 * screen may be told to leave out other apps' bars (`underBars`): the
 * room then reaches the edge underneath them.
 *
 * Kept per screen, and on the device: what covers a screen's edges is
 * that screen's own, and the room is shared by every screen of every PC
 * that shows it (a laptop following a PC's room included) — so the
 * margins are no part of the room's settings. They live in this device's
 * own storage (`localStorage`, which the app's window and its wallpaper
 * layers share): each screen's under the monitor key the desktop app
 * tells its page, and one set for every screen without its own. Until
 * 0.1.19 they were in the shared settings and followed the room from PC
 * to PC: a device that has none of its own yet keeps the ones set for its
 * own screens there, and never the ones that were for every screen of
 * every PC.
 */
export interface StoredMargins {
  /** For every screen of this device without margins of its own. */
  shared: WallpaperMargins
  /** Each screen's own, by monitor key. */
  screens: Record<string, WallpaperMargins>
  /** The screens, by monitor key, whose room runs under other apps' bars instead of stopping at them. */
  underBars: string[]
}

interface WallpaperMarginsState {
  /** What this device keeps. */
  stored: StoredMargins
  /** This page's screen, when the desktop app said which. */
  monitor?: string
  /** This page's screen's margins: what WallpaperFrame applies. */
  margins: WallpaperMargins
  /** Whether this page's screen runs under other apps' bars. */
  underBars: boolean
  setStored: (stored: StoredMargins) => void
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
  stored: Pick<StoredMargins, 'shared' | 'screens'>,
  monitor: string | undefined,
): WallpaperMargins {
  return monitor && Object.hasOwn(stored.screens, monitor) ? stored.screens[monitor] : stored.shared
}

/**
 * What is stored once the screen `monitor` has new margins: that screen's
 * own (every other screen's kept) — or, with no screen to name (the app's
 * window, a browser tab), the ones for every screen without its own.
 */
export function withMargins(stored: StoredMargins, monitor: string | undefined, margins: WallpaperMargins): StoredMargins {
  const next = readMargins(margins)
  return monitor ? { ...stored, screens: { ...stored.screens, [monitor]: next } } : { ...stored, shared: next }
}

/** What is stored once the screen `monitor` is to run under other apps' bars, or to stop at them. */
export function withUnderBars(stored: StoredMargins, monitor: string, under: boolean): StoredMargins {
  const others = stored.underBars.filter((key) => key !== monitor)
  return { ...stored, underBars: under ? [...others, monitor] : others }
}

/** Where this device keeps its margins. */
const DEVICE_KEY = 'myroom.margins'

/** This device's margins as it stored them, or undefined when it never has (or can't keep anything). */
export function readDeviceMargins(raw: string | null): StoredMargins | undefined {
  if (raw === null) return undefined
  try {
    const value = JSON.parse(raw) as { shared?: unknown; screens?: unknown; underBars?: unknown } | null
    const underBars = Array.isArray(value?.underBars) ? value.underBars.filter((key) => typeof key === 'string') : []
    return { shared: readMargins(value?.shared), screens: readScreenMargins(value?.screens), underBars }
  } catch {
    return undefined
  }
}

function loadDevice(): StoredMargins | undefined {
  try {
    return readDeviceMargins(localStorage.getItem(DEVICE_KEY))
  } catch {
    return undefined
  }
}

function saveDevice(stored: StoredMargins): void {
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(stored))
  } catch {
    // Storage blocked: the margins hold for this page's life.
  }
}

const NONE: StoredMargins = { shared: NO_MARGINS, screens: {}, underBars: [] }

/** What a screen's page follows of what is stored. */
const forScreen = (stored: StoredMargins, monitor: string | undefined) => ({
  margins: screenMargins(stored, monitor),
  underBars: monitor !== undefined && stored.underBars.includes(monitor),
})

export const useWallpaperMargins = create<WallpaperMarginsState>((set) => ({
  stored: NONE,
  margins: NO_MARGINS,
  underBars: false,
  setStored: (stored) => set((state) => ({ stored, ...forScreen(stored, state.monitor) })),
  setMonitor: (monitor) => set((state) => ({ monitor, ...forScreen(state.stored, monitor) })),
}))

/** Shown at once (the frame follows), and kept on this device. */
function keep(stored: StoredMargins): void {
  useWallpaperMargins.getState().setStored(stored)
  saveDevice(stored)
}

/** New margins for the screen `monitor`. */
export function setMargins(monitor: string | undefined, margins: WallpaperMargins): void {
  keep(withMargins(useWallpaperMargins.getState().stored, monitor, margins))
}

/** Whether the screen `monitor` runs under other apps' bars. */
export function setUnderBars(monitor: string, under: boolean): void {
  keep(withUnderBars(useWallpaperMargins.getState().stored, monitor, under))
}

/**
 * What a device with nothing stored keeps of the margins the room's
 * settings carried until 0.1.19: those set for screens — each its own
 * device's, by a key no other has. The ones that were for every screen
 * came from whichever PC set them last, and stay behind.
 */
export function leftOver(settings: Pick<AppSettings, 'screenMargins'>): StoredMargins {
  return { ...NONE, screens: readScreenMargins(settings.screenMargins) }
}

/** A device with no margins of its own yet takes those over, once; the settings' are never read again here. */
const takeOver = (settings: AppSettings) => {
  if (!loadDevice()) keep(leftOver(settings))
}

/**
 * Shows this device's margins, follows them as a sibling window changes
 * them (the app's window, where Settings is comfortable, and each
 * screen's wallpaper share the storage), and which screen this page is
 * on; mounted by RuntimeProvider.
 */
export function useWallpaperMarginsController(storage: StorageInterface): void {
  useEffect(() => {
    const show = () => {
      const stored = loadDevice()
      if (stored) useWallpaperMargins.getState().setStored(stored)
    }
    show()
    const follow = (event: StorageEvent) => {
      if (event.key === DEVICE_KEY) show()
    }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [])
  useAppSettingsMirror(storage, takeOver)
  const monitor = useHostProperties((state) => state.monitorKey)
  useEffect(() => useWallpaperMargins.getState().setMonitor(monitor), [monitor])
}
