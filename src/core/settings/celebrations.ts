import { create } from 'zustand'
import { burstConfettiFrom } from '@/design/motion/confetti'
import { useAppSettingsMirror } from './settingsService'
import type { AppSettings, StorageInterface } from '../types'

/**
 * Whether finishing something celebrates. Mirrors the persisted
 * `AppSettings.celebrations` so any call site can check it synchronously
 * at the moment of the click — on by default, one switch in Settings.
 */
interface CelebrationsState {
  enabled: boolean
  setEnabled: (enabled: boolean) => void
}

export const useCelebrations = create<CelebrationsState>((set) => ({
  enabled: true,
  setEnabled: (enabled) => set({ enabled }),
}))

const applyCelebrations = (settings: AppSettings) => useCelebrations.getState().setEnabled(settings.celebrations !== false)

/** Mirrors the persisted preference (and follows changes from sibling windows); mounted by RuntimeProvider. */
export function useCelebrationsController(storage: StorageInterface): void {
  useAppSettingsMirror(storage, applyCelebrations)
}

/**
 * Celebrate a real completion, bursting from the control that was
 * clicked. Silent when the user has turned celebrations off (and, in the
 * effect itself, when they prefer reduced motion).
 */
export function celebrate(origin?: Element | null): void {
  if (!useCelebrations.getState().enabled) return
  burstConfettiFrom(origin)
}
