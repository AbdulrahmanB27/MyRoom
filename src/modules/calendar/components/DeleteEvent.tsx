import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { clearDraft } from '@/core/drafts/draftStore'
import { todayKey } from '@/core/utils/dates'
import { Button, IconButton, Popover } from '@/design/components'
import { showToast } from '@/design/toasts'
import { useCalendarService } from '../hooks/useCalendar'
import type { CalendarEvent } from '../schema'
import { confirmDelete } from '../utils/confirmDelete'
import { formatEventDate } from '../utils/format'

/**
 * Delete, offered on any event, archived or not — never "archive first".
 * A one-off (or the last occurrence a series has left) asks once, in the
 * danger tone, and goes. A repeating event opens a small menu: "Delete
 * this one" takes just the occurrence starting on `date` off the calendar
 * at once, with an Undo that puts it back; "Delete the whole series" asks
 * once and deletes the event. With no occurrence to name (an archived
 * series) it asks once for the whole series.
 */
export function DeleteEvent({ event, date, look, onDeleted, onUndone }: {
  event: CalendarEvent
  /** The occurrence "this one" means: its first day. None (an archived series): only the whole event is offered. */
  date?: string
  /** A labelled button in a DetailToolbar, or a row's small icon. */
  look: 'toolbar' | 'row'
  /** After it went: all of it ('event'), or just this occurrence ('occurrence'). */
  onDeleted: (what: 'event' | 'occurrence') => void
  /** After an Undo put the occurrence back. */
  onUndone?: () => void
}) {
  const service = useCalendarService()
  const [open, setOpen] = useState(false)
  const anchorRef = useRef<HTMLSpanElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const repeating = event.repeat !== 'none'

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [open])

  function close(refocus: boolean) {
    setOpen(false)
    if (refocus) anchorRef.current?.querySelector<HTMLElement>('button')?.focus()
  }

  async function deleteAll(series: boolean) {
    close(false)
    if (!(await confirmDelete(event.title, { series }))) return
    await service.deleteEvent(event.id)
    // No record left to come back to: its kept edits go with it.
    clearDraft(`calendar.event.${event.id}`)
    onDeleted('event')
  }

  async function deleteOne(date: string) {
    close(false)
    try {
      await service.skipOccurrence(event.id, date)
    } catch {
      // Gone already (deleted on another PC, say): nothing taken, so no Undo to offer.
      showToast({ message: `“${event.title}” has nothing left on ${formatEventDate(date, todayKey())}` })
      return
    }
    onDeleted('occurrence')
    showToast({
      message: `Deleted “${event.title}” on ${formatEventDate(date, todayKey())}`,
      action: {
        label: 'Undo',
        run: async () => {
          await service.restoreOccurrence(event.id, date)
          onUndone?.()
        },
      },
    })
  }

  async function start() {
    if (open) return close(true)
    if (!repeating) return deleteAll(false)
    // No occurrence to name (an archived series): the whole of it, asked as a series.
    if (date === undefined) return deleteAll(true)
    // A series with nothing else left is deleted as the one event it now is.
    if (!(await service.hasOtherOccurrence(event, date))) return deleteAll(false)
    setOpen(true)
  }

  function onMenuKeyDown(keyEvent: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    const at = items.indexOf(document.activeElement as HTMLElement)
    const step = { ArrowDown: 1, ArrowUp: -1, Home: -at, End: items.length - 1 - at }[keyEvent.key]
    if (step !== undefined) {
      keyEvent.preventDefault()
      items[(at + step + items.length) % items.length]?.focus()
    } else if (keyEvent.key === 'Escape') {
      // Claimed, so the overlay or page around it stays open.
      keyEvent.preventDefault()
      keyEvent.stopPropagation()
      close(true)
    } else if (keyEvent.key === 'Tab') {
      close(false)
    } else if (keyEvent.key.length === 1 && !keyEvent.ctrlKey && !keyEvent.metaKey && !keyEvent.altKey) {
      // A letter means nothing here: it mustn't reach the shortcuts behind the menu.
      keyEvent.stopPropagation()
    }
  }

  const menu = repeating && date !== undefined
  const menuProps = menu ? { 'aria-haspopup': 'menu' as const, 'aria-expanded': open } : {}
  const item =
    'flex w-full flex-col items-start rounded-[calc(var(--radius-control)-3px)] px-3 py-2 text-left text-sm text-ink ' +
    'transition-colors duration-150 hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:-outline-offset-2 ' +
    'pointer-coarse:py-3'

  return (
    <span ref={anchorRef} className="inline-flex">
      {look === 'toolbar' ? (
        <Button
          size="sm"
          variant="ghost"
          aria-label="Delete"
          data-tip={menu ? 'Delete this one, or the whole series' : "Delete — can't be undone"}
          onClick={() => void start()}
          {...menuProps}
        >
          <Trash2 className="size-4" /> <span className="hidden sm:inline">Delete</span>
        </Button>
      ) : (
        <IconButton
          size="sm"
          tone="danger"
          label={menu ? 'Delete — this one or the series' : 'Delete'}
          tipAlign="end"
          onClick={() => void start()}
          {...menuProps}
        >
          <Trash2 className="size-4" />
        </IconButton>
      )}
      <Popover
        ref={menuRef}
        open={open}
        anchorRef={anchorRef}
        onDismiss={() => close(false)}
        align="end"
        shape="list"
        role="menu"
        aria-label={`Delete “${event.title}”`}
        onKeyDown={onMenuKeyDown}
        className="w-64 p-1"
      >
        {date !== undefined && (
          <button type="button" role="menuitem" className={item} onClick={() => void deleteOne(date)}>
            Delete this one
            <span className="text-xs text-ink-faint">{formatEventDate(date, todayKey())} — the rest stay</span>
          </button>
        )}
        <button type="button" role="menuitem" className={item} onClick={() => void deleteAll(true)}>
          <span className="text-danger">Delete the whole series</span>
          <span className="text-xs text-ink-faint">Every time it comes, for good</span>
        </button>
      </Popover>
    </span>
  )
}
