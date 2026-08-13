import { useEffect } from 'react'
import { create } from 'zustand'
import { burstConfettiFrom } from '@/design/motion/confetti'
import { createSettingsService } from './settingsService'
import type { StorageInterface } from '../types'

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

/** Loads the persisted preference once storage is up; mounted by RuntimeProvider. */
export function useCelebrationsController(storage: StorageInterface): void {
  useEffect(() => {
    let cancelled = false
    void createSettingsService(storage)
      .getAppSettings()
      .then((settings) => {
        if (!cancelled) useCelebrations.getState().setEnabled(settings.celebrations !== false)
      })
    return () => {
      cancelled = true
    }
  }, [storage])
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
