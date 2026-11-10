import { Check, Clock } from 'lucide-react'
import { useLayoutEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { cn, setsWidth } from '../cn'
import { formatTimeValue, isTimeValue, minutesTime, parseTimeInput, timeMinutes } from '../dateInput'
import { mergeRefs } from '../mergeRefs'
import { saveCombo } from './fieldDraft'
import { fieldSurface } from './field'
import { IconButton } from './IconButton'
import { Popover } from './Popover'

export interface TimeFieldProps {
  /** 'HH:MM' (24-hour), or '' for no time. */
  value: string
  /** Called with the chosen 'HH:MM', or '' when cleared. */
  onChange: (value: string) => void
  /** Minutes between the times offered in the list. Default 15. */
  step?: number
  /** An emptied field clears instead of springing back. */
  clearable?: boolean
  placeholder?: string
  /** The selected time's mark in the list, e.g. 'var(--color-calendar)'. Ink without one. */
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

/** The option nearest a time, by minutes. */
function nearest(options: string[], time: string): number {
  const target = timeMinutes(time)
  let best = 0
  options.forEach((option, index) => {
    if (Math.abs(timeMinutes(option) - target) < Math.abs(timeMinutes(options[best]) - target)) best = index
  })
  return best
}

/**
 * A time field: the time on the reader's clock ("9:30 AM", or "09:30"
 * where the clock runs to 24), a list of times drawn in the page beneath
 * it, and typing that understands '9', '930', '9:30pm' or '21:30'
 * (design/dateInput.ts). It replaces <input type="time">, whose spinners
 * and popup don't answer on the desktop wallpaper.
 *
 * Focus stays in the field: a click or ↓ opens the list, ↑/↓ move through
 * it (PageUp/PageDown by the hour), Enter chooses — what was typed, or the
 * time the arrows reached — and Escape closes the list. Typed text is read
 * on Enter, Tab or leaving the field; what can't be read springs back.
 */
export function TimeField({
  value,
  onChange,
  step = 15,
  clearable = false,
  placeholder = 'Add a time',
  accent = 'var(--color-ink)',
  'aria-label': ariaLabel,
  id,
  disabled,
  autoFocus,
  className,
  ref,
}: TimeFieldProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraftState] = useState<string | null>(null)
  const draftRef = useRef<string | null>(null)
  const setDraft = (next: string | null) => {
    draftRef.current = next
    setDraftState(next)
  }
  const [active, setActive] = useState(0)
  // Whether Enter reads the typing (true) or takes the time the arrows reached.
  const typedLast = useRef(false)
  const keepSelection = useRef(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const setInputRefs = useMemo(() => mergeRefs(inputRef, ref), [ref])
  const listId = useId()
  const current = isTimeValue(value) ? value : ''

  // Every step of the day, and the current time where it falls between them.
  const options = useMemo(() => {
    const steps = Array.from({ length: Math.ceil(1440 / step) }, (_, index) => minutesTime(index * step))
    return current && !steps.includes(current) ? [...steps, current].sort() : steps
  }, [step, current])

  // The list opens on the chosen time — or, with none, the next step from now — in its middle.
  const centre = useRef(false)
  useLayoutEffect(() => {
    if (!open) return
    const row = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    const list = listRef.current
    if (!row || !list) return
    if (centre.current) {
      centre.current = false
      list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2
    } else {
      row.scrollIntoView({ block: 'nearest' })
    }
  }, [open, active])

  function openList() {
    if (disabled || open) return
    const typed = draftRef.current !== null ? parseTimeInput(draftRef.current) : undefined
    const now = new Date()
    const soon = minutesTime(Math.ceil((now.getHours() * 60 + now.getMinutes()) / step) * step)
    setActive(nearest(options, typed ?? (current || soon)))
    typedLast.current = typed !== undefined
    centre.current = true
    setOpen(true)
  }

  function commitDraft() {
    const typed = draftRef.current
    if (typed === null) return
    setDraft(null)
    const text = typed.trim()
    if (text === '') {
      if (clearable && current) onChange('')
      return
    }
    const time = parseTimeInput(text)
    if (time && time !== current) onChange(time)
  }

  function choose(time: string) {
    setDraft(null)
    setOpen(false)
    if (time !== current) onChange(time)
  }

  function moveBy(count: number) {
    if (!open) return openList()
    typedLast.current = false
    setActive((index) => Math.max(0, Math.min(options.length - 1, index + count)))
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    keepSelection.current = false
    // Ctrl/⌘+S saves from the field: what is typed must be in the form by then.
    if (saveCombo(event)) return flushSync(commitDraft)
    const hour = Math.max(1, Math.round(60 / step))
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        moveBy(1)
        break
      case 'ArrowUp':
        event.preventDefault()
        moveBy(-1)
        break
      case 'PageDown':
        if (open) {
          event.preventDefault()
          moveBy(hour)
        }
        break
      case 'PageUp':
        if (open) {
          event.preventDefault()
          moveBy(-hour)
        }
        break
      case 'Enter':
        if (open && !typedLast.current) {
          event.preventDefault()
          choose(options[active])
        } else if (draftRef.current !== null || open) {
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
        } else if (draftRef.current !== null) {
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

  return (
    <div ref={rootRef} className={cn('relative', !setsWidth(className) && 'w-full', className)}>
      <input
        ref={setInputRefs}
        id={id}
        type="text"
        role="combobox"
        inputMode="text"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-autocomplete="none"
        aria-label={ariaLabel}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        disabled={disabled}
        placeholder={placeholder}
        value={draft ?? formatTimeValue(current)}
        onChange={(event) => {
          setDraft(event.target.value)
          typedLast.current = true
          const time = parseTimeInput(event.target.value)
          if (time && open) setActive(nearest(options, time))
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
          openList()
          // A click that opens the list readies the field for a new time, as a first click does.
          if (draftRef.current === null) event.currentTarget.select()
        }}
        onBlur={() => {
          keepSelection.current = false
          commitDraft()
          setOpen(false)
        }}
        onKeyDown={onKeyDown}
        className={cn(fieldSurface, 'w-full py-2 pr-10 pl-3 tabular-nums pointer-coarse:pr-12')}
      />
      <IconButton
        size="sm"
        label={open ? 'Close times' : 'Choose a time'}
        tipAlign="end"
        tabIndex={-1}
        disabled={disabled}
        // The field keeps focus: the list belongs to it.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          inputRef.current?.focus({ preventScroll: true })
          if (open) setOpen(false)
          else openList()
        }}
        className="absolute top-1/2 right-[3px] -translate-y-1/2"
      >
        <Clock className="size-4" />
      </IconButton>
      <Popover
        ref={listRef}
        open={open}
        anchorRef={rootRef}
        onDismiss={() => setOpen(false)}
        matchWidth
        id={listId}
        role="listbox"
        aria-label={ariaLabel ? `${ariaLabel}: times` : 'Times'}
        shape="list"
        // A press in the list leaves focus in the field.
        onMouseDown={(event) => event.preventDefault()}
        className="max-h-64 min-w-36 py-1"
      >
        {options.map((option, index) => {
          const selected = option === current
          return (
            <div
              key={option}
              id={`${listId}-${index}`}
              data-index={index}
              role="option"
              aria-selected={selected}
              onClick={() => choose(option)}
              onMouseMove={() => index !== active && setActive(index)}
              className={cn(
                'flex shrink-0 cursor-pointer items-center justify-between gap-3 px-3 py-1.5 text-sm tabular-nums',
                'pointer-coarse:py-3',
                index === active && 'bg-surface-2',
                selected ? 'font-semibold text-ink' : 'text-ink-soft',
              )}
            >
              {formatTimeValue(option)}
              {selected && <Check aria-hidden className="size-3.5" style={{ color: accent }} />}
            </div>
          )
        })}
      </Popover>
    </div>
  )
}
