import { Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { todayKey } from '@/core/utils/dates'
import { EmptyState, IconButton } from '@/design/components'
import { DeleteEventDialog } from '../components/DeleteEventDialog'
import { EventRow } from '../components/EventRow'
import { useCalendarService } from '../hooks/useCalendar'
import { formatEventDate, repeatLabel } from '../utils/format'
import type { CalendarEvent } from '../schema'

/** Events taken off the calendar, newest archived first: restore one, or delete it for good. */
export function CalendarArchivedView() {
  const base = useModuleBasePath('calendar')
  const service = useCalendarService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const events = useAsyncValue(() => service.listEvents({ archived: true }), [service, version], { keepPrevious: true })
  const [deleting, setDeleting] = useState<CalendarEvent>()
  const today = todayKey()

  if (events === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (events.length === 0) {
    return (
      <EmptyState
        icon={Archive}
        accent="var(--color-calendar)"
        title="Nothing archived"
        description="Archived events leave the month, the agenda and the card, and wait here in case you want them back."
      />
    )
  }

  return (
    <div className="-mx-2">
      {events.map((event) => {
        const rule = repeatLabel(event)
        const first = formatEventDate(event.date, today)
        const when = event.endDate ? `${first} – ${formatEventDate(event.endDate, today)}` : first
        return (
          <EventRow
            key={event.id}
            occurrence={{ event, date: event.date, endDate: event.endDate ?? event.date }}
            today={today}
            base={base}
            back={`${base}/archived`}
            detail={rule ? `${when} · ${rule}` : when}
            actions={
              <>
                <IconButton
                  label="Restore — back onto the calendar"
                  tipAlign="end"
                  onClick={async () => {
                    await service.restoreEvent(event.id)
                    refresh()
                  }}
                >
                  <ArchiveRestore className="size-4" />
                </IconButton>
                <IconButton
                  label="Delete for good — can't be undone"
                  tipAlign="end"
                  onClick={() => setDeleting(event)}
                  className="hover:text-[color:var(--color-quotes)]"
                >
                  <Trash2 className="size-4" />
                </IconButton>
              </>
            }
          />
        )
      })}
      <DeleteEventDialog
        open={deleting !== undefined}
        title={deleting?.title ?? ''}
        onCancel={() => setDeleting(undefined)}
        onDelete={async () => {
          if (!deleting) return
          await service.deleteEvent(deleting.id)
          setDeleting(undefined)
          refresh()
        }}
      />
    </div>
  )
}
