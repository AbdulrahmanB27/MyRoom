import { create } from 'zustand'
import { writeDraft } from '@/core/drafts/draftStore'

/** Where the Quick add line is kept while it is typed and not added yet (core/drafts). */
export const QUICK_ADD_DRAFT = 'quick-add'

/**
 * The hub's one Quick add dialog (QuickAddHost, mounted by each hub
 * shell): anything can open it — a button, the N key — and dashboards
 * watch `added` to refresh their widgets after a capture. It opens on the
 * module of the page you're on (the dialog reads the route), else on the
 * one picked last.
 */
interface QuickAddState {
  open: boolean
  /** Bumps on every capture. */
  added: number
  /** The module picked last: where Quick add opens on a page that isn't a module's (Home, Settings). */
  lastTarget?: string
  /** Takes no arguments, so it can be an onClick handler as it is. */
  show: () => void
  /** Opens it with `text` already typed — search's "Add … with Quick add". */
  compose: (text: string) => void
  hide: () => void
  markAdded: () => void
  rememberTarget: (moduleId: string) => void
}

export const useQuickAdd = create<QuickAddState>((set) => ({
  open: false,
  added: 0,
  show: () => set({ open: true }),
  compose: (text) => {
    // The line is the dialog's kept draft: writing it is typing it.
    writeDraft(QUICK_ADD_DRAFT, text)
    set({ open: true })
  },
  hide: () => set({ open: false }),
  markAdded: () => set((state) => ({ added: state.added + 1 })),
  rememberTarget: (moduleId) => set({ lastTarget: moduleId }),
}))
