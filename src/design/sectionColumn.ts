import { createContext, useContext } from 'react'

/**
 * Where a module's view stands when a shell shows several of its sections
 * side by side — the room's full-screen overlay, from the manifest's
 * `wideSections` (docs/MODULE_CONTRACT.md → "Wide sections"). The shell
 * provides it around each column; the shared pieces read it, so a module
 * needs no code of its own to stand in columns.
 */
export interface SectionColumn {
  /**
   * A column beside the main one: its section tabs are only its title
   * (the main column's tabs choose), and its 'view' shortcuts stay
   * unregistered — the main column answers the keys.
   */
  side: boolean
  /** On the main column: the tab ids (navItems ids) shown in the side columns, marked on its tab row. */
  beside: readonly string[]
}

export const SectionColumnContext = createContext<SectionColumn | null>(null)

/** The column this view stands in, or null when its sections show one at a time. */
export function useSectionColumn(): SectionColumn | null {
  return useContext(SectionColumnContext)
}
