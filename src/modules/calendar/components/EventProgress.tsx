import { ProgressBar } from '@/design/components'
import { cn } from '@/design/cn'
import { progressLabel } from '../utils/format'
import type { Occurrence } from '../utils/occurrences'
import type { Progress } from '../utils/progress'

/**
 * A long event under way: a bar of the share of its span gone by, in the
 * event's own colour, over 'Day 12 of 40 · 28 days left'. Its track is the
 * line colour, so the empty part still shows on a card.
 */
export function EventProgress({ occurrence, progress, className }: {
  occurrence: Occurrence
  progress: Progress
  /** Layout only. */
  className?: string
}) {
  const label = progressLabel(progress, occurrence)
  return (
    <span className={cn('block', className)}>
      <ProgressBar
        value={Math.round(progress.share * 1000)}
        max={1000}
        accent={occurrence.event.color}
        label={`${occurrence.event.title}: ${label}`}
      />
      <span className="mt-1 block truncate text-xs text-ink-faint tabular-nums">{label}</span>
    </span>
  )
}
