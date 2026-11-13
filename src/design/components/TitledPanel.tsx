import { useRef, type ReactNode } from 'react'
import { cn } from '../cn'
import { useMoreBelow } from '../hooks/useMoreBelow'
import { Panel } from './Panel'
import { FADE_BELOW } from './ScrollColumn'

/**
 * A panel with a small title row — the title, a quiet note beside it and
 * actions at the right — over its content, as the dashboard's insight
 * panels are. `fill` makes it a part of a page whose parts scroll on their
 * own (a module's full view): it takes the height it is given and its
 * content scrolls inside it, the lower edge fading while there is more.
 */
export function TitledPanel({ title, note, actions, fill = false, className, children }: {
  title: string
  /** Beside the title, in the quiet tier: '9 due', 'last two weeks'. */
  note?: ReactNode
  actions?: ReactNode
  fill?: boolean
  /** Layout only (span, height). */
  className?: string
  children: ReactNode
}) {
  const bodyRef = useRef<HTMLDivElement>(null)
  const more = useMoreBelow(bodyRef)
  return (
    <Panel className={cn('flex min-w-0 flex-col', fill && 'min-h-0', className)}>
      <div className="mb-3 flex min-h-8 items-center gap-2">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        {note !== undefined && <span className="min-w-0 truncate text-xs text-ink-soft">{note}</span>}
        {actions && <div className="-my-1.5 -mr-2 ml-auto flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {/* Scrolling, it reaches a little into the panel's padding — room for a focus ring and for rows
          whose hover reaches past the text — so it never clips one, nor scrolls sideways. */}
      <div
        ref={bodyRef}
        className={cn('min-w-0', fill && '-mx-2 -my-1 min-h-0 flex-1 overflow-y-auto px-2 py-1', fill && more && FADE_BELOW)}
      >
        {children}
      </div>
    </Panel>
  )
}
