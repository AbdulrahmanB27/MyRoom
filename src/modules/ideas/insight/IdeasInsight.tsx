import { Inbox } from 'lucide-react'
import { formatShortDate, parseDateKey } from '@/core/utils/dates'
import { LoadingState } from '@/design/components'
import { BarChart, StatTile } from '@/design/charts'
import { useIdeasInsight } from '../hooks/useIdeas'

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
  const weeks = insight.perWeek
  const now = weeks.at(-1)
  const before = weeks.at(-2)?.count ?? 0
  const total = weeks.reduce((sum, week) => sum + week.count, 0)
  if (total === 0 && insight.inbox === 0 && insight.active === 0) {
    return (
      <p className="text-sm text-ink-soft">
        No ideas waiting or captured lately. Jot one down and its week fills in here.
      </p>
    )
  }
  return (
    <div className="@container space-y-5">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 @md:grid-cols-3">
        <StatTile label="Inbox to triage" value={insight.inbox} hint="waiting in Inbox" />
        <StatTile label="Active" value={insight.active} hint="being worked on" />
        <StatTile
          label="Captured this week"
          value={now?.count ?? 0}
          delta={{ value: (now?.count ?? 0) - before, period: 'vs last week', goodWhen: 'neither' }}
        />
      </div>
      <div>
        <p className="mb-2 text-xs text-ink-soft">Captured each week · {ideas(total)} in twelve weeks</p>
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
          highlight={now?.key}
        />
      </div>
    </div>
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
