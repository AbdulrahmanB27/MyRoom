import { useEffect, useRef } from 'react'

/** A side of the screen, as the desktop app names it. */
export type ScreenEdge = 'top' | 'right' | 'bottom' | 'left'

/**
 * The window event the desktop app fires at its wallpaper page when the
 * pointer has just been pushed against that screen's edge where the page
 * cannot see it — over another app's window, such as an app bar holding
 * the edge (PowerToys' dock) or the taskbar (desktop/src-tauri/src/
 * wallpaper.rs, `tell_edges`). Its detail is `{ edge }`; once per arrival,
 * never between two monitors. Nobody fires it anywhere else (a tab, the
 * extension, the app's own window).
 */
export const SCREEN_EDGE_EVENT = 'myroom-edge'

/** Run `onArrive` each time the desktop app says the pointer reached `edge`, while `enabled`. */
export function useScreenEdge(edge: ScreenEdge, onArrive: () => void, enabled = true): void {
  const latest = useRef(onArrive)
  useEffect(() => {
    latest.current = onArrive
  })
  useEffect(() => {
    if (!enabled) return
    const onEdge = (event: Event) => {
      if ((event as CustomEvent<{ edge?: unknown } | null>).detail?.edge === edge) latest.current()
    }
    window.addEventListener(SCREEN_EDGE_EVENT, onEdge)
    return () => window.removeEventListener(SCREEN_EDGE_EVENT, onEdge)
  }, [edge, enabled])
}
