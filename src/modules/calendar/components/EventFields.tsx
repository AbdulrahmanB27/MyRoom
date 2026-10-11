import { Hourglass, X } from 'lucide-react'
import { addDays, daysBetween, isDateKey } from '@/core/utils/dates'
import { IconButton, Input, Select, Textarea } from '@/design/components'
import { cn } from '@/design/cn'
import { CALENDAR_COLORS, type EventRepeat } from '../schema'
import type { EventForm } from '../utils/eventForm'
import { repeatLabel } from '../utils/format'

const repeatOptions: { value: EventRepeat; label: string }[] = [
  { value: 'none', label: "Doesn't repeat" },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
]

const label = 'mb-1 block text-xs font-medium text-ink-soft'

/** The editor's fields, shared by a new event and an existing one. */
export function EventFields({ form, onChange, problem, autoFocus = false }: {
  form: EventForm
  onChange: (form: EventForm) => void
  /** What keeps it from saving, if anything (eventProblem), said under the fields. */
  problem?: string
  /** Start in the title: a new event, where the title is the first thing to say. */
  autoFocus?: boolean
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

  const rule = form.repeat !== 'none' && isDateKey(form.date) ? repeatLabel(form) : undefined

  return (
    <div className="space-y-4">
      <Input
        value={form.title}
        onChange={(event) => edit({ title: event.target.value })}
        placeholder="What's happening?"
        aria-label="Event title"
        autoComplete="off"
        autoFocus={autoFocus}
        className="text-base font-semibold"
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
        <label className="flex items-center gap-2 py-2 text-sm">
          <input
            type="checkbox"
            checked={form.allDay}
            // A timed event starts somewhere sensible rather than with an error.
            onChange={(event) => {
              const allDay = event.target.checked
              edit({ allDay, startTime: allDay ? form.startTime : form.startTime || '09:00' })
            }}
            className="size-4 accent-[var(--color-calendar)]"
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
          {rule && <span className="mt-1 block text-xs text-ink-soft/80">{rule}</span>}
        </label>
        <div className="text-sm">
          <span className={label}>Colour</span>
          <span className="flex flex-wrap items-center gap-1.5 py-1.5" role="radiogroup" aria-label="Colour">
            {CALENDAR_COLORS.map((color) => (
              <button
                key={color.value}
                type="button"
                role="radio"
                aria-checked={form.color === color.value}
                aria-label={color.name}
                data-tip={color.name}
                onClick={() => edit({ color: color.value })}
                className={cn(
                  'size-6 rounded-full transition-transform duration-150',
                  form.color === color.value ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : 'hover:scale-110',
                )}
                style={{ backgroundColor: color.value }}
              />
            ))}
          </span>
        </div>
      </div>
      <label className="flex items-start gap-2.5 rounded-control border border-line bg-surface-2/40 px-3 py-2.5 text-sm">
        <input
          type="checkbox"
          checked={form.countdown}
          onChange={(event) => edit({ countdown: event.target.checked })}
          className="mt-0.5 size-4 shrink-0 accent-[var(--color-calendar)]"
        />
        <span>
          <span className="flex items-center gap-1.5 font-medium">
            <Hourglass className="size-3.5" style={{ color: 'var(--color-calendar)' }} />
            Count down to this
          </span>
          <span className="block text-xs text-ink-soft">
            Days left on the Countdowns tab — and on the Calendar card, when it's the nearest or you pin it.
          </span>
        </span>
      </label>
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
