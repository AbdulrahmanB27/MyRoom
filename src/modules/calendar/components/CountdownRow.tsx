import { Archive, Pin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { IconButton, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { showToast } from '@/design/toasts'
import { useCalendarService } from '../hooks/useCalendar'
import type { WeekStart } from '../settings'
import { countdownFigure, type Countdown } from '../utils/countdown'
import { formatEventDate, repeatLabel } from '../utils/format'
import { progressOf, type Progress } from '../utils/progress'
import { EventProgress } from './EventProgress'

/** "Mon, Nov 2", or "Fri, Oct 9 – Mon, Oct 12" for a stay. */
function spanLabel(countdown: Countdown, today: string): string {
  const first = formatEventDate(countdown.date, today)
  return countdown.endDate === countdown.date ? first : `${first} – ${formatEventDate(countdown.endDate, today)}`
}

/** The big figure: days to go — or, for a long event under way, days left of it. */
function figureOf(countdown: Countdown, progress: Progress | undefined): { figure: string; caption: string } {
  if (countdown.ongoing && progress && progress.daysLeft > 0) {
    return { figure: String(progress.daysLeft), caption: progress.daysLeft === 1 ? 'day left' : 'days left' }
  }
  return countdownFigure(countdown)
}

/**
 * One countdown: days left as a big figure in the event's colour, its
 * title (tagged when it is the one on the Calendar card) and its days; a
 * long one under way with its bar. A passed one-off goes quiet and offers
 * to be archived; any other can be pinned to the card. The title opens
 * the editor, which comes back to `back`. On its own a card like every
 * module's list rows; `plain` inside a panel (the full view).
 */
export function CountdownRow({ countdown, today, weekStartsOn, base, back, featured, pinned, onChanged, plain = false }: {
  countdown: Countdown
  today: string
  weekStartsOn: WeekStart
  /** The module's base path. */
  base: string
  /** Where its editor returns to. */
  back: string
  /** It is the one on the Calendar card: why, for the tag's tip. */
  featured?: string
  /** It is pinned to the card. */
  pinned: boolean
  /** After it was pinned, unpinned, archived or brought back. */
  onChanged: () => void
  plain?: boolean
}) {
  const service = useCalendarService()
  const { event } = countdown
  const occurrence = { event, date: countdown.date, endDate: countdown.endDate }
  const progress = countdown.passed ? undefined : progressOf(occurrence, new Date())
  const { figure, caption } = figureOf(countdown, progress)
  const rule = repeatLabel(event, { weekStartsOn, today })

  return (
    <li
      className={cn(
        'flex items-center gap-1 pr-2 transition-colors duration-150',
        plain
          ? 'rounded-control hover:bg-surface-2/60'
          : 'rounded-panel border border-line bg-surface hover:border-line-strong',
      )}
    >
      <Link
        to={`${base}/event/${event.id}`}
        state={{ back }}
        className={cn(
          'flex min-w-0 flex-1 items-center',
          plain ? 'gap-3 rounded-l-control py-2 pl-2' : 'gap-4 rounded-l-panel py-3 pl-4',
        )}
      >
        {/* Passed: the figure goes quiet, the title stays legible. */}
        <span
          className={cn('flex shrink-0 flex-col items-center', plain ? 'w-12' : 'w-16', countdown.passed && 'text-ink-faint')}
          style={{ color: countdown.passed ? undefined : event.color }}
        >
          <span className={cn('leading-none font-semibold tabular-nums', plain ? 'text-xl' : 'text-2xl')}>{figure}</span>
          {caption && <span className="mt-1 text-2xs text-ink-faint">{caption}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-ink">{event.title}</span>
            {featured && (
              <span data-tip={featured} className="shrink-0">
                <Tag accent="var(--color-calendar)">On the card</Tag>
              </span>
            )}
          </span>
          <span className="block truncate text-xs text-ink-faint">
            {countdown.passed ? `Was ${spanLabel(countdown, today)}` : spanLabel(countdown, today)}
            {rule && ` · ${rule}`}
          </span>
          {progress && <EventProgress occurrence={occurrence} progress={progress} className="mt-1.5 max-w-80" />}
        </span>
      </Link>
      {countdown.passed ? (
        <IconButton
          size="sm"
          label="Archive — off the lists, never deleted"
          tipAlign="end"
          onClick={async () => {
            await service.archiveEvent(event.id)
            onChanged()
            showToast({
              message: `Archived “${event.title}”`,
              action: {
                label: 'Undo',
                run: async () => {
                  await service.restoreEvent(event.id)
                  onChanged()
                },
              },
            })
          }}
        >
          <Archive className="size-4" />
        </IconButton>
      ) : (
        <IconButton
          size="sm"
          label={pinned ? 'Unpin — the card goes back to the nearest' : 'Pin to the Calendar card'}
          aria-pressed={pinned}
          active={pinned}
          accent="var(--color-calendar)"
          tipAlign="end"
          onClick={async () => {
            await service.pinCountdown(pinned ? null : event.id)
            onChanged()
          }}
        >
          <Pin className="size-4" />
        </IconButton>
      )}
    </li>
  )
}
