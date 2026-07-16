import { create } from 'zustand'

/**
 * Presentation overrides pushed from Wallpaper Engine's wallpaper
 * properties panel (see public/boot.js and scripts/make-wallpaper.mjs).
 * Transient by design: WE re-pushes all values on every load, so nothing
 * here touches stored settings — the app's own preferences stay intact
 * for every other context.
 */
interface WeOverridesState {
  /** Module ids whose hotspots/widgets the wallpaper hides. */
  hiddenModules: string[]
  /** Preset id forced by the WE panel; undefined = app setting. */
  wallpaperId?: string
  /** Safe-area strips (px) covered by desktop bars/taskbar. */
  insetTop: number
  insetBottom: number
  /** Monitor clock forced by the WE panel; undefined = app setting. */
  showClock?: boolean
  /** Live module cards forced by the WE panel; undefined = app setting. */
  showCards?: boolean
  /** Weather forced by the WE panel; undefined = app setting. */
  weatherMode?: 'off' | 'rain' | 'snow' | 'auto'
  weatherLat?: number
  weatherLon?: number
  setModuleHidden: (moduleId: string, hidden: boolean) => void
  setWallpaperId: (wallpaperId?: string) => void
  setInsets: (insets: { top?: number; bottom?: number }) => void
  setShowClock: (showClock?: boolean) => void
  setShowCards: (showCards?: boolean) => void
  setWeatherMode: (weatherMode?: 'off' | 'rain' | 'snow' | 'auto') => void
  setWeatherCoords: (coords: { lat?: number; lon?: number }) => void
}

export const useWeOverrides = create<WeOverridesState>((set) => ({
  hiddenModules: [],
  wallpaperId: undefined,
  insetTop: 0,
  insetBottom: 0,
  setModuleHidden: (moduleId, hidden) =>
    set((state) => ({
      hiddenModules: hidden
        ? [...new Set([...state.hiddenModules, moduleId])]
        : state.hiddenModules.filter((id) => id !== moduleId),
    })),
  setWallpaperId: (wallpaperId) => set({ wallpaperId }),
  setShowClock: (showClock) => set({ showClock }),
  setShowCards: (showCards) => set({ showCards }),
  setWeatherMode: (weatherMode) => set({ weatherMode }),
  // WE pushes lat/lon as separate properties — merge per axis so one
  // push never clobbers the other ('in' lets an empty field clear).
  setWeatherCoords: (coords) =>
    set((state) => ({
      weatherLat: 'lat' in coords ? coords.lat : state.weatherLat,
      weatherLon: 'lon' in coords ? coords.lon : state.weatherLon,
    })),
  setInsets: (insets) =>
    set((state) => ({
      insetTop: insets.top ?? state.insetTop,
      insetBottom: insets.bottom ?? state.insetBottom,
    })),
}))
