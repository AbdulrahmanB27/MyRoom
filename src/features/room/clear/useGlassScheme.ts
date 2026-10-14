import { useEffect } from 'react'
import type { ClearGlass } from '../roomConfig'

/**
 * Clear mode's glass on <html data-glass> (see "Neutral glass" in
 * src/styles/index.css): the live room and the room editor's preview both
 * ask for theirs, and the one mounted last wins — closing the editor puts
 * the saved glass back, never a preview's.
 */
const claims: { glass: ClearGlass }[] = []

function apply() {
  const root = document.documentElement
  if (claims.at(-1)?.glass === 'neutral') root.dataset.glass = 'neutral'
  else delete root.dataset.glass
}

export function useGlassScheme(glass: ClearGlass): void {
  useEffect(() => {
    const claim = { glass }
    claims.push(claim)
    apply()
    return () => {
      claims.splice(claims.indexOf(claim), 1)
      apply()
    }
  }, [glass])
}
