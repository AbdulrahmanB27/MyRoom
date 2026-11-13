import { Flame, Leaf, TrendingUp } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { StorageScope, useStorage } from '@/core/runtime/RuntimeProvider'
import { announcingStorage } from '@/core/storage/changeFeed'
import { todayKey } from '@/core/utils/dates'
import { StatTile } from '@/design/charts'
import { LoadingState, Panel } from '@/design/components'
import { cn } from '@/design/cn'
import { DayEditor } from '../components/DayEditor'
import { NotedDayRow } from '../components/NotedDayRow'
import { useHabitsInsight, useHabitsRevision, useHabitsService } from '../hooks/useHabitsService'
import { HabitsHeatmap, StreakList, WeekRing } from '../insight/HabitsInsight'

const ACCENT = 'var(--color-habits)'

/** Weeks of history the full view's heatmap holds, a year — as many as its panel has room for are shown. */
const HISTORY_WEEKS = 53

const percent = (value: number | undefined) => (value === undefined ? '—' : `${value}%`)

/**
 * Habits full screen (manifest `fullView`): its own dashboard, every part
 * live. Today leads — the checklist ticked in place, how the day went and
 * its note, the page itself as on the Today tab — and beside it, how it
 * is going: the week's ring and the rates of the last 7 and 30 days, the
 * perfect streak and the green days; every day as a heatmap (as many
 * weeks as its panel holds, up to a year); each habit's streak beside its
 * best with how often it was done this past month; and the latest notes.
 * Today and the panels scroll on their own.
 *
 * Its writes are announced (core/storage/changeFeed), so a habit ticked
 * in Today fills its square, its ring and its streak beside it at once.
 */
export function HabitsFullView() {
  const storage = useStorage()
  const announcing = useMemo(() => announcingStorage(storage), [storage])
  return (
    <StorageScope storage={announcing}>
      <HabitsOverview />
    </StorageScope>
  )
}

/** A panel's title, as the dashboard's panels head theirs: small and semibold, a note at its end. */
function PanelTitle({ title, meta }: { title: string; meta?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline gap-2">
      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{title}</h2>
      {meta && <span className="shrink-0 text-xs text-ink-faint">{meta}</span>}
    </div>
  )
}

function HabitsOverview() {
  const service = useHabitsService()
  const revision = useHabitsRevision()
  const insight = useHabitsInsight(HISTORY_WEEKS)
  const trends = useAsyncValue(() => service.getTrends(), [service, revision], { keepPrevious: true })
  const notes = useAsyncValue(() => service.listNotedDays(), [service, revision], { keepPrevious: true })
  const rates = useMemo(
    () => (trends ? new Map(trends.perHabit30.map(({ habit, pct }) => [habit.id, pct])) : undefined),
    [trends],
  )
  const today = todayKey()

  // No habits yet: nothing to chart. Today alone — its invitation, and the day's colour and note.
  if (insight?.total === 0) {
    return (
      <div className="mx-auto h-full max-w-2xl overflow-y-auto">
        <DayEditor date={today} />
      </div>
    )
  }

  const numbers =
    insight && trends ? (
      <Panel aria-label="How it is going">
        {/* Pulled out by the tiles' own padding, as the dashboard's key numbers are. */}
        <ul className="-m-3 grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-1">
          <li className="px-3 py-2.5">
            <WeekRing insight={insight} size={52} />
          </li>
          <li className="px-3 py-2.5">
            <StatTile
              label="Last 7 days"
              value={percent(trends.last7Pct)}
              hint="of habits done"
              icon={TrendingUp}
              accent={ACCENT}
            />
          </li>
          <li className="px-3 py-2.5">
            <StatTile
              label="Last 30 days"
              value={percent(trends.last30Pct)}
              hint="of habits done"
              icon={TrendingUp}
              accent={ACCENT}
            />
          </li>
          <li className="px-3 py-2.5">
            <StatTile
              label="Perfect streak"
              value={`${trends.perfectStreak} ${trends.perfectStreak === 1 ? 'day' : 'days'}`}
              hint="every habit done"
              icon={Flame}
              accent={ACCENT}
            />
          </li>
          <li className="px-3 py-2.5">
            <StatTile
              label="Green days"
              value={trends.greenDays30}
              hint={`${trends.redDays30} red · last 30 days`}
              icon={Leaf}
              accent="var(--color-success)"
            />
          </li>
        </ul>
      </Panel>
    ) : (
      <Panel>
        <LoadingState className="py-4" />
      </Panel>
    )

  const history = (
    <Panel aria-label="Day by day" className="col-start-2 row-start-2">
      <PanelTitle title="Day by day" meta="habits done each day" />
      {insight ? <HabitsHeatmap insight={insight} weeks={HISTORY_WEEKS} /> : <LoadingState className="py-6" />}
    </Panel>
  )

  const streaks = (
    <Panel aria-label="Streaks" className="col-start-3 row-span-2 row-start-2 min-h-0 overflow-y-auto">
      <PanelTitle title="Streaks" meta="now · best" />
      {insight ? <StreakList insight={insight} rates={rates} /> : <LoadingState className="py-6" />}
    </Panel>
  )

  const journal = (
    <Panel aria-label="Notes" className="col-start-2 row-start-3 min-h-0 overflow-y-auto">
      <PanelTitle title="Notes" meta={notes && notes.length > 0 ? 'newest first' : undefined} />
      {notes === undefined ? (
        <LoadingState className="py-6" />
      ) : notes.length === 0 ? (
        <p className="text-sm text-ink-soft">A line written about a day — under Today — shows here, newest first.</p>
      ) : (
        <div className="-mx-2 space-y-0.5">
          {notes.map((log) => (
            <NotedDayRow key={log.id} log={log} plain />
          ))}
        </div>
      )}
    </Panel>
  )

  return (
    <div className="@container h-full">
      <div
        className={cn(
          'grid h-full grid-rows-[auto_auto_minmax(0,1fr)] gap-5',
          'grid-cols-[minmax(0,24rem)_minmax(0,1fr)_minmax(0,1fr)]',
          '@[80rem]:grid-cols-[minmax(0,28rem)_minmax(0,1fr)_minmax(0,1fr)]',
          '@[112rem]:grid-cols-[minmax(0,34rem)_minmax(0,1fr)_minmax(0,1fr)]',
        )}
      >
        {/* Today: the page itself, as on its tab — its rows are the module's own cards. */}
        <div className="col-start-1 row-span-3 row-start-1 -m-1 min-h-0 overflow-y-auto p-1 pr-2">
          <DayEditor date={today} />
        </div>
        <div className="col-span-2 col-start-2 row-start-1">{numbers}</div>
        {history}
        {streaks}
        {journal}
      </div>
    </div>
  )
}
