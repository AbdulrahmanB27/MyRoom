import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useDraftState } from '@/core/drafts/useDraft'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { isDateKey, todayKey } from '@/core/utils/dates'
import { Button, DetailToolbar, DraftNotice, Panel } from '@/design/components'
import { useUnsavedEscape } from '@/design/keyboard'
import { EventFields } from '../components/EventFields'
import { backLink, backState, useBackTo, useCalendarService } from '../hooks/useCalendar'
import { eventProblem } from '../services/calendar.service'
import { completeForm, emptyEventForm, eventInputOf, type EventForm } from '../utils/eventForm'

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
 * own day when that view was the month. The form ends in its own Create,
 * so a long one on a phone needs no trip back to the top.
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
  const [kept, setForm, clearForm] = useDraftState<EventForm>('calendar.new', blank)
  // A draft kept by an older version lacks the newer fields: they start blank.
  const form = completeForm(kept, blank)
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

  const leave = () => navigate(back, { state: backState(base, back) })

  // Esc goes back, keeping what was typed; Ctrl+S creates.
  useUnsavedEscape({
    dirty,
    kept: true,
    onLeave: leave,
    onSave: () => void create(),
    saveLabel: 'Create',
  })

  const heading = form.countdown ? 'New countdown' : 'New event'
  return (
    <div className="space-y-6">
      <DetailToolbar
        backTo={backLink(base, back)}
        backLabel="Calendar"
        notice={<DraftNotice show={dirty} restored={restored && dirty} onDiscard={clearForm} />}
      />

      <Panel aria-labelledby="new-event-heading" className="space-y-4">
        <h1 id="new-event-heading" className="sr-only">
          {heading}
        </h1>
        <EventFields
          form={form}
          onChange={setForm}
          problem={dirty ? problem : undefined}
          autoFocus
          onEnter={() => void create()}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={leave}>
            Cancel
          </Button>
          <Button variant="primary" disabled={Boolean(problem) || saving} onClick={() => void create()}>
            <Plus className="size-4" /> {form.countdown ? 'Create countdown' : 'Create'}
          </Button>
        </div>
      </Panel>
    </div>
  )
}
