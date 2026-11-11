import { Archive, ArchiveRestore, Check } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useDraftedForm } from '@/core/drafts/useDraft'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { isDateKey, todayKey } from '@/core/utils/dates'
import { formatDate } from '@/core/utils/formatDate'
import { Button, DetailToolbar, DraftNotice, LoadingState, Panel } from '@/design/components'
import { useUnsavedEscape } from '@/design/keyboard'
import { showToast } from '@/design/toasts'
import { DeleteEvent } from '../components/DeleteEvent'
import { EventFields } from '../components/EventFields'
import { EventProgress } from '../components/EventProgress'
import { backLink, backState, useBackTo, useCalendarService } from '../hooks/useCalendar'
import { eventProblem } from '../services/calendar.service'
import { countdownLabel } from '../utils/countdown'
import { eventFormOf, eventInputOf } from '../utils/eventForm'
import { formatEventDate } from '../utils/format'
import { startsOn } from '../utils/occurrences'

/**
 * One event, editable. Unsaved edits stay a draft if you leave; it goes
 * back to the view that opened it (the month at that day, Upcoming,
 * Countdowns). A long one under way shows how far through it is. Delete is
 * always there — for a series, this one or all of them — and Archive
 * beside it, the gentler way off the calendar. The form ends in its own
 * Save, beside when it was added and changed.
 */
export function EventEditorView() {
  const { eventId = '' } = useParams()
  const navigate = useNavigate()
  const { state } = useLocation()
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
  const today = todayKey()
  // When it next happens and how far through it is, as saved — a repeating event's next time round.
  const next = useAsyncValue(
    () => (event && !event.archived ? service.nextOf(event, today) : Promise.resolve(undefined)),
    [service, event, today],
    { keepPrevious: true },
  )
  const stored = useMemo(() => (event ? eventFormOf(event) : null), [event])
  const { draft, setDraft, dirty, restored, discard, save: saveDraft } = useDraftedForm(
    'calendar.event',
    event?.id,
    stored,
  )
  // Checked with the occurrences deleted one at a time, which the form doesn't hold but the save keeps.
  const problem = draft ? eventProblem({ ...eventInputOf(draft), skipDates: event?.skipDates }) : undefined
  const savable = dirty && !problem
  const [saved, setSaved] = useState(false)

  async function save() {
    if (!event || !savable) return
    await saveDraft((value) => service.updateEvent(event.id, eventInputOf(value)))
    refresh()
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  const leave = () => navigate(back, { state: backState(base, back) })

  // Esc goes back like the link does — an unsaved edit stays as a draft; Ctrl+S saves.
  useUnsavedEscape({ dirty, kept: true, onLeave: leave, onSave: () => void save() })

  if (event === undefined || (event && !draft)) return <LoadingState />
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

  const countdown = next?.countdown
  const shown = (event.countdown || event.repeat !== 'none') && countdown && !countdown.passed
  const nextLine = shown
    ? `${event.repeat === 'none' ? '' : 'Next: '}${formatEventDate(countdown.date, today)} · ${countdownLabel(countdown)} · `
    : ''
  // "This one": the occurrence the row it was opened from showed, else the next (or, once over, the last) — only
  // ever a day the series still has. An archived one is off the calendar: only the whole of it can be deleted.
  const opened = (state as { date?: unknown } | null)?.date
  const thisOne = event.archived
    ? undefined
    : [opened, countdown?.date].find((date): date is string => isDateKey(date) && startsOn(event, date))

  const archive = async () => {
    await service.archiveEvent(event.id)
    refresh()
    showToast({
      message: `Archived “${event.title}”`,
      action: {
        label: 'Undo',
        run: async () => {
          await service.restoreEvent(event.id)
          refresh()
        },
      },
    })
  }

  return (
    <div className="space-y-6">
      <DetailToolbar
        backTo={backLink(base, back)}
        backLabel="Calendar"
        actions={
          <>
            {event.archived ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label="Restore"
                data-tip="Back onto the calendar"
                onClick={async () => {
                  await service.restoreEvent(event.id)
                  refresh()
                }}
              >
                <ArchiveRestore className="size-4" /> <span className="hidden sm:inline">Restore</span>
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                aria-label="Archive"
                data-tip="Off the calendar, never deleted — Archived has it if you want it back"
                onClick={() => void archive()}
              >
                <Archive className="size-4" /> <span className="hidden sm:inline">Archive</span>
              </Button>
            )}
            <DeleteEvent
              event={event}
              date={thisOne}
              look="toolbar"
              // Back to where it was opened: the occurrence it showed has gone (its Undo is in the toast).
              onDeleted={leave}
            />
          </>
        }
        notice={<DraftNotice show={dirty} restored={restored} onDiscard={discard} />}
      />

      {next?.progress && countdown && (
        <section aria-label="Under way" className="space-y-1">
          <p className="text-xs font-medium text-ink-soft">Under way</p>
          <EventProgress
            occurrence={{ event, date: countdown.date, endDate: countdown.endDate }}
            progress={next.progress}
          />
        </section>
      )}

      <Panel className="space-y-4">
        <EventFields form={draft} onChange={setDraft} problem={dirty ? problem : undefined} onEnter={() => void save()} />
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-3 pt-1">
          <p className="mr-auto min-w-0 text-xs text-ink-faint">
            {nextLine}
            Added {formatDate(event.createdAt)} · Updated {formatDate(event.updatedAt)}
            {event.archivedAt && ` · Archived ${formatDate(event.archivedAt)}`}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={leave}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!saved && !savable} done={saved} onClick={() => void save()}>
              {saved && <Check className="size-4" />}
              {saved ? 'Saved' : 'Save'}
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  )
}
