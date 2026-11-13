import { Flag, ListChecks, Target, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { parseDateKey, todayKey } from '@/core/utils/dates'
import { formatDate } from '@/core/utils/formatDate'
import { StatTile } from '@/design/charts'
import { EmptyState, LoadingState, Panel, ReorderGrip, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import { useDragReorder } from '@/design/useDragReorder'
import { GoalTile } from '../components/GoalTile'
import { goalsChanged, useGoalsRevision, useGoalsService } from '../hooks/useGoals'
import { StepsThisMonth, StepsWeekly } from '../insight/GoalsInsight'
import { openSteps } from '../services/steps'

const ACCENT = 'var(--color-goals)'
/** Weeks in the full view's chart: a quarter. */
const WEEKS = 12
/** Reached goals listed beside the board; Completed holds them all. */
const REACHED = 5

const DAY_MS = 86_400_000
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
const monthDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

/** 'Jan 11': the year is in the distance beside it. */
const shortDay = (date: string) => monthDay.format(parseDateKey(date))

/** How far a date is from today, in the unit that reads best: 'tomorrow', 'in 3 weeks', '2 days ago'. */
function fromNow(date: string, today: string): string {
  const days = Math.round((parseDateKey(date).getTime() - parseDateKey(today).getTime()) / DAY_MS)
  const size = Math.abs(days)
  if (size < 14) return relative.format(days, 'day')
  if (size < 61) return relative.format(Math.round(days / 7), 'week')
  if (size < 365) return relative.format(Math.round(days / 30.4), 'month')
  return relative.format(Math.round(days / 365), 'year')
}

/**
 * Goals full screen (manifest `fullView`): the wall itself. The key numbers
 * along the top; the active goals as a board of tiles, each with its
 * progress and its next steps to tick off in place, filling the room; and
 * beside it the steps done each week, the dated goals by date, and the
 * goals reached lately. The
 * board and the rail each scroll on their own; the tabs above keep every
 * section one click away.
 */
export function GoalsFullView() {
  const service = useGoalsService()
  const base = useModuleBasePath('goals')
  const revision = useGoalsRevision()
  const keep = { keepPrevious: true }
  const active = useAsyncValue(() => service.goalDetails('active'), [service, revision], keep)
  const completed = useAsyncValue(() => service.goalSummaries('completed'), [service, revision], keep)
  const insight = useAsyncValue(() => service.getInsight({ weeks: WEEKS }), [service, revision], keep)

  const byId = new Map((active ?? []).map((detail) => [detail.goal.id, detail]))
  // Your order, as in Active (which the board stands in for here): Roadmaps and the other lists follow it.
  const { order, itemProps, handleProps } = useDragReorder({
    ids: (active ?? []).map((detail) => detail.goal.id),
    onReorder: async (ids) => {
      await service.reorderGoals(ids)
      goalsChanged()
    },
  })

  if (!active || !completed || !insight) return <LoadingState />

  const moved = insight.weekly.some((week) => week.count > 0)
  if (active.length === 0 && completed.length === 0 && !moved) {
    return (
      <div className="mx-auto max-w-2xl pt-6">
        <EmptyState
          icon={Target}
          accent={ACCENT}
          title="No goals on the wall yet"
          description="Name one above. Break it into steps when you're ready, and steps into smaller ones — the next one stays visible."
        />
      </div>
    )
  }

  const toGo = active.reduce((sum, { steps }) => sum + openSteps(steps).length, 0)
  const planned = active.filter(({ stepCount }) => stepCount > 0).length
  const unplanned = active.length - planned
  const today = todayKey()
  // The dated goals by date, any already past first (in the danger colour).
  const dated = active
    .filter(({ goal }) => goal.targetDate !== undefined)
    .sort((a, b) => a.goal.targetDate!.localeCompare(b.goal.targetDate!))
  const reached = [...completed].sort((a, b) => (b.goal.completedAt ?? '').localeCompare(a.goal.completedAt ?? ''))
  const year = today.slice(0, 4)
  const reachedThisYear = reached.filter(({ goal }) => goal.completedAt?.startsWith(year)).length

  return (
    <div className="@container flex flex-col gap-6 lg:h-[calc(100dvh-14.75rem)] lg:min-h-[36rem]">
      <section aria-label="Key numbers">
        <Panel className="py-4">
          <ul className="grid grid-cols-4 gap-6">
            <li className="min-w-0">
              <StatTile
                label="Active goals"
                value={active.length}
                hint={unplanned > 0 ? `${unplanned} without steps yet` : 'Every one has a roadmap'}
                accent={ACCENT}
                icon={Flag}
              />
            </li>
            <li className="min-w-0">
              <StatTile
                label="Steps to go"
                value={toGo}
                hint={`across ${planned} ${planned === 1 ? 'roadmap' : 'roadmaps'}`}
                accent={ACCENT}
                icon={ListChecks}
              />
            </li>
            <li className="min-w-0">
              <StepsThisMonth insight={insight} />
            </li>
            <li className="min-w-0">
              <StatTile
                label="Reached"
                value={completed.length}
                hint={`${reachedThisYear} this year`}
                accent={ACCENT}
                icon={Trophy}
              />
            </li>
          </ul>
        </Panel>
      </section>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_24rem] gap-6 @[100rem]:grid-cols-[minmax(0,1fr)_28rem]">
        <section aria-label="On the wall" className="flex min-h-0 min-w-0 flex-col gap-3">
          <SectionHeader title="On the wall" description={`${active.length} active · in your order — drag to change it`} />
          {active.length === 0 ? (
            <EmptyState
              icon={Target}
              accent={ACCENT}
              title="Nothing on the wall right now"
              description="Every goal here is reached. Name the next one above."
            />
          ) : (
            // Its own scroll: a long wall never pushes the rail out of view. Padded so focus rings aren't clipped.
            <div className="-m-1 min-h-0 flex-1 overflow-y-auto p-1">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(22rem,1fr))] gap-4">
                {order.map((id) => {
                  const detail = byId.get(id)
                  if (!detail) return null
                  return (
                    <GoalTile
                      key={id}
                      detail={detail}
                      item={itemProps(id)}
                      grip={<ReorderGrip name={detail.goal.title} className="-ml-1.5 h-6 w-5" {...handleProps(id)} />}
                    />
                  )
                })}
              </div>
            </div>
          )}
        </section>

        <aside aria-label="How the wall is moving" className="-m-1 flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto p-1">
          <Panel className="space-y-3">
            <h3 className="flex items-baseline justify-between gap-3 text-sm font-semibold">
              Steps done each week
              <span className="text-xs font-normal text-ink-faint">last {WEEKS} weeks</span>
            </h3>
            <StepsWeekly weekly={insight.weekly} height={112} />
          </Panel>

          <Panel className="space-y-2">
            <h3 className="text-sm font-semibold">Targets ahead</h3>
            {dated.length === 0 ? (
              <p className="text-sm text-ink-soft">No dates set. Give a goal a target on its page and it lines up here.</p>
            ) : (
              <ul className="-mx-2">
                {dated.map(({ goal }) => {
                  const late = goal.targetDate! < today
                  return (
                    <li key={goal.id}>
                      <Link
                        to={`${base}/goal/${goal.id}`}
                        className="flex items-baseline gap-3 rounded-control px-2 py-2 transition-colors duration-150 hover:bg-surface-2/60"
                      >
                        <span className="w-12 shrink-0 text-xs font-medium text-ink-soft tabular-nums">
                          {shortDay(goal.targetDate!)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm text-ink">{goal.title}</span>
                        <span className={cn('shrink-0 text-xs tabular-nums', late ? 'text-danger' : 'text-ink-faint')}>
                          {late ? `due ${fromNow(goal.targetDate!, today)}` : fromNow(goal.targetDate!, today)}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>

          <Panel className="space-y-2">
            <h3 className="flex items-baseline justify-between gap-3 text-sm font-semibold">
              Recently reached
              {reached.length > REACHED && (
                <Link
                  to={`${base}/completed`}
                  className="text-xs font-normal text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                >
                  All {reached.length}
                </Link>
              )}
            </h3>
            {reached.length === 0 ? (
              <p className="text-sm text-ink-soft">Goals you reach land here — proof the wall works.</p>
            ) : (
              <ul className="-mx-2">
                {reached.slice(0, REACHED).map(({ goal }) => (
                  <li key={goal.id}>
                    <Link
                      to={`${base}/goal/${goal.id}`}
                      className="flex items-center gap-2.5 rounded-control px-2 py-2 transition-colors duration-150 hover:bg-surface-2/60"
                    >
                      <Trophy className="size-4 shrink-0" style={{ color: ACCENT }} />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{goal.title}</span>
                      {goal.completedAt && (
                        <span className="shrink-0 text-xs text-ink-faint tabular-nums">{formatDate(goal.completedAt)}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  )
}
