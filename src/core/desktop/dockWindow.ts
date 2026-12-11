import { useEffect } from 'react'
import { tellHost } from './host'

/**
 * The dock over your windows: the desktop app's shortcut opens a
 * see-through window in front of everything, showing this page at `?dock`
 * (desktop/src-tauri/src/dock.rs). The mark is in the query, which the
 * hash routes leave alone, so the page is that for its life.
 */
export const DOCK_WINDOW = new URLSearchParams(window.location.search).has('dock')

/** Fired on `window` by the desktop app each time it brings the dock up. */
const SHOWN_EVENT = 'myroom-dock'

/** Put the dock away: back to the window it was called from. */
export function putDockAway(): void {
  tellHost({ myroom: 'away' })
}

/** Runs each time the dock comes up again (the page stays loaded in between). */
export function useDockShown(run: () => void): void {
  useEffect(() => {
    window.addEventListener(SHOWN_EVENT, run)
    return () => window.removeEventListener(SHOWN_EVENT, run)
  }, [run])
}
