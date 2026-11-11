import { useEffect, useState } from 'react'
import { useHostProperties } from '@/core/desktop/hostProperties'
import {
  desktopPictureAccess,
  desktopPictureUrl,
  getDesktopPicture,
  type DesktopPictureInfo,
} from '@/core/storage/desktopPicture'
import type { RoomBackground } from '../roomConfig'

/**
 * What clear mode shows behind the modules, on this surface:
 * - see-through: the host draws the real desktop behind the page (the
 *   desktop app's wallpaper layer, when its see-through check passed);
 * - picture: this PC's desktop picture, borrowed from the companion
 *   (`src` is undefined while the first answer is on its way);
 * - quiet: a plain gradient, because this copy cannot see the picture —
 *   no companion ('none'), a companion on another PC ('remote'), this
 *   PC's companion is older than the picture route ('outdated') or hasn't
 *   answered yet ('unreachable'), or Windows shows nothing MyRoom can
 *   draw ('unavailable').
 */
export type ClearBackdropState =
  | { kind: 'see-through' }
  | { kind: 'picture'; src?: string }
  | { kind: 'quiet'; reason: 'none' | 'remote' | 'outdated' | 'unreachable' | 'unavailable' }

// Spotlight changes the picture about daily, a slideshow at most every
// minute: a look a minute (and one on every wake) keeps up for nothing.
const POLL_MS = 60_000
// How soon a picture that seems gone is asked about again.
const RECHECK_MS = 3_000

/** What the companion last said — or that it didn't answer, before it ever had. */
type Seen = DesktopPictureInfo | 'unreachable'

const sameInfo = (a: Seen | undefined, b: DesktopPictureInfo) =>
  a !== undefined &&
  a !== 'unreachable' &&
  (a.available ? b.available && a.version === b.version : !b.available && a.outdated === b.outdated)

export function useClearBackdrop(): ClearBackdropState {
  const seeThrough = useHostProperties((state) => state.seeThrough)
  // Which companion this boot connected to never changes without a reload.
  const access = desktopPictureAccess()
  const polling = !seeThrough && access === 'local'
  const [seen, setSeen] = useState<Seen | undefined>(undefined)

  useEffect(() => {
    if (!polling) return
    let cancelled = false
    let showing = false
    let recheck: number | undefined
    async function check(confirming = false) {
      // A frozen or hidden wallpaper doesn't ask; it catches up on wake.
      if (document.visibilityState === 'hidden') return
      try {
        const next = await getDesktopPicture()
        if (cancelled) return
        // Windows rewrites its copy of the picture in place: an empty read
        // can be a rewrite under way, not a desktop without a picture. Only
        // a second "none" a moment later takes the picture away.
        if (!next.available && showing && !confirming) {
          window.clearTimeout(recheck)
          recheck = window.setTimeout(() => void check(true), RECHECK_MS)
          return
        }
        showing = next.available
        setSeen((previous) => (sameInfo(previous, next) ? previous : next))
      } catch {
        // Keep the last good picture; with no answer yet, say the companion didn't give one.
        if (!cancelled) setSeen((previous) => previous ?? 'unreachable')
      }
    }
    void check()
    const timer = window.setInterval(() => void check(), POLL_MS)
    const wake = () => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', wake)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      window.clearTimeout(recheck)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [polling])

  if (seeThrough) return { kind: 'see-through' }
  if (access !== 'local') return { kind: 'quiet', reason: access }
  if (seen === 'unreachable') return { kind: 'quiet', reason: 'unreachable' }
  if (seen?.available === false) return { kind: 'quiet', reason: seen.outdated ? 'outdated' : 'unavailable' }
  return { kind: 'picture', src: seen?.available ? desktopPictureUrl(seen.version) : undefined }
}

// ---- <html data-backdrop> --------------------------------------------------
// Says what is behind the modules, so the page's own backgrounds step aside
// (src/styles/index.css) and the desktop app's screen check can tell.
// public/boot.js sets 'boot' before the app loads when the last room this
// page showed was clear, so a see-through layer never flashes dark.

const HINT_KEY = 'myroom-room-background'

/** Remember the room's background for the next boot's hint (public/boot.js). */
export function rememberRoomBackground(background: RoomBackground): void {
  try {
    localStorage.setItem(HINT_KEY, background)
  } catch {
    // Storage blocked: the next boot just starts dark, as before.
  }
}

export function markBackdrop(kind: ClearBackdropState['kind']): void {
  document.documentElement.dataset.backdrop = kind
}

/** Drop the mark — all of it, or only while it still says `only` (e.g. 'boot'). */
export function unmarkBackdrop(only?: string): void {
  const root = document.documentElement
  if (only === undefined || root.dataset.backdrop === only) delete root.dataset.backdrop
}

/** The boot hint said clear and nothing has decided yet. */
export function backdropPending(): boolean {
  return document.documentElement.dataset.backdrop === 'boot'
}
