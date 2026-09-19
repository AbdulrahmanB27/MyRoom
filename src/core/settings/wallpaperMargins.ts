import { create } from 'zustand'
import { useAppSettingsMirror } from './settingsService'
import type { AppSettings, StorageInterface, WallpaperMargins } from '../types'
import { DEFAULT_APP_SETTINGS } from '../types'

/**
 * Extra edge space the app keeps clear when it is a wallpaper, mirroring
 * the persisted `AppSettings.wallpaperMargins` so the frame around every
 * shell can read it synchronously. Bars Windows knows about (taskbar,
 * app bars) are reported by the host as insets already; this is for
 * anything else that covers an edge — a floating dock, an info strip —
 * or just breathing room. Applied on top of the host's insets.
 */
interface WallpaperMarginsState {
  margins: WallpaperMargins
  setMargins: (margins: WallpaperMargins) => void
}

export const NO_MARGINS: WallpaperMargins = { top: 0, right: 0, bottom: 0, left: 0 }

export const useWallpaperMargins = create<WallpaperMarginsState>((set) => ({
  margins: DEFAULT_APP_SETTINGS.wallpaperMargins ?? NO_MARGINS,
  setMargins: (margins) => set({ margins }),
}))

const applyMargins = (settings: AppSettings) =>
  useWallpaperMargins.getState().setMargins({ ...NO_MARGINS, ...settings.wallpaperMargins })

/** Mirrors the persisted margins (and follows changes from sibling windows); mounted by RuntimeProvider. */
export function useWallpaperMarginsController(storage: StorageInterface): void {
  useAppSettingsMirror(storage, applyMargins)
}
