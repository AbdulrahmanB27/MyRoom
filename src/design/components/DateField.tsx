import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { addDays, dateKey, isDateKey, parseDateKey, todayKey } from '@/core/utils/dates'
import { cn, setsWidth } from '../cn'
import { accentFill } from '../color'
import { formatDateValue, parseDateInput } from '../dateInput'
import { mergeRefs } from '../mergeRefs'
import { saveCombo } from './fieldDraft'
import { Button } from './Button'
import { fieldSurface } from './field'
import { IconButton } from './IconButton'
import { Popover } from './Popover'

export interface DateFieldProps {
  /** 'YYYY-MM-DD', or '' for no date. */
  value: string
  /** Called with the chosen key, or '' when cleared. */
  onChange: (value: string) => void
  /** The first and last days that can be chosen ('YYYY-MM-DD'). */
  min?: string
  max?: string
  /** 1 starts the weeks on Monday (default), 0 on Sunday. */
  weekStartsOn?: 0 | 1
  /** Offers Clear in the calendar, and an emptied field clears instead of springing back. */
  clearable?: boolean
  placeholder?: string
  /** The selected day's fill and today's ring, e.g. 'var(--color-tasks)'. Ink without one. */
  accent?: string
  'aria-label'?: string
  /** On the text field, for a <label htmlFor>. */
  id?: string
  disabled?: boolean
  autoFocus?: boolean
  /** Layout only (width, margin). */
  className?: string
  ref?: Ref<HTMLInputElement>
}

const monthTitle = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long' })

/** 'YYYY-MM' of a key. */
const monthOf = (key: string) => key.slice(0, 7)

/** The key `count` months on from a key, on the same day or the month's last. */
function addMonths(key: string, count: number): string {
  const date = parseDateKey(key)
  const first = new Date(date.getFullYear(), date.getMonth() + count, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return dateKey(new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), last)))
}

/** The 42 days (six whole weeks) a month's grid shows, from the week its first day falls in. */
function gridDays(month: string, weekStartsOn: 0 | 1): string[] {
  const first = `${month}-01`
  const lead = (parseDateKey(first).getDay() - weekStartsOn + 7) % 7
  const start = addDays(first, -lead)
  return Array.from({ length: 42 }, (_, index) => addDays(start, index))
}

/**
 * A date field: the date in words ("Tue, Nov 10, 2026"), a calendar drawn
 * in the page beneath it, and typing that understands 'fri', 'tomorrow',
 * '11/12', 'Nov 12' or '+3' (design/dateInput.ts). It replaces
 * <input type="date">, whose popup is a separate window — over the
 * desktop wallpaper a click in it only closed it.
 *
 * A click in the field opens the calendar and leaves the caret there to
 * type; ↓ (or the calendar button) moves into the calendar. There ←/→ move
 * a day, ↑/↓ a week, PageUp/PageDown a month (with Shift a year),
 * Home/End to the week's ends, Enter or Space choose, and Escape closes it
 * with focus back in the field. Typed text is read on Enter, Tab or
 * leaving the field; what can't be read (or falls outside min/max) springs
 * back to the date it had.
 */
export function DateField({
  value,
  onChange,
  min,
  max,
  weekStartsOn = 1,
  clearable = false,
  placeholder = 'Choose a date',
  accent = 'var(--color-ink)',
  'aria-label': ariaLabel,
  id,
  disabled,
  autoFocus,
  className,
  ref,
}: DateFieldProps) {
  const [open, setOpen] = useState(false)
  // What is typed and not yet read; null while the field shows its date. A ref
  // beside it, so two leaves in one press (a dismiss, then the blur) read it once.
  const [draft, setDraftState] = useState<string | null>(null)
  const draftRef = useRef<string | null>(null)
  const setDraft = (next: string | null) => {
    draftRef.current = next
    setDraftState(next)
  }
  // The day the calendar's keyboard is on, and the month it shows.
  const [cursor, setCursor] = useState(() => todayKey())
  const [month, setMonth] = useState(() => monthOf(todayKey()))
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const setInputRefs = useMemo(() => mergeRefs(inputRef, ref), [ref])
  // Focus follows the cursor into the grid once it has rendered there.
  const focusCursor = useRef(false)
  // A click that focuses the field selects its text; the release mustn't drop the selection.
  const keepSelection = useRef(false)
  const panelId = useId()
  const titleId = useId()

  const today = todayKey()
  const inRange = (key: string) => (!min || key >= min) && (!max || key <= max)
  const clamp = (key: string) => (min && key < min ? min : max && key > max ? max : key)
  const current = isDateKey(value) ? value : ''

  function show(key: string) {
    const day = clamp(key)
    setCursor(day)
    setMonth(monthOf(day))
  }

  function openCalendar(intoGrid: boolean) {
    if (disabled) return
    const typed = draft !== null ? parseDateInput(draft, today) : undefined
    show(typed ?? (current || today))
    setOpen(true)
    if (intoGrid) focusCursor.current = true
  }

  function close(refocus: boolean) {
    setOpen(false)
    if (refocus) inputRef.current?.focus({ preventScroll: true })
  }

  /** Read what was typed: a date it can read (and may hold) is chosen; anything else springs back. */
  function commitDraft() {
    const typed = draftRef.current
    if (typed === null) return
    setDraft(null)
    const text = typed.trim()
    if (text === '') {
      if (clearable && current) onChange('')
      return
    }
    const key = parseDateInput(text, today)
    if (key && inRange(key) && key !== current) onChange(key)
  }

  function choose(key: string) {
    if (!inRange(key)) return
    setDraft(null)
    if (key !== current) onChange(key)
    close(true)
  }

  useEffect(() => {
    if (!open || !focusCursor.current) return
    focusCursor.current = false
    panelRef.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus({ preventScroll: true })
  }, [open, cursor, month])

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    keepSelection.current = false
    // Ctrl/⌘+S saves from the field: what is typed must be in the form by then.
    if (saveCombo(event)) return flushSync(commitDraft)
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        // Typing has already moved the cursor to the date it reads.
        if (open) panelRef.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus({ preventScroll: true })
        else openCalendar(true)
        break
      case 'ArrowUp':
        if (open && event.altKey) {
          event.preventDefault()
          close(false)
        }
        break
      case 'Enter':
        if (draft !== null || open) {
          event.preventDefault()
          commitDraft()
          setOpen(false)
        }
        break
      case 'Escape':
        // Claimed, so the Escape ladder doesn't also close the dialog or overlay around the field.
        if (open) {
          event.preventDefault()
          setOpen(false)
        } else if (draft !== null) {
          event.preventDefault()
          setDraft(null)
        }
        break
      case 'Tab':
        commitDraft()
        setOpen(false)
        break
    }
  }

  function onGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1),
      Home: () => addDays(cursor, -((parseDateKey(cursor).getDay() - weekStartsOn + 7) % 7)),
      End: () => addDays(cursor, 6 - ((parseDateKey(cursor).getDay() - weekStartsOn + 7) % 7)),
    }
    const move = moves[event.key]
    if (!move || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    focusCursor.current = true
    show(move())
  }

  function onPanelKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    if (event.key === 'Tab') {
      // Tab goes round the calendar's own controls, as in a dialog.
      const items = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"])') ?? [],
      )
      const index = items.indexOf(document.activeElement as HTMLElement)
      const next = items[(index + (event.shiftKey ? -1 : 1) + items.length) % items.length]
      event.preventDefault()
      event.stopPropagation()
      next?.focus()
      return
    }
    // A single key means nothing here: it must not reach the hub's shortcuts behind the calendar.
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) event.stopPropagation()
  }

  const days = useMemo(() => gridDays(month, weekStartsOn), [month, weekStartsOn])
  const weekdays = days.slice(0, 7).map((key) => parseDateKey(key))
  const prevMonth = addMonths(`${month}-01`, -1)
  const nextMonth = addMonths(`${month}-01`, 1)
  const canGoBack = !min || monthOf(prevMonth) >= monthOf(min)
  const canGoOn = !max || monthOf(nextMonth) <= monthOf(max)
  const fill = accentFill(accent)

  function turn(count: number) {
    // The cursor keeps its day of the month, so the keyboard picks up where the eye is.
    const day = clamp(addMonths(cursor, count))
    setCursor(day)
    setMonth(monthOf(addMonths(`${month}-01`, count)))
  }

  return (
    <div ref={rootRef} className={cn('relative', !setsWidth(className) && 'w-full', className)}>
      <input
        ref={setInputRefs}
        id={id}
        type="text"
        role="combobox"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={ariaLabel}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        disabled={disabled}
        placeholder={placeholder}
        value={draft ?? formatDateValue(current)}
        onChange={(event) => {
          setDraft(event.target.value)
          const key = parseDateInput(event.target.value, today)
          if (key && open) show(key)
        }}
        onFocus={(event) => {
          event.currentTarget.select()
          keepSelection.current = true
        }}
        onMouseUp={(event) => {
          if (keepSelection.current) event.preventDefault()
          keepSelection.current = false
        }}
        onClick={(event) => {
          if (open) return
          openCalendar(false)
          // A click that opens the calendar readies the field for a new date, as a first click does.
          if (draftRef.current === null) event.currentTarget.select()
        }}
        onBlur={(event) => {
          keepSelection.current = false
          // Into the calendar the typing waits for a day to be chosen; anywhere else it is read now.
          if (!panelRef.current?.contains(event.relatedTarget as Node | null)) commitDraft()
        }}
        onKeyDown={onInputKeyDown}
        className={cn(fieldSurface, 'w-full py-2 pr-10 pl-3 pointer-coarse:pr-12')}
      />
      <IconButton
        size="sm"
        label={open ? 'Close calendar' : 'Open calendar'}
        tipAlign="end"
        tabIndex={-1}
        disabled={disabled}
        onClick={() => (open ? close(true) : openCalendar(true))}
        className="absolute top-1/2 right-[3px] -translate-y-1/2"
      >
        <CalendarDays className="size-4" />
      </IconButton>
      <Popover
        ref={panelRef}
        open={open}
        anchorRef={rootRef}
        onDismiss={() => {
          commitDraft()
          setOpen(false)
        }}
        id={panelId}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        onKeyDown={onPanelKeyDown}
        className="w-max p-3"
      >
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <IconButton size="sm" label="Previous month" disabled={!canGoBack} onClick={() => turn(-1)}>
              <ChevronLeft className="size-4" />
            </IconButton>
            <h2 id={titleId} aria-live="polite" className="text-sm font-semibold">
              {monthTitle.format(parseDateKey(`${month}-01`))}
            </h2>
            <IconButton size="sm" label="Next month" tipAlign="end" disabled={!canGoOn} onClick={() => turn(1)}>
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
          <div role="grid" aria-labelledby={titleId} onKeyDown={onGridKeyDown} className="grid gap-y-0.5">
            <div role="row" className="grid grid-cols-7 gap-x-0.5">
              {weekdays.map((date) => (
                <span
                  key={date.getDay()}
                  role="columnheader"
                  aria-label={weekdayLong.format(date)}
                  className="flex h-7 items-center justify-center text-2xs font-medium text-ink-faint"
                >
                  {weekdayShort.format(date)}
                </span>
              ))}
            </div>
            {Array.from({ length: 6 }, (_, week) => (
              <div key={week} role="row" className="grid grid-cols-7 gap-x-0.5">
                {days.slice(week * 7, week * 7 + 7).map((key) => {
                  const selected = key === current
                  const isToday = key === today
                  const outside = monthOf(key) !== month
                  const allowed = inRange(key)
                  return (
                    <button
                      key={key}
                      type="button"
                      role="gridcell"
                      data-day={key}
                      tabIndex={key === cursor ? 0 : -1}
                      aria-selected={selected}
                      aria-current={isToday ? 'date' : undefined}
                      aria-disabled={!allowed || undefined}
                      aria-label={dayName.format(parseDateKey(key))}
                      onClick={() => choose(key)}
                      className={cn(
                        'flex size-9 items-center justify-center rounded-control text-sm tabular-nums',
                        'pointer-coarse:size-11',
                        'transition-colors duration-150',
                        selected
                          ? 'font-semibold text-surface'
                          : cn(
                              outside || !allowed ? 'text-ink-faint' : 'text-ink',
                              allowed && 'hover:bg-surface-2',
                              key === cursor && 'bg-surface-2',
                            ),
                        isToday && !selected && 'font-semibold',
                        !allowed && 'cursor-not-allowed line-through decoration-1',
                      )}
                      style={
                        selected
                          ? { backgroundColor: fill }
                          : isToday
                            ? { boxShadow: `inset 0 0 0 1.5px ${accent}` }
                            : undefined
                      }
                    >
                      {parseDateKey(key).getDate()}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
            <Button size="sm" variant="ghost" disabled={!inRange(today)} onClick={() => choose(today)}>
              Today
            </Button>
            {clearable && current && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft(null)
                  onChange('')
                  close(true)
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      </Popover>
    </div>
  )
}
