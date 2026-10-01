import { useEffect, type RefObject } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * "Search everything" from anywhere (Ctrl+K, /): navigate to the hub's
 * search with this state, and the search field there focuses on arrival
 * — also when you are already on that page.
 */
export function searchFocusState() {
  return { focusSearch: Date.now() }
}

// A request is answered once: coming back to the entry through history doesn't refocus.
let answered: number | undefined

export function useSearchFocusRequest(ref: RefObject<HTMLInputElement | null>) {
  const { state } = useLocation()
  const request = (state as { focusSearch?: unknown } | null)?.focusSearch
  useEffect(() => {
    if (typeof request !== 'number' || request === answered) return
    answered = request
    ref.current?.focus()
  }, [request, ref])
}
