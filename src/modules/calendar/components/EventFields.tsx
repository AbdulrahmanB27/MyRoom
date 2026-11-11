import { Hourglass } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { addDays, daysBetween, isDateKey } from '@/core/utils/dates'
import { accentFill } from '@/design/color'
import { cn } from '@/design/cn'
import {
  ColorSwatches,
  DateField,
  Input,
  SegmentedControl,
  Select,
  SettingRow,
  Switch,
  Textarea,
  TimeField,
  TitleField,
} from '@/design/components'
import { CALENDAR_COLORS, type EventRepeat, type MonthlyRule } from '../schema'
import { useWeekStart, weekStartIndex } from '../hooks/useCalendar'
import { eventInputOf, type EventForm, type RepeatEnds } from '../utils/eventForm'
import { durationLabel, repeatLabel, timeSpanLabel, weekOrder, weekdayName } from '../utils/format'
import { isLastOfMonth, nthOfMonth, weekdayOf } from '../utils/occurrences'
import { MINUTES_A_DAY, minutesBetween } from '../utils/progress'

const repeatOptions: { value: EventRepeat; label: string }[] = [
  { value: 'none', label: "Doesn't repeat" },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]

const endOptions: { value: RepeatEnds; label: string }[] = [
  { value: 'never', label: 'Never' },
  { value: 'on', label: 'On a day' },
  { value: 'after', label: 'After' },
]

/** What 'every N' counts, by the rule. */
const units: Record<EventRepeat, [string, string]> = {
  none: ['', ''],
  daily: ['day', 'days'],
  weekly: ['week', 'weeks'],
  monthly: ['month', 'months'],
  yearly: ['year', 'years'],
}

const ordinals = ['1st', '2nd', '3rd', '4th']

/** The weekdays with one more among them, in order. */
const withDay = (days: number[], day: number) => (days.includes(day) ? days : [...days, day].sort((a, b) => a - b))

const colors = CALENDAR_COLORS.map((color) => color.value)
const colorName = (value: string) =>
  CALENDAR_COLORS.find((color) => color.value.toLowerCase() === value.toLowerCase())?.name ?? 'This colour'

const accent = 'var(--color-calendar)'

/*
 * 44px to a finger (DESIGN_SYSTEM.md, tap targets) for the controls the
 * shared components don't size on touch yet: the Stops segments grow, the
 * swatches and the weekday toggles get a wider invisible hit area (::before
 * — ::after is the tooltip) — the toggles keep seven to a phone's row.
 */
const COARSE_SEGMENTS = 'pointer-coarse:[&>button]:min-h-11'
const COARSE_SWATCHES = [
  'py-1 pointer-coarse:gap-3 pointer-coarse:[&>button]:relative pointer-coarse:[&>button]:before:absolute',
  "pointer-coarse:[&>button]:before:-inset-1.5 pointer-coarse:[&>button]:before:content-['']",
].join(' ')
const COARSE_TOGGLE = [
  'pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-y-0 pointer-coarse:before:left-1/2',
  "pointer-coarse:before:w-11 pointer-coarse:before:-translate-x-1/2 pointer-coarse:before:content-['']",
].join(' ')

/**
 * One line of the form: its name, then the controls — beside it where the
 * form is wide enough (a page, a room overlay), above them on a phone.
 */
function Row({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="grid gap-1 @md:grid-cols-[5.5rem_minmax(0,1fr)] @md:items-center @md:gap-x-4">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-xs font-medium text-ink-soft">
          {label}
        </label>
      ) : (
        <span className="text-xs font-medium text-ink-soft">{label}</span>
      )}
      <div className="min-w-0">{children}</div>
      {hint && <div className="text-xs text-ink-faint @md:col-start-2">{hint}</div>}
    </div>
  )
}

/**
 * The weekdays a weekly event comes on: seven toggles in the reader's week
 * order, several allowed. The first date's weekday stays on — the series
 * starts there, so it can't skip its own first day.
 */
function WeekdayPicker({ days, onChange, weekStartsOn, labelledBy, startDay }: {
  days: number[]
  onChange: (days: number[]) => void
  weekStartsOn: 'monday' | 'sunday'
  labelledBy: string
  /** The first date's weekday, when it is a date. */
  startDay?: number
}) {
  const fill = accentFill(accent)
  return (
    <div role="group" aria-labelledby={labelledBy} className="grid max-w-80 grid-cols-7 gap-1">
      {weekOrder(weekStartsOn).map((day) => {
        const on = days.includes(day)
        const fixed = on && day === startDay
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            aria-disabled={fixed || undefined}
            aria-label={weekdayName(day)}
            data-tip={fixed ? `${weekdayName(day)} — the day it starts` : weekdayName(day)}
            onClick={() => {
              if (!fixed) onChange(on ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b))
            }}
            className={cn(
              'flex h-9 items-center justify-center rounded-control border text-xs font-medium transition-colors duration-150 pointer-coarse:h-11',
              COARSE_TOGGLE,
              on ? 'border-transparent text-surface' : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
              fixed && 'cursor-default',
            )}
            style={on ? { backgroundColor: fill } : undefined}
          >
            {weekdayName(day, 'short').slice(0, 2)}
          </button>
        )
      })}
    </div>
  )
}

/** The editor's fields, shared by a new event and an existing one. */
export function EventFields({ form, onChange, problem, autoFocus = false, onEnter }: {
  form: EventForm
  onChange: (form: EventForm) => void
  /** What keeps it from saving, if anything (eventProblem), said under the fields. */
  problem?: string
  /** Start in the title: a new event, where the title is the first thing to say. */
  autoFocus?: boolean
  /** Enter in the title: create or save, as a one-line form would. */
  onEnter?: () => void
}) {
  const id = useId()
  const weekStartsOn = useWeekStart()
  const weekStart = weekStartIndex(weekStartsOn)
  const edit = (patch: Partial<EventForm>) => onChange({ ...form, ...patch })

  function moveDate(date: string) {
    if (!isDateKey(date)) return
    const patch: Partial<EventForm> = { date }
    // A long event keeps its length when its first day moves.
    if (form.endDate && isDateKey(form.date)) patch.endDate = addDays(date, daysBetween(form.date, form.endDate))
    // The weekly rule's own day goes with the date; days chosen by hand stay, the new start's weekday joining them.
    if (isDateKey(form.date) && form.repeatDays.length === 1 && form.repeatDays[0] === weekdayOf(form.date)) {
      patch.repeatDays = [weekdayOf(date)]
    } else if (form.repeatDays.length > 0) {
      patch.repeatDays = withDay(form.repeatDays, weekdayOf(date))
    }
    // A 5th weekday isn't in every month: the last is what that can mean — and the last fits only a last.
    if (form.repeatMonthly === 'nth' && nthOfMonth(date) > 4) patch.repeatMonthly = 'last'
    if (form.repeatMonthly === 'last' && !isLastOfMonth(date)) patch.repeatMonthly = 'nth'
    edit(patch)
  }

  function setRepeat(repeat: EventRepeat) {
    const patch: Partial<EventForm> = { repeat }
    if (repeat === 'weekly' && isDateKey(form.date)) patch.repeatDays = withDay(form.repeatDays, weekdayOf(form.date))
    edit(patch)
  }

  const valid = isDateKey(form.date)
  const repeating = form.repeat !== 'none'
  const rule = repeating && valid ? repeatLabel({ ...eventInputOf(form), repeat: form.repeat }, { weekStartsOn }) : undefined
  const days = valid && isDateKey(form.endDate) && form.endDate > form.date ? daysBetween(form.date, form.endDate) : 0
  // Timed and under a day — a night flight over midnight too — it lasts hours; else days.
  const duration =
    !form.allDay && form.startTime && form.endTime && minutesBetween(form.startTime, form.endTime, days) < MINUTES_A_DAY
      ? timeSpanLabel(form.startTime, form.endTime, days)
      : days > 0
        ? durationLabel(form.date, form.endDate)
        : undefined

  const weekday = valid ? weekdayName(weekdayOf(form.date)) : ''
  const nth = valid ? nthOfMonth(form.date) : 1
  const monthlyOptions: { value: MonthlyRule; label: string }[] = [
    { value: 'day', label: valid ? `On day ${Number(form.date.slice(8))}` : 'On the same day' },
    ...(nth <= 4 ? [{ value: 'nth' as const, label: `On the ${ordinals[nth - 1]} ${weekday}` }] : []),
    ...(valid && (isLastOfMonth(form.date) || form.repeatMonthly === 'last')
      ? [{ value: 'last' as const, label: `On the last ${weekday}` }]
      : []),
  ]
  const [one, many] = units[form.repeat]
  const every = Number(form.repeatEvery) || 0

  return (
    <div className="@container space-y-4">
      <TitleField
        value={form.title}
        onChange={(event) => edit({ title: event.target.value })}
        onEnter={onEnter}
        placeholder="What's happening?"
        aria-label="Event title"
        autoComplete="off"
        autoFocus={autoFocus}
      />

      <div className="space-y-3">
        <Row label="Starts" htmlFor={`${id}-start`}>
          <div className="flex gap-2">
            <DateField
              id={`${id}-start`}
              value={form.date}
              onChange={moveDate}
              weekStartsOn={weekStart}
              accent={accent}
              aria-label="Starts"
              className="min-w-0 flex-1 @md:max-w-60"
            />
            {!form.allDay && (
              <TimeField
                value={form.startTime}
                onChange={(startTime) => edit({ startTime })}
                accent={accent}
                aria-label="Start time"
                className="w-32 shrink-0"
              />
            )}
          </div>
        </Row>
        <Row label="Ends" htmlFor={`${id}-end`} hint={duration && `Lasts ${duration.charAt(0).toLowerCase()}${duration.slice(1)}`}>
          <div className="flex gap-2">
            <DateField
              id={`${id}-end`}
              value={form.endDate}
              onChange={(endDate) => edit({ endDate })}
              min={valid ? form.date : undefined}
              weekStartsOn={weekStart}
              clearable
              placeholder="The same day"
              accent={accent}
              aria-label="Ends (last day)"
              className="min-w-0 flex-1 @md:max-w-60"
            />
            {!form.allDay && (
              <TimeField
                value={form.endTime}
                onChange={(endTime) => edit({ endTime })}
                clearable
                placeholder="Any time"
                accent={accent}
                aria-label="End time"
                className="w-32 shrink-0"
              />
            )}
          </div>
        </Row>
        <div className="@md:pl-[6.5rem]">
          {/* A label around the switch: the words toggle it too. */}
          <label className="inline-flex cursor-pointer items-center gap-2.5 py-1 text-sm">
            <Switch
              checked={form.allDay}
              accent={accent}
              // A timed event starts somewhere sensible rather than with an error.
              onChange={(allDay) => edit({ allDay, startTime: allDay ? form.startTime : form.startTime || '09:00' })}
            />
            All day
          </label>
        </div>
      </div>

      <div className="space-y-3 border-t border-line pt-4">
        <Row label="Repeats">
          <Select
            value={form.repeat}
            onChange={(event) => setRepeat(event.target.value as EventRepeat)}
            aria-label="Repeats"
            className="w-full @md:max-w-60"
          >
            {repeatOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Row>
        {repeating && (
          <>
            <Row label="Every" htmlFor={`${id}-every`}>
              <span className="flex items-center gap-2 text-sm text-ink">
                <Input
                  id={`${id}-every`}
                  inputMode="numeric"
                  value={form.repeatEvery}
                  onChange={(event) => edit({ repeatEvery: event.target.value.replace(/\D/g, '').slice(0, 2) })}
                  aria-label={`Every how many ${many}`}
                  className="w-16 text-center tabular-nums"
                />
                {every === 1 ? one : many}
              </span>
            </Row>
            {form.repeat === 'weekly' && (
              <Row label="On">
                <span id={`${id}-days`} className="sr-only">
                  On these days
                </span>
                <WeekdayPicker
                  days={form.repeatDays}
                  onChange={(repeatDays) => edit({ repeatDays })}
                  weekStartsOn={weekStartsOn}
                  labelledBy={`${id}-days`}
                  startDay={valid ? weekdayOf(form.date) : undefined}
                />
              </Row>
            )}
            {form.repeat === 'monthly' && (
              <Row label="On">
                <Select
                  value={form.repeatMonthly}
                  onChange={(event) => edit({ repeatMonthly: event.target.value as MonthlyRule })}
                  aria-label="Which day of the month"
                  className="w-full @md:max-w-60"
                >
                  {monthlyOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Row>
            )}
            <Row label="Stops">
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  options={endOptions}
                  value={form.repeatEnds}
                  onChange={(repeatEnds) => edit({ repeatEnds })}
                  accent={accent}
                  activation="auto"
                  aria-label="When the repeat stops"
                  className={COARSE_SEGMENTS}
                />
                {form.repeatEnds === 'on' && (
                  <DateField
                    value={form.repeatUntil}
                    onChange={(repeatUntil) => edit({ repeatUntil })}
                    min={valid ? form.date : undefined}
                    weekStartsOn={weekStart}
                    placeholder="Its last day"
                    accent={accent}
                    aria-label="Repeats until"
                    className="w-56 max-w-full"
                  />
                )}
                {form.repeatEnds === 'after' && (
                  <span className="flex items-center gap-2 text-sm text-ink">
                    <Input
                      inputMode="numeric"
                      value={form.repeatCount}
                      onChange={(event) => edit({ repeatCount: event.target.value.replace(/\D/g, '').slice(0, 3) })}
                      aria-label="How many times in all"
                      className="w-16 text-center tabular-nums"
                    />
                    {Number(form.repeatCount) === 1 ? 'time' : 'times'}
                  </span>
                )}
              </div>
            </Row>
            {rule && (
              <p className="text-xs text-ink-soft @md:pl-[6.5rem]" aria-live="polite">
                {rule}
              </p>
            )}
          </>
        )}
        <Row label="Colour">
          <ColorSwatches
            colors={colors}
            value={form.color}
            onChange={(color) => edit({ color })}
            label="Colour"
            nameOf={colorName}
            className={COARSE_SWATCHES}
          />
        </Row>
      </div>

      <SettingRow
        as="label"
        label={
          <span className="flex items-center gap-1.5">
            <Hourglass className="size-4 shrink-0" style={{ color: accent }} />
            Count down to this
          </span>
        }
        description="Days left on the Countdowns tab — and on the Calendar card, when it's the nearest or you pin it."
        className="border-y border-line"
      >
        <Switch checked={form.countdown} accent={accent} onChange={(countdown) => edit({ countdown })} />
      </SettingRow>
      <Textarea
        value={form.notes}
        onChange={(event) => edit({ notes: event.target.value })}
        placeholder="Notes — where, who, what to bring"
        aria-label="Notes"
        rows={3}
      />
      {problem && (
        <p role="status" className="text-xs text-ink-soft">
          {problem.charAt(0).toUpperCase() + problem.slice(1)}.
        </p>
      )}
    </div>
  )
}
