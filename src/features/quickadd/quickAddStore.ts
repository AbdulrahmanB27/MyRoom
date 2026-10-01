import { create } from 'zustand'

/**
 * The hub's one Quick add dialog (QuickAddHost, mounted by each hub
 * shell): anything can open it — a button, the N key — and dashboards
 * watch `added` to refresh their widgets after a capture.
 */
interface QuickAddState {
  open: boolean
  /** Bumps on every capture. */
  added: number
  show: () => void
  hide: () => void
  markAdded: () => void
}

export const useQuickAdd = create<QuickAddState>((set) => ({
  open: false,
  added: 0,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
  markAdded: () => set((state) => ({ added: state.added + 1 })),
}))
