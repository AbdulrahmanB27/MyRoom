import { ArrowLeft, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useDraftState } from '@/core/drafts/useDraft'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { isDateKey, todayKey } from '@/core/utils/dates'
import { Button, DraftNotice, Panel } from '@/design/components'
import { useUnsavedEscape } from '@/design/keyboard'
import { EventFields } from '../components/EventFields'
import { backState, useBackTo, useCalendarService } from '../hooks/useCalendar'
import { eventProblem } from '../services/calendar.service'
import { emptyEventForm, eventInputOf, type EventForm } from '../utils/eventForm'

/** What the view that opened the editor passes along: the day it had open, or that it wants a countdown. */
interface NewEventState {
  date?: unknown
  countdown?: unknown
}

const same = (a: EventForm, b: EventForm) => JSON.stringify(a) === JSON.stringify(b)

/**
 * A new event with every option. Whatever is typed is kept if you leave
 * and comes back the next time this opens (the notice offers to discard
 * it); creating goes back to the view that opened it — to the new event's
 * own day when that view was the month.
 */
export function NewEventView() {
  const navigate = useNavigate()
  const base = useModuleBasePath('calendar')
  const back = useBackTo(base)
  const service = useCalendarService()
  const state = (useLocation().state ?? {}) as NewEventState

  const [blank] = useState(() =>
    emptyEventForm(isDateKey(state.date) ? state.date : todayKey(), state.countdown === true),
  )
  const [form, setForm, clearForm] = useDraftState<EventForm>('calendar.new', blank)
  // A form that opens differing from blank came back from last time.
  const [restored] = useState(() => !same(form, blank))
  const dirty = !same(form, blank)
  const problem = eventProblem(eventInputOf(form))
  const [saving, setSaving] = useState(false)

  async function create() {
    if (problem || saving) return
    setSaving(true)
    try {
      const event = await service.createEvent(eventInputOf(form))
      clearForm()
      const fromMonth = back === base || back.startsWith(`${base}/day/`) || back.startsWith(`${base}/month/`)
      navigate(fromMonth ? `${base}/day/${event.date}` : back, { replace: true })
    } finally {
      setSaving(false)
    }
  }

  // Esc goes back, keeping what was typed; Ctrl+S creates.
  useUnsavedEscape({
    dirty,
    kept: true,
    onLeave: () => navigate(back, { state: backState(base, back) }),
    onSave: () => void create(),
    saveLabel: 'Create',
  })

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={back}
          state={backState(base, back)}
          className="flex items-center gap-1.5 text-sm text-ink-soft transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="size-4" /> Calendar
        </Link>
        <div className="relative flex items-center gap-2">
          <Button size="sm" variant="primary" disabled={Boolean(problem) || saving} onClick={() => void create()}>
            <Plus className="size-4" /> Create
          </Button>
          <DraftNotice
            show={dirty}
            restored={restored && dirty}
            onDiscard={clearForm}
            className="absolute top-full right-0 z-10 mt-1.5"
          />
        </div>
      </div>

      <Panel className="space-y-4">
        <h1 className="text-sm font-semibold">{form.countdown ? 'New countdown' : 'New event'}</h1>
        <EventFields form={form} onChange={setForm} problem={dirty ? problem : undefined} autoFocus />
      </Panel>
    </div>
  )
}
