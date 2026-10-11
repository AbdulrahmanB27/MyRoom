import { Archive, ArchiveRestore, ArrowLeft, Check, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { clearDraft } from '@/core/drafts/draftStore'
import { useDraftedForm } from '@/core/drafts/useDraft'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { todayKey } from '@/core/utils/dates'
import { formatDate } from '@/core/utils/formatDate'
import { Button, DraftNotice, Panel } from '@/design/components'
import { useUnsavedEscape } from '@/design/keyboard'
import { DeleteEventDialog } from '../components/DeleteEventDialog'
import { EventFields } from '../components/EventFields'
import { useBackTo, useCalendarService } from '../hooks/useCalendar'
import { eventProblem } from '../services/calendar.service'
import { countdownFor, countdownLabel } from '../utils/countdown'
import { eventFormOf, eventInputOf } from '../utils/eventForm'
import { formatEventDate } from '../utils/format'

/**
 * One event, editable. Unsaved edits stay a draft if you leave; it goes
 * back to the view that opened it (the month at that day, Upcoming,
 * Countdowns). Deleting for good is offered once it is archived.
 */
export function EventEditorView() {
  const { eventId = '' } = useParams()
  const navigate = useNavigate()
  const base = useModuleBasePath('calendar')
  const back = useBackTo(base)
  const service = useCalendarService()

  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  // undefined = loading, null = not found. A refresh keeps the form mounted (Ctrl+S stays in the field).
  const event = useAsyncValue(
    () => service.getEvent(eventId).then((found) => found ?? null),
    [service, eventId, version],
    { keepPrevious: true },
  )
  const stored = useMemo(() => (event ? eventFormOf(event) : null), [event])
  const { draft, setDraft, dirty, restored, discard, save: saveDraft } = useDraftedForm(
    'calendar.event',
    event?.id,
    stored,
  )
  const problem = draft ? eventProblem(eventInputOf(draft)) : undefined
  const savable = dirty && !problem
  const [saved, setSaved] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function save() {
    if (!event || !savable) return
    await saveDraft((value) => service.updateEvent(event.id, eventInputOf(value)))
    refresh()
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  // Esc goes back like the link does — an unsaved edit stays as a draft; Ctrl+S saves.
  useUnsavedEscape({ dirty, kept: true, onLeave: () => navigate(back), onSave: () => void save() })

  if (event === undefined || (event && !draft)) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (event === null || !draft) {
    return (
      <div className="space-y-4 py-10 text-center text-sm text-ink-soft">
        <p>This event does not exist (anymore).</p>
        <Link to={base} className="underline underline-offset-4">
          Back to the calendar
        </Link>
      </div>
    )
  }

  const today = todayKey()
  // What it counts to, as saved — a repeating event's next time round.
  const next = !event.archived && (event.countdown || event.repeat !== 'none') ? countdownFor(event, today) : undefined
  const nextLine =
    next && !next.passed
      ? `${event.repeat === 'none' ? '' : 'Next: '}${formatEventDate(next.date, today)} · ${countdownLabel(next)} · `
      : ''

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={back}
          className="flex items-center gap-1.5 text-sm text-ink-soft transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="size-4" /> Calendar
        </Link>
        <div className="relative flex items-center gap-2">
          {event.archived ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                data-tip="Delete for good — can't be undone"
                onClick={() => setDeleting(true)}
              >
                <Trash2 className="size-4" /> Delete
              </Button>
              <Button
                size="sm"
                variant="ghost"
                data-tip="Back onto the calendar"
                data-tip-align="end"
                onClick={async () => {
                  await service.restoreEvent(event.id)
                  refresh()
                }}
              >
                <ArchiveRestore className="size-4" /> Restore
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              data-tip="Off the calendar, never deleted — Archived has it if you want it back"
              data-tip-align="end"
              onClick={async () => {
                await service.archiveEvent(event.id)
                refresh()
              }}
            >
              <Archive className="size-4" /> Archive
            </Button>
          )}
          <Button size="sm" variant="primary" disabled={!savable} onClick={save}>
            {saved ? <Check className="size-4" /> : null}
            {saved ? 'Saved' : 'Save'}
          </Button>
          <DraftNotice
            show={dirty}
            restored={restored}
            onDiscard={discard}
            className="absolute top-full right-0 z-10 mt-1.5"
          />
        </div>
      </div>

      <Panel className="space-y-4">
        <EventFields form={draft} onChange={setDraft} problem={dirty ? problem : undefined} />
        <p className="text-xs text-ink-soft/70">
          {nextLine}
          Added {formatDate(event.createdAt)} · Updated {formatDate(event.updatedAt)}
          {event.archivedAt && ` · Archived ${formatDate(event.archivedAt)}`}
        </p>
      </Panel>

      <DeleteEventDialog
        open={deleting}
        title={event.title}
        onCancel={() => setDeleting(false)}
        onDelete={async () => {
          await service.deleteEvent(event.id)
          // No record left to come back to: its kept edits go with it.
          clearDraft(`calendar.event.${event.id}`)
          navigate(back)
        }}
      />
    </div>
  )
}
