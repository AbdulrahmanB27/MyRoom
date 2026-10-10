import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { registerUnsavedGuard, useEscapeLayer, useShortcut, type EscapeLevel } from './shortcuts'

/** How long the first Escape's warning stands; a second press inside it discards. */
const CONFIRM_MS = 3000

export interface UnsavedEscapeOptions {
  /** Whether there are unsaved changes. */
  dirty: boolean
  /**
   * The changes survive leaving — the editor keeps them as a draft
   * (core/drafts) and brings them back. Then nothing needs warning about:
   * Escape just leaves, and the shortcuts that leave are not held back.
   */
  kept?: boolean
  /**
   * What Escape does — back to the list, cancel the editor. Without it
   * (an editor with nowhere of its own to go back to) Escape still warns
   * first, then goes on to whatever the ladder does next.
   */
  onLeave?: () => void
  /** What Ctrl/⌘+S and Ctrl/⌘+Enter do, from text fields too. Skip it yourself when there is nothing to save. */
  onSave: () => void
  /** The Escape rung: 'view' for a detail view (default), 'editor' for an editor that owns the screen. */
  level?: Extract<EscapeLevel, 'view' | 'editor'>
  /** For the help sheet. Default 'Save'. */
  saveLabel?: string
  /** Help-sheet heading; default 'This view'. */
  group?: string
}

/**
 * Leaving with unsaved work, by keyboard — for anything with a Save
 * button. Escape leaves; with unsaved changes that are not `kept` as a
 * draft the first press only warns (the return value turns true for a few
 * seconds — show <UnsavedNotice>) and a second press within that time
 * discards. Kept work is never warned about. The shortcuts that leave
 * the view (search, the digits, Settings…) are held back the same way.
 * Ctrl/⌘+S and Ctrl/⌘+Enter save, and never open the browser's own Save
 * dialog.
 *
 *   const confirming = useUnsavedEscape({ dirty, onLeave: () => navigate(base), onSave: save })
 */
export function useUnsavedEscape({
  dirty: unsaved,
  kept = false,
  onLeave,
  onSave,
  level = 'view',
  saveLabel = 'Save',
  group,
}: UnsavedEscapeOptions): boolean {
  // Work that is kept is never lost by leaving, so it is never warned about.
  const dirty = unsaved && !kept
  const [confirming, setConfirming] = useState(false)
  // Saved or undone meanwhile: the warning is moot, and must not arm the next edit's Escape.
  if (confirming && !dirty) setConfirming(false)
  useEffect(() => {
    if (!confirming) return
    const timer = window.setTimeout(() => setConfirming(false), CONFIRM_MS)
    return () => window.clearTimeout(timer)
  }, [confirming])

  // The shortcuts that leave ask through this; it outlives renders.
  const now = useRef({ dirty, confirming })
  useLayoutEffect(() => {
    now.current = { dirty, confirming }
  })
  useEffect(
    () =>
      registerUnsavedGuard({
        dirty: () => now.current.dirty,
        warned: () => now.current.confirming,
        warn: () => setConfirming(true),
      }),
    [],
  )

  useEscapeLayer(
    onLeave !== undefined || dirty,
    () => {
      if (dirty && !confirming) {
        setConfirming(true)
        return true
      }
      if (onLeave === undefined) return false // warned: let the ladder go on, and that leave discards
      onLeave()
      return true
    },
    { level },
  )
  useShortcut(['mod+s', 'mod+enter'], onSave, { label: saveLabel, group, scope: 'view', allowInInputs: true })
  return confirming
}
