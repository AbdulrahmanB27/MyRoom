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
 * Kept per screen, and on the device: what covers a screen's edges is
 * that screen's own, and the room is shared by every screen of every PC
 * that shows it (a laptop following a PC's room included) — so the
 * margins are no part of the room's settings. They live in this device's
 * own storage (`localStorage`, which the app's window and its wallpaper
 * layers share): each screen's under the monitor key the desktop app
 * tells its page, and one set for every screen without its own. Until
 * 0.1.19 they were in the shared settings and followed the room from PC
 * to PC: a device that has none of its own yet takes those over, once.
 */
export interface StoredMargins {
  /** For every screen of this device without margins of its own. */
  shared: WallpaperMargins
  /** Each screen's own, by monitor key. */
  screens: Record<string, WallpaperMargins>
}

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
 * What is stored once the screen `monitor` has new margins: that screen's
 * own (every other screen's kept) — or, with no screen to name (the app's
 * window, a browser tab), the ones for every screen without its own.
 */
export function withMargins(stored: StoredMargins, monitor: string | undefined, margins: WallpaperMargins): StoredMargins {
  const next = readMargins(margins)
  return monitor ? { shared: stored.shared, screens: { ...stored.screens, [monitor]: next } } : { shared: next, screens: stored.screens }
}

/** Where this device keeps its margins. */
const DEVICE_KEY = 'myroom.margins'

/** This device's margins as it stored them, or undefined when it never has (or can't keep anything). */
export function readDeviceMargins(raw: string | null): StoredMargins | undefined {
  if (raw === null) return undefined
  try {
    const value = JSON.parse(raw) as { shared?: unknown; screens?: unknown } | null
    return { shared: readMargins(value?.shared), screens: readScreenMargins(value?.screens) }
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

export const useWallpaperMargins = create<WallpaperMarginsState>((set) => ({
  shared: NO_MARGINS,
  screens: {},
  margins: NO_MARGINS,
  setStored: (shared, screens) =>
    set((state) => ({ shared, screens, margins: screenMargins({ shared, screens }, state.monitor) })),
  setMonitor: (monitor) => set((state) => ({ monitor, margins: screenMargins(state, monitor) })),
}))

/** New margins for the screen `monitor`: shown at once (the frame follows) and kept on this device. */
export function setMargins(monitor: string | undefined, margins: WallpaperMargins): void {
  const { shared, screens, setStored } = useWallpaperMargins.getState()
  const next = withMargins({ shared, screens }, monitor, margins)
  setStored(next.shared, next.screens)
  saveDevice(next)
}

/**
 * A device with no margins of its own yet takes over the ones the room's
 * settings carried until 0.1.19 — its screens keep what they had — and
 * from then on the settings' are never read again here.
 */
const takeOver = (settings: AppSettings) => {
  if (loadDevice()) return
  const stored = { shared: readMargins(settings.wallpaperMargins), screens: readScreenMargins(settings.screenMargins) }
  saveDevice(stored)
  useWallpaperMargins.getState().setStored(stored.shared, stored.screens)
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
      if (stored) useWallpaperMargins.getState().setStored(stored.shared, stored.screens)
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
