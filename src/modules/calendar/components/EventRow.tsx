import { Hourglass, Repeat } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Occurrence } from '../utils/occurrences'
import { whenLabel } from '../utils/format'

/**
 * One event in a list — a day's events, the agenda, the archive. The title
 * opens the editor, which comes back here (`back`) when done.
 */
export function EventRow({ occurrence, today, base, back, detail, actions }: {
  occurrence: Occurrence
  today: string
  /** The module's base path. */
  base: string
  /** Where the editor returns to: this view, as it is now. */
  back: string
  /** Replaces the when-line (the archive shows the date instead). */
  detail?: string
  /** Buttons at the right end. */
  actions?: ReactNode
}) {
  const { event } = occurrence
  return (
    <div className="flex items-center gap-1 rounded-control transition-colors duration-150 hover:bg-surface-2/60">
      <Link
        to={`${base}/event/${event.id}`}
        state={{ back }}
        className="flex min-w-0 flex-1 items-stretch gap-3 px-2 py-2"
      >
        <span aria-hidden className="w-1 shrink-0 rounded-full" style={{ backgroundColor: event.color }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium">{event.title}</span>
            {event.repeat !== 'none' && (
              <Repeat aria-label="Repeats" className="size-3 shrink-0 text-ink-soft" />
            )}
            {event.countdown && (
              <Hourglass
                aria-label="Counted down to"
                className="size-3 shrink-0"
                style={{ color: 'var(--color-calendar)' }}
              />
            )}
          </span>
          <span className="block truncate text-xs text-ink-soft">{detail ?? whenLabel(occurrence, today)}</span>
        </span>
      </Link>
      {actions && <span className="flex shrink-0 items-center gap-0.5 pr-1">{actions}</span>}
    </div>
  )
}
