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
  setModuleHidden: (moduleId: string, hidden: boolean) => void
  setWallpaperId: (wallpaperId?: string) => void
}

export const useWeOverrides = create<WeOverridesState>((set) => ({
  hiddenModules: [],
  wallpaperId: undefined,
  setModuleHidden: (moduleId, hidden) =>
    set((state) => ({
      hiddenModules: hidden
        ? [...new Set([...state.hiddenModules, moduleId])]
        : state.hiddenModules.filter((id) => id !== moduleId),
    })),
  setWallpaperId: (wallpaperId) => set({ wallpaperId }),
}))
