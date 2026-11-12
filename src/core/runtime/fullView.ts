import { createContext, useContext, type ComponentType } from 'react'

/**
 * A module's full view standing in for its home (ModuleManifest.fullView,
 * docs/MODULE_CONTRACT.md → "Full view"). A shell that has room for it — the
 * room's overlay, full screen and wide enough — provides this around the
 * module's View; the shared pieces read it, so a module needs no code of its
 * own to be shown this way: DefaultViewRoute renders `Component` at the
 * module's home route (inside its layout, so its capture bar and tabs stay
 * above it), and the module's section `Tabs` put an Overview tab first.
 */
export interface FullViewSlot {
  Component: ComponentType
  /** The module is at its home: the full view is on screen, and Overview is the lit tab. */
  active: boolean
  /** Opens the full view (the module's home). */
  open: () => void
  /** The navItems ids of the home section (path '') it stands in for: their tabs give way to Overview. */
  replaces: readonly string[]
}

export const FullViewContext = createContext<FullViewSlot | null>(null)

/** The full view standing in for this module's home, or null where its sections show one at a time. */
export function useFullView(): FullViewSlot | null {
  return useContext(FullViewContext)
}
