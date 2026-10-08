import { useEffect, useState } from 'react'
import { cn } from '@/design/cn'
import { markBackdrop, unmarkBackdrop, useClearBackdrop } from './useClearBackdrop'

// How long a new picture takes to fade in (--duration-ambient) plus a margin.
const CROSSFADE_MS = 700
// A picture that didn't load (the companion restarting, the file caught
// mid-rewrite) is asked for again: soon, then less often, at most as
// seldom as the backdrop looks for a new picture.
const RETRY_FIRST_MS = 2_000
const RETRY_MAX_MS = 60_000

/**
 * What sits behind clear mode's modules, full-bleed (under the taskbar
 * band too): nothing at all when the desktop shows through, otherwise the
 * quiet gradient with — when this PC's companion lends it — the desktop
 * picture on top, cover-fitted like Windows' "Fill". A new picture is
 * decoded first and then crossfades in; a failed one keeps the last and
 * is tried again until it loads or a newer picture replaces it.
 */
export function ClearBackdrop() {
  const backdrop = useClearBackdrop()

  useEffect(() => markBackdrop(backdrop.kind), [backdrop.kind])
  useEffect(() => () => unmarkBackdrop(), [])

  if (backdrop.kind === 'see-through') return null
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0" style={{ background: 'var(--backdrop-quiet)' }}>
      {backdrop.kind === 'picture' && <PictureLayers src={backdrop.src} />}
    </div>
  )
}

function PictureLayers({ src }: { src?: string }) {
  // The shown picture last; while it fades in, the one before stays under it.
  const [layers, setLayers] = useState<string[]>([])

  useEffect(() => {
    if (!src) return
    const first = src
    let cancelled = false
    let settle: ReturnType<typeof setTimeout> | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    function load(attempt: number) {
      // A retry asks the network again, never a cached failure.
      const url = attempt === 0 ? first : `${first}${first.includes('?') ? '&' : '?'}retry=${attempt}`
      const image = new Image()
      image.src = url
      image
        .decode()
        .then(() => {
          if (cancelled) return
          setLayers((previous) => (previous[previous.length - 1] === url ? previous : [...previous.slice(-1), url]))
          settle = setTimeout(() => setLayers((previous) => previous.slice(-1)), CROSSFADE_MS)
        })
        .catch(() => {
          // Unreadable or gone for now: keep showing the last good picture, and ask again.
          if (cancelled) return
          retry = setTimeout(() => load(attempt + 1), Math.min(RETRY_FIRST_MS * 2 ** attempt, RETRY_MAX_MS))
        })
    }
    load(0)
    return () => {
      cancelled = true
      clearTimeout(settle)
      clearTimeout(retry)
    }
  }, [src])

  return layers.map((layer, index) => (
    <img
      key={layer}
      src={layer}
      alt=""
      draggable={false}
      className={cn(
        'absolute inset-0 h-full w-full object-cover select-none',
        index === layers.length - 1 && 'clear-backdrop-in',
      )}
    />
  ))
}
