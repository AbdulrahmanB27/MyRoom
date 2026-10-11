import { create } from 'zustand'

/**
 * Presentation overrides pushed from Wallpaper Engine's wallpaper
 * properties panel (see public/boot.js and scripts/make-wallpaper.mjs).
 * Transient by design: WE re-pushes all values on every load, so nothing
 * here touches stored settings — the app's own preferences stay intact
 * for every other context.
 */
interface WeOverridesState {
  /** A wallpaper host (Wallpaper Engine, the desktop app) has pushed properties to this page. */
  hosted: boolean
  /** Module ids whose hotspots/widgets the wallpaper hides. */
  hiddenModules: string[]
  /** Preset id forced by the WE panel; undefined = app setting. */
  wallpaperId?: string
  /** Safe-area strips (px) covered by desktop bars/taskbar. */
  insetTop: number
  insetRight: number
  insetBottom: number
  insetLeft: number
  /** Monitor clock forced by the WE panel; undefined = app setting. */
  showClock?: boolean
  /** Weather forced by the WE panel; undefined = app setting. */
  weatherMode?: 'off' | 'rain' | 'snow' | 'thunder' | 'cloudy' | 'sunny' | 'auto'
  weatherLat?: number
  weatherLon?: number
  /** Room style forced by the WE panel ('Room style'); undefined = app setting. */
  background?: 'room' | 'clear'
  /**
   * The host draws the desktop's own wallpaper behind this page: the
   * desktop app's wallpaper layer, when its see-through check passed.
   * Clear mode then paints no backdrop of its own.
   */
  seeThrough: boolean
  /**
   * The monitor this page is the wallpaper of — told only by the desktop
   * app's wallpaper layers: a key that stays the same across restarts and
   * Windows renumbering its displays (what a screen's own widget cards are
   * kept under), and the name the tray gives that monitor. Undefined
   * everywhere else: a browser tab, Wallpaper Engine, the app's window.
   */
  monitorKey?: string
  monitorName?: string
  setHosted: () => void
  setModuleHidden: (moduleId: string, hidden: boolean) => void
  setWallpaperId: (wallpaperId?: string) => void
  setInsets: (insets: { top?: number; right?: number; bottom?: number; left?: number }) => void
  setShowClock: (showClock?: boolean) => void
  setWeatherMode: (weatherMode?: 'off' | 'rain' | 'snow' | 'thunder' | 'cloudy' | 'sunny' | 'auto') => void
  setWeatherCoords: (coords: { lat?: number; lon?: number }) => void
  setBackground: (background?: 'room' | 'clear') => void
  setSeeThrough: (seeThrough: boolean) => void
  setMonitor: (monitor: { key?: string; name?: string }) => void
}

export const useWeOverrides = create<WeOverridesState>((set) => ({
  hosted: false,
  hiddenModules: [],
  wallpaperId: undefined,
  insetTop: 0,
  insetRight: 0,
  insetBottom: 0,
  insetLeft: 0,
  seeThrough: false,
  setHosted: () => set({ hosted: true }),
  setModuleHidden: (moduleId, hidden) =>
    set((state) => ({
      hiddenModules: hidden
        ? [...new Set([...state.hiddenModules, moduleId])]
        : state.hiddenModules.filter((id) => id !== moduleId),
    })),
  setWallpaperId: (wallpaperId) => set({ wallpaperId }),
  setShowClock: (showClock) => set({ showClock }),
  setWeatherMode: (weatherMode) => set({ weatherMode }),
  setBackground: (background) => set({ background }),
  setSeeThrough: (seeThrough) => set({ seeThrough }),
  setMonitor: (monitor) =>
    set((state) => ({
      monitorKey: 'key' in monitor ? monitor.key : state.monitorKey,
      monitorName: 'name' in monitor ? monitor.name : state.monitorName,
    })),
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
      insetRight: insets.right ?? state.insetRight,
      insetBottom: insets.bottom ?? state.insetBottom,
      insetLeft: insets.left ?? state.insetLeft,
    })),
}))
