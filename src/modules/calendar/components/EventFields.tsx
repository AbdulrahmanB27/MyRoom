import { Hourglass, X } from 'lucide-react'
import { addDays, daysBetween, isDateKey } from '@/core/utils/dates'
import { ColorSwatches, IconButton, Input, Select, SettingRow, Switch, Textarea, TitleField } from '@/design/components'
import { CALENDAR_COLORS, type EventRepeat } from '../schema'
import { eventInputOf, type EventForm } from '../utils/eventForm'
import { repeatLabel } from '../utils/format'

const repeatOptions: { value: EventRepeat; label: string }[] = [
  { value: 'none', label: "Doesn't repeat" },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
]

const label = 'mb-1 block text-xs font-medium text-ink-soft'

const colors = CALENDAR_COLORS.map((color) => color.value)
const colorName = (value: string) =>
  CALENDAR_COLORS.find((color) => color.value.toLowerCase() === value.toLowerCase())?.name ?? 'This colour'

const accent = 'var(--color-calendar)'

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
  const edit = (patch: Partial<EventForm>) => onChange({ ...form, ...patch })

  function moveDate(date: string) {
    // A multi-day event keeps its length when its first day moves.
    if (form.endDate && isDateKey(form.date) && isDateKey(date)) {
      edit({ date, endDate: addDays(date, daysBetween(form.date, form.endDate)) })
    } else {
      edit({ date })
    }
  }

  const rule = form.repeat !== 'none' && isDateKey(form.date) ? repeatLabel({ ...eventInputOf(form), repeat: form.repeat }) : undefined

  return (
    <div className="space-y-4">
      <TitleField
        value={form.title}
        onChange={(event) => edit({ title: event.target.value })}
        onEnter={onEnter}
        placeholder="What's happening?"
        aria-label="Event title"
        autoComplete="off"
        autoFocus={autoFocus}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className={label}>{form.endDate ? 'First day' : 'Day'}</span>
          <Input type="date" value={form.date} onChange={(event) => moveDate(event.target.value)} aria-label="Day" />
        </label>
        <div className="text-sm">
          <span className={label}>Last day (for more than one)</span>
          <span className="flex items-center gap-1">
            <Input
              type="date"
              value={form.endDate}
              min={form.date || undefined}
              onChange={(event) => edit({ endDate: event.target.value })}
              aria-label="Last day"
              className="min-w-0 flex-1"
            />
            {/* A date field has no empty button of its own in every browser. */}
            {form.endDate && (
              <IconButton label="Just the one day" tipAlign="end" onClick={() => edit({ endDate: '' })}>
                <X className="size-4" />
              </IconButton>
            )}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        {/* A label around the switch: the words toggle it too. */}
        <label className="flex cursor-pointer items-center gap-2.5 py-2 text-sm">
          <Switch
            checked={form.allDay}
            accent={accent}
            // A timed event starts somewhere sensible rather than with an error.
            onChange={(allDay) => edit({ allDay, startTime: allDay ? form.startTime : form.startTime || '09:00' })}
          />
          All day
        </label>
        {!form.allDay && (
          <>
            <label className="block text-sm">
              <span className={label}>Starts</span>
              <Input
                type="time"
                value={form.startTime}
                onChange={(event) => edit({ startTime: event.target.value })}
                aria-label="Start time"
                className="w-32"
              />
            </label>
            <label className="block text-sm">
              <span className={label}>{form.endDate ? 'Ends (on the last day)' : 'Ends'}</span>
              <Input
                type="time"
                value={form.endTime}
                onChange={(event) => edit({ endTime: event.target.value })}
                aria-label="End time"
                className="w-32"
              />
            </label>
          </>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className={label}>Repeats</span>
          <Select
            value={form.repeat}
            onChange={(event) => edit({ repeat: event.target.value as EventRepeat })}
            aria-label="Repeats"
            className="w-full"
          >
            {repeatOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          {rule && <span className="mt-1 block text-xs text-ink-faint">{rule}</span>}
        </label>
        <div className="text-sm">
          <span className={label}>Colour</span>
          <ColorSwatches
            colors={colors}
            value={form.color}
            onChange={(color) => edit({ color })}
            label="Colour"
            nameOf={colorName}
            className="py-1.5"
          />
        </div>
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
