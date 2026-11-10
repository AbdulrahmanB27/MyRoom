import { Hourglass, Repeat } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/design/cn'
import type { Occurrence } from '../utils/occurrences'
import type { Progress } from '../utils/progress'
import { whenLabel } from '../utils/format'
import { EventProgress } from './EventProgress'

/**
 * One event in a list — a day's events, the agenda, the archive. The title
 * opens the editor, which comes back here (`back`) when done, knowing which
 * occurrence it was opened from. On its own it is a card like every
 * module's list rows; `plain` inside a panel (the month's open day), where
 * a card would be a box in a box. A long event under way shows its bar.
 */
export function EventRow({ occurrence, today, base, back, detail, actions, progress, plain = false }: {
  occurrence: Occurrence
  today: string
  /** The module's base path. */
  base: string
  /** Where the editor returns to: this view, as it is now. */
  back: string
  /** Replaces the when-line (the archive shows the date instead). */
  detail?: string
  /** Buttons at the right end (IconButton size="sm"). */
  actions?: ReactNode
  /** How far through it is, while a long one is under way. */
  progress?: Progress
  plain?: boolean
}) {
  const { event } = occurrence
  return (
    <div
      className={cn(
        'flex items-center gap-1 transition-colors duration-150',
        plain
          ? 'rounded-control hover:bg-surface-2/60'
          : 'rounded-panel border border-line bg-surface hover:border-line-strong',
      )}
    >
      <Link
        to={`${base}/event/${event.id}`}
        state={{ back, date: occurrence.date }}
        className={cn('flex min-w-0 flex-1 items-stretch gap-3', plain ? 'px-2 py-2' : 'py-3 pl-4', !plain && !actions && 'pr-4')}
      >
        <span aria-hidden className="w-1 shrink-0 rounded-full" style={{ backgroundColor: event.color }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium text-ink">{event.title}</span>
            {event.repeat !== 'none' && <Repeat aria-label="Repeats" className="size-3 shrink-0 text-ink-faint" />}
            {event.countdown && (
              <Hourglass
                aria-label="Counted down to"
                className="size-3 shrink-0"
                style={{ color: 'var(--color-calendar)' }}
              />
            )}
          </span>
          <span className="block truncate text-xs text-ink-faint">{detail ?? whenLabel(occurrence, today)}</span>
          {progress && <EventProgress occurrence={occurrence} progress={progress} className="mt-1.5 max-w-80" />}
        </span>
      </Link>
      {actions && <span className="flex shrink-0 items-center gap-0.5 pr-2">{actions}</span>}
    </div>
  )
}
