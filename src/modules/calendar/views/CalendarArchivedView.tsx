import { Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { todayKey } from '@/core/utils/dates'
import { EmptyState, IconButton, LoadingState } from '@/design/components'
import { showToast } from '@/design/toasts'
import { EventRow } from '../components/EventRow'
import { confirmDelete } from '../utils/confirmDelete'
import { useCalendarService, useDataRevision, useWeekStart } from '../hooks/useCalendar'
import { formatEventDate, repeatLabel } from '../utils/format'

/**
 * Events taken off the calendar, newest archived first: restore one (with
 * an undo, as it leaves this list), or delete it for good.
 */
export function CalendarArchivedView() {
  const base = useModuleBasePath('calendar')
  const service = useCalendarService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const revision = useDataRevision()
  const weekStartsOn = useWeekStart()
  const events = useAsyncValue(() => service.listEvents({ archived: true }), [service, version, revision], {
    keepPrevious: true,
  })
  const today = todayKey()

  if (events === undefined) return <LoadingState />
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
    <div className="space-y-2">
      {events.map((event) => {
        const rule = repeatLabel(event, { weekStartsOn, today })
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
                  size="sm"
                  label="Restore — back onto the calendar"
                  tipAlign="end"
                  onClick={async () => {
                    await service.restoreEvent(event.id)
                    refresh()
                    showToast({
                      message: `Restored “${event.title}”`,
                      action: {
                        label: 'Undo',
                        run: async () => {
                          await service.archiveEvent(event.id, event.archivedAt)
                          refresh()
                        },
                      },
                    })
                  }}
                >
                  <ArchiveRestore className="size-4" />
                </IconButton>
                <IconButton
                  size="sm"
                  tone="danger"
                  label="Delete for good — can't be undone"
                  tipAlign="end"
                  onClick={async () => {
                    if (!(await confirmDelete(event.title, { series: event.repeat !== 'none' }))) return
                    await service.deleteEvent(event.id)
                    refresh()
                  }}
                >
                  <Trash2 className="size-4" />
                </IconButton>
              </>
            }
          />
        )
      })}
    </div>
  )
}
