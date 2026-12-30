import { CalendarDays, Check, ChevronLeft, ChevronRight, Download, Dumbbell, Pencil, Plus, RotateCcw, Trophy } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createSettingsService } from '@/core/settings/settingsService'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { downloadCsv, toCsv } from '@/core/utils/csv'
import { addDays, formatDayLabel, formatShortDate, parseDateKey, todayKey } from '@/core/utils/dates'
import { Button, IconButton, LoadingState, Panel, ProgressBar, SearchInput, Select, Tabs } from '@/design/components'
import { formatTimeValue } from '@/design/dateInput'
import { GymEditor, type EditorTarget } from './GymEditor'
import { GymProgress } from './GymProgress'
import { GYM_MODULE, gymService, progress, scheduleOrder, setLabel, weeklyGoal, workoutRows, type GymEntry, type Kind } from './gym'

type Page = Kind | 'progress' | 'bests'
type Open = (target: EditorTarget) => void
type Progress = ReturnType<typeof progress>
const tabs = [
  { id: 'workout', label: 'Workouts' },
  { id: 'progress', label: 'Progress' },
  { id: 'session', label: 'Schedule' },
  { id: 'plan', label: 'Plans' },
  { id: 'bests', label: 'Personal bests' },
]
const empty = {
  workout: 'Log a workout to start tracking your training days and personal bests.',
  session: 'Schedule a workout here or choose Schedule on a training plan.',
  plan: 'Save the exercises and sets you often do together, then log or schedule the whole plan.',
}

function dayLabel(entry: GymEntry) {
  return formatShortDate(entry.day) + (entry.time ? ' at ' + formatTimeValue(entry.time) : '')
}

function week(today: string, offset = 0) {
  const start = addDays(today, offset * 7 - (parseDateKey(today).getDay() + 6) % 7)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

function useToday() {
  const [today, setToday] = useState(todayKey)
  useEffect(() => {
    const refresh = () => setToday(todayKey())
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return today
}

export function GymWidget() {
  const storage = useStorage()
  const data = useWidgetValue(() => gymService(storage).list().catch(() => null), [storage])
  if (!data) return <span className="text-xs text-ink-soft">{data === null ? 'Couldn’t load workouts' : 'Loading workouts…'}</span>
  const today = todayKey()
  const days = week(today)
  const { trained, streak } = progress(data.rows, today)
  const total = days.filter(day => trained.has(day)).length
  const next = data.rows.filter(row => row.kind === 'session' && row.day >= today).sort(scheduleOrder)[0]
  return (
    <span className="block space-y-2 text-xs text-ink-soft">
      <span className="block"><b className="text-lg font-semibold text-ink tabular-nums">{total}</b> {total === 1 ? 'day' : 'days'} this week</span>
      <span className="grid grid-cols-7 gap-1" aria-hidden>
        {days.map(day => <span key={day} className={`h-1.5 rounded-full ${trained.has(day) ? 'bg-success' : 'bg-line'}`} />)}
      </span>
      <span className="block truncate">{next ? `${dayLabel(next)} · ${next.title}` : trained.size ? `${streak}-day streak` : 'Log your first workout'}</span>
    </span>
  )
}

interface CalendarProps {
  today: string
  selected: string
  sessions: GymEntry[]
  stats: Progress
  selectDay: (day: string) => void
}

function TrainingWeek({ today, selected, sessions, stats, selectDay }: CalendarProps) {
  const [offset, setOffset] = useState(0)
  const days = week(today, offset)
  const storage = useStorage()
  const changed = useRemoteChanges(state => state.settings)
  const [revision, setRevision] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const settings = useModuleSettings(GYM_MODULE, { weeklyDays: 0 }, changed + revision)
  const goal = weeklyGoal(settings?.weeklyDays)
  const done = days.filter(day => stats.trained.has(day)).length
  async function saveGoal(weeklyDays: number) {
    setSaving(true)
    setError(false)
    try {
      await createSettingsService(storage).updateModuleSettings(GYM_MODULE, { weeklyDays })
      setRevision(value => value + 1)
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }
  const scheduled = new Set(sessions.map(session => session.day))
  const move = (n: number) => { setOffset(n); selectDay('') }
  return (
    <div className="min-w-0 rounded-panel border border-line bg-surface px-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-sm font-semibold">{formatShortDate(days[0])} – {formatShortDate(days[6])}</h3>
        <div className="flex items-center gap-1">
          {offset !== 0 && <Button size="sm" variant="ghost" onClick={() => move(0)}>This week</Button>}
          <IconButton label="Previous week" size="sm" onClick={() => move(offset - 1)}><ChevronLeft className="size-4" /></IconButton>
          <IconButton label="Next week" size="sm" onClick={() => move(offset + 1)}><ChevronRight className="size-4" /></IconButton>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1">
        {days.map(day => {
          const date = parseDateKey(day)
          const trained = stats.trained.has(day)
          const planned = scheduled.has(day)
          const title = formatDayLabel(day) + (trained ? ', trained' : '') + (planned ? ', scheduled' : '')
          return (
            <button key={day} type="button" title={title} aria-label={title} aria-pressed={selected === day}
              aria-current={day === today ? 'date' : undefined} onClick={() => selectDay(day === selected ? '' : day)}
              className={`flex min-w-0 flex-col items-center gap-1 rounded-control py-1.5 text-xs tabular-nums hover:bg-surface-2 ${selected === day ? 'bg-surface-2 ring-1 ring-ink' : ''}`}>
              <span className="text-ink-soft">{date.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
              <span className={`flex size-6 items-center justify-center rounded-full font-semibold ${trained ? 'bg-success text-surface' : day === today ? 'ring-1 ring-ink' : ''}`}>
                {date.getDate()}
              </span>
              <span className="flex h-3 items-center gap-0.5">
                {trained && <Check className="size-3 text-success" aria-hidden />}
                {planned && <span className="size-1.5 rounded-full bg-goals" />}
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-xs text-ink-soft">
        <label className="flex items-center gap-2">
          Weekly goal
          <Select disabled={saving || !settings} value={goal} onChange={event => void saveGoal(Number(event.target.value))}>
            <option value={0}>Off</option>
            {days.map((_, i) => <option key={i} value={i + 1}>{i + 1} {i ? 'days' : 'day'}</option>)}
          </Select>
        </label>
        <span className="min-w-32 flex-1 space-y-1 tabular-nums">
          <span className="block font-medium text-ink">
            {goal ? `${done} of ${goal} training days${done >= goal ? ' · Goal met' : ''}` : `${done} training ${done === 1 ? 'day' : 'days'}`}
          </span>
          {goal > 0 && <ProgressBar value={done} max={goal} label="Weekly training days" accent="var(--color-success)" />}
        </span>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-danger">Couldn’t save your weekly goal. Try again.</p>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-soft tabular-nums">
        <span>{stats.trained.size} workout {stats.trained.size === 1 ? 'day' : 'days'} all time</span>
        <span>{stats.streak}-day streak</span>
        <span>Best streak {stats.longest}</span>
      </div>
    </div>
  )
}

function WorkoutRow({ row, open, today }: { row: GymEntry; open: Open; today: string }) {
  const { kind, exercises } = row
  const count = exercises.reduce((n, exercise) => n + exercise.sets.length, 0)
  return (
    <li className="space-y-2 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          {row.day && <p className="text-xs text-ink-soft">{kind === 'session' && row.day < today && 'Overdue · '}{dayLabel(row)}</p>}
          <h4 className="text-sm font-semibold wrap-anywhere">{row.title}</h4>
        </div>
        <IconButton size="sm" label={`Edit ${row.title}`} onClick={() => open({ kind, entry: row })}><Pencil className="size-4" /></IconButton>
      </div>
      <details>
        <summary className="cursor-pointer text-xs text-ink-soft">
          {exercises.length} {exercises.length === 1 ? 'exercise' : 'exercises'}, {count} {count === 1 ? 'set' : 'sets'}
        </summary>
        <ul className="mt-2 space-y-2 border-l-2 border-line pl-3 text-xs">
          {exercises.map((exercise, i) => (
            <li className="wrap-anywhere" key={i}>
              <span className="font-medium">{exercise.name}</span>
              <div className="mt-0.5 text-ink-soft tabular-nums">{exercise.sets.map(set => setLabel(set, exercise.unit)).join(' · ')}</div>
            </li>
          ))}
        </ul>
      </details>
      <div className="flex flex-wrap gap-2">
        {/* Read as a plan, the workout is copied into a new one instead of being edited. */}
        {kind === 'workout' && <Button size="sm" onClick={() => open({ kind: 'workout', entry: { ...row, kind: 'plan', day: '', time: '' } })}>
          <RotateCcw className="size-3.5" />Log again
        </Button>}
        {kind === 'workout' && <Button size="sm" onClick={() => open({ kind: 'plan', entry: row })}>Save as plan</Button>}
        {kind === 'plan' && <Button size="sm" variant="primary" onClick={() => open({ kind: 'workout', entry: row })}>Log workout</Button>}
        {kind === 'plan' && <Button size="sm" onClick={() => open({ kind: 'session', entry: row })}>Schedule</Button>}
        {kind === 'session' && <Button size="sm" variant="primary" onClick={() => open({ kind: 'workout', entry: row })}>
          <Check className="size-4" />Complete workout
        </Button>}
      </div>
    </li>
  )
}

function Bests({ bests }: { bests: Progress['bests'] }) {
  if (!bests.length) return <p className="text-sm text-ink-soft">Log a workout to see your strongest lifts and highest rep counts.</p>
  return (
    <ul className="divide-y divide-line">
      {bests.map(({ name, heaviest, mostReps }) => (
        <li key={name} className="space-y-2 py-3">
          <h4 className="flex items-start gap-2 text-sm font-semibold wrap-anywhere"><Trophy className="size-4 shrink-0 text-ideas" />{name}</h4>
          {([['Heaviest', heaviest], ['Most reps', mostReps]] as const).map(([label, result]) => (
            result && <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
              <span className="text-ink-soft">{label} on {formatShortDate(result.day)}</span>
              <span className="font-semibold tabular-nums">{setLabel(result, result.unit)}</span>
            </div>
          ))}
        </li>
      ))}
    </ul>
  )
}

export function GymView() {
  const storage = useStorage()
  const changed = useRemoteChanges(state => state.data)
  const [retry, setRetry] = useState(0)
  const [editor, open] = useState<EditorTarget>()
  const [page, setPage] = useState<Page>('workout')
  const [day, setDay] = useState('')
  const [search, setSearch] = useState('')
  const today = useToday()
  const data = useAsyncValue(() => gymService(storage).list().catch(() => null), [storage, changed, retry], { keepPrevious: true })
  const stats = useMemo(() => progress(data?.rows ?? [], today), [data, today])

  function changePage(next: Page) {
    setPage(next)
    setSearch('')
    setDay('')
  }

  if (editor) return <GymEditor target={editor} close={kind => {
    if (kind) changePage(kind)
    open(undefined)
  }} />
  if (data === undefined) return <LoadingState />
  if (!data) return <Button onClick={() => setRetry(n => n + 1)}>Couldn’t load workouts. Try again</Button>
  const sessions = data.rows.filter(row => row.kind === 'session').sort(scheduleOrder)
  const next = sessions.find(row => row.day >= today) ?? sessions[0]
  const all = data.rows.filter(row => day ? row.day === day : row.kind === page)
  const needle = day ? '' : search.trim().toLowerCase()
  const rows = all.filter(row => [row.title, ...row.exercises.map(exercise => exercise.name)].some(name => name.toLowerCase().includes(needle)))
  if (day || page === 'session') rows.sort(scheduleOrder)
  if (page === 'workout' && !day) rows.sort((a, b) => scheduleOrder(b, a))

  return (
    <div className="min-w-0 space-y-4">
      <TrainingWeek today={today} selected={day} selectDay={setDay} sessions={sessions} stats={stats} />
      <div className="flex flex-wrap gap-2">
        {(!day || day <= today) && <Button variant="primary" onClick={() => open({ kind: 'workout', day: day || today })}>
          <Dumbbell className="size-4" />Log workout
        </Button>}
        {(!day || day >= today) && <Button onClick={() => open({ kind: 'session', day: day || today })}>
          <CalendarDays className="size-4" />Schedule
        </Button>}
        {!day && <Button variant="ghost" onClick={() => open({ kind: 'plan' })}><Plus className="size-4" />New plan</Button>}
      </div>
      {data.skipped > 0 && <p role="alert" className="text-xs text-danger">Couldn’t read {data.skipped} saved entries. Their data is unchanged.</p>}
      {day ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{formatDayLabel(day)}</h3>
          <Button size="sm" onClick={() => setDay('')}>Show all</Button>
        </div>
      ) : (
        <>
          {page === 'workout' && next && (
            <button className="flex w-full items-center gap-2 text-left text-sm" onClick={() => changePage('session')}>
              <span className="size-2 shrink-0 rounded-full bg-goals" />
              <span className="min-w-0 flex-1 truncate">{next.day < today ? 'Overdue' : 'Scheduled'} · {dayLabel(next)} · {next.title}</span>
              <ChevronRight className="size-4 shrink-0" />
            </button>
          )}
          <Tabs items={tabs} activeId={page} onSelect={id => changePage(id as Page)} accent="var(--color-goals)" />
        </>
      )}
      {!day && page !== 'bests' && page !== 'progress' && all.length > 5 && (
        <div className="flex items-center gap-2">
          <SearchInput className="min-w-0 flex-1" aria-label="Find a workout" placeholder="Workout or exercise…" value={search} onChange={event => setSearch(event.target.value)} />
          {page === 'workout' && <IconButton label="Download all workouts as CSV" tipAlign="end" onClick={() => downloadCsv('workouts', toCsv(workoutRows(data.rows)))}>
            <Download className="size-4" />
          </IconButton>}
        </div>
      )}
      {!day && page === 'bests' ? <Bests bests={stats.bests} /> : !day && page === 'progress' ? <GymProgress rows={data.rows} today={today} /> : rows.length ? (
        <ul className="divide-y divide-line">
          {rows.map(row => <WorkoutRow key={row.id} row={row} open={open} today={today} />)}
        </ul>
      ) : (
        <Panel className="text-sm text-ink-soft">{day || page === 'bests' || page === 'progress' ? 'No workouts or sessions on this day.' : needle ? 'Nothing matches.' : empty[page]}</Panel>
      )}
    </div>
  )
}
