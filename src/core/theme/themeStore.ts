import { create } from 'zustand'
import type { ThemeMode } from '../types'

export type AppliedTheme = 'light' | 'dark'

interface ThemeState {
  /** The user's chosen mode; null until loaded from settings. */
  mode: ThemeMode | null
  /** What is actually on screen right now. */
  applied: AppliedTheme
  setMode: (mode: ThemeMode) => void
  setApplied: (applied: AppliedTheme) => void
}

const bootApplied: AppliedTheme =
  typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'

export const useThemeStore = create<ThemeState>((set) => ({
  mode: null,
  applied: bootApplied,
  setMode: (mode) => set({ mode }),
  setApplied: (applied) => set({ applied }),
}))
