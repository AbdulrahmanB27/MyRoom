import type { KeyboardEvent } from 'react'

/**
 * Ctrl/⌘+S or Ctrl/⌘+Enter: the combos that save from inside a field. A
 * field that holds its typing back until it is read (DateField, TimeField)
 * reads it on these, flushed, before the save it bubbles on to runs.
 */
export function saveCombo(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === 's' || event.key === 'Enter')
}
