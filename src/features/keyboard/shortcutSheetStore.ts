import { create } from 'zustand'

/** Whether the keyboard-shortcuts sheet is open — by '?' or from Settings (the only way on a keyboardless wallpaper). */
interface ShortcutSheetState {
  open: boolean
  show: () => void
  hide: () => void
}

export const useShortcutSheet = create<ShortcutSheetState>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}))
