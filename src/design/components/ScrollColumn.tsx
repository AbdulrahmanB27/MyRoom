import { useRef, type ReactNode } from 'react'
import { cn } from '../cn'
import { useMoreBelow } from '../hooks/useMoreBelow'

/** The lower edge of a scrolling part, faded while there is more below it. */
export const FADE_BELOW = '[mask-image:linear-gradient(to_bottom,#000_calc(100%-2rem),transparent)]'

/**
 * A list standing as a column of a page whose parts scroll on their own (a
 * module's full view): its header stays put at the top and the list under
 * it scrolls by itself, in the height the page gives the column, its lower
 * edge fading while there is more. Open on the page, never boxed — the rows
 * are the list's own.
 */
export function ScrollColumn({ header, label, className, children }: {
  header: ReactNode
  /** The column's name for assistive tech, when the header doesn't say it plainly. */
  label?: string
  /** Layout only. */
  className?: string
  children: ReactNode
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const more = useMoreBelow(listRef)
  return (
    <section aria-label={label} className={cn('flex h-full min-h-0 min-w-0 flex-col gap-4', className)}>
      <div className="shrink-0">{header}</div>
      {/* Pulled out by the room a focus ring needs, so the scrolling list never clips one. */}
      <div ref={listRef} className={cn('-m-1 min-h-0 flex-1 overflow-y-auto p-1', more && FADE_BELOW)}>
        {children}
      </div>
    </section>
  )
}
