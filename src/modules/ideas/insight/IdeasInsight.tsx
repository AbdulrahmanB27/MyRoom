import { Inbox } from 'lucide-react'
import { formatShortDate, parseDateKey } from '@/core/utils/dates'
import { LoadingState } from '@/design/components'
import { BarChart, StatTile } from '@/design/charts'
import { cn } from '@/design/cn'
import { useIdeasInsight } from '../hooks/useIdeas'
import { capturedInTwelveWeeks } from './numbers'
import type { IdeasInsight as Insight } from '../services/ideas.service'

const ACCENT = 'var(--color-ideas)'
const month = new Intl.DateTimeFormat(undefined, { month: 'short' })
const ideas = (count: number) => (count === 1 ? '1 idea' : `${count} ideas`)

/**
 * Ideas on simple mode's dashboard: the inbox waiting to be sorted, what
 * is active, this week's captures against last week's, and twelve weeks of
 * captures as bars — this week picked out, each month named under its
 * first week.
 */
export function IdeasInsight() {
  const insight = useIdeasInsight()
  if (!insight) return <LoadingState />
  const total = capturedInTwelveWeeks(insight)
  if (total === 0 && insight.inbox === 0 && insight.active === 0) {
    return (
      <p data-insight-empty="" className="text-sm text-ink-soft">
        No ideas waiting or captured lately. Jot one down and its week fills in here.
      </p>
    )
  }
  return (
    <div className="@container space-y-5">
      <IdeasNumbers insight={insight} className="grid-cols-2 @md:grid-cols-3" />
      <div>
        <p className="mb-2 text-xs text-ink-soft">Captured each week · {ideas(total)} in twelve weeks</p>
        <IdeasWeeksChart insight={insight} />
      </div>
    </div>
  )
}

/** The insight's numbers — the inbox, what is active, this week's captures against last week's — on a caller's grid. */
export function IdeasNumbers({ insight, className }: { insight: Insight; className?: string }) {
  const now = insight.perWeek.at(-1)?.count ?? 0
  const before = insight.perWeek.at(-2)?.count ?? 0
  return (
    <div className={cn('grid gap-x-4 gap-y-3', className)}>
      <StatTile label="Inbox to triage" value={insight.inbox} hint="waiting in Inbox" />
      <StatTile label="Active" value={insight.active} hint="being worked on" />
      <StatTile
        label="Captured this week"
        value={now}
        delta={{ value: now - before, period: 'vs last week', goodWhen: 'neither' }}
      />
    </div>
  )
}

/** Twelve weeks of captures as bars, this week picked out, each month named under its first week. */
export function IdeasWeeksChart({ insight, height }: { insight: Insight; height?: number }) {
  const weeks = insight.perWeek
  return (
    <BarChart
      data={weeks.map(({ key, count }, index) => {
        const start = parseDateKey(key)
        // A month's name under the week it starts in (and under the first bar): the rest stay bare.
        const newMonth = index === 0 || start.getMonth() !== parseDateKey(weeks[index - 1].key).getMonth()
        return {
          key,
          label: newMonth ? month.format(start) : '',
          name: `Week of ${formatShortDate(key)}`,
          value: count,
        }
      })}
      label="Ideas captured, last 12 weeks"
      accent={ACCENT}
      highlight={weeks.at(-1)?.key}
      height={height}
    />
  )
}

/** The key number for the dashboard's top row: the inbox waiting to be sorted, and what is active beside it. */
export function IdeasStat() {
  const insight = useIdeasInsight()
  return (
    <StatTile
      label="Inbox to triage"
      value={insight?.inbox ?? '–'}
      icon={Inbox}
      accent={ACCENT}
      hint={insight && `${insight.active} active`}
    />
  )
}
