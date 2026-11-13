import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { cn } from '@/design/cn'
import { HOURS_PER_DAY, type ScheduleCategory } from '../schema'
import { formatHour } from '../utils/time'

/**
 * A finger first has to rest this long, drifting no further than this, before
 * it paints: until then the touch may be a swipe, and the page scrolls.
 */
const HOLD_MS = 200
const HOLD_SLOP = 8

const ROW_HEIGHTS = {
  day: 'h-6 md:h-7',
  ideal: 'h-5',
  week: 'h-4 md:h-5',
  /** The hours share the height the column is given (a full view's panel), evenly. */
  fill: 'min-h-0 flex-1',
}

const HOURS = Array.from({ length: HOURS_PER_DAY }, (_, hour) => hour)

/** Every hour from a to b, both included, in either order. */
function hoursBetween(a: number, b: number): number[] {
  const [from, to] = a <= b ? [a, b] : [b, a]
  return HOURS.slice(from, to + 1)
}

/**
 * The module's core interaction: one day as a column of 24 hour cells,
 * painted with the current brush. Feedback is instant (a local pending
 * overlay); the commit lands once, so a whole stroke is a single write.
 *
 * - A mouse paints from the press; a drag fills every hour it crosses, however
 *   fast it moves (pointer events arrive ~16ms apart and skip rows).
 * - A finger scrolls the page as usual. A tap paints one hour (on the click the
 *   browser sends for it, so the touch that stops a fling paints nothing); a
 *   press held a moment without moving starts a stroke, and the page holds
 *   still for it.
 * - The keyboard: each hour is a button in one Tab stop. ↑/↓ (Home/End) move,
 *   Shift extends a range, Enter or Space paints it, Escape lets go.
 *
 * Without `onPaint` it is a read-only picture (the Week view).
 */
export function HourPaintColumn({
  slots,
  categories,
  brush,
  onPaint,
  label = 'Hours',
  showLabels = false,
  showNames = false,
  nowHour,
  size = 'day',
  future = false,
}: {
  slots: (string | null)[]
  /** Every category, archived ones too, so old paint keeps its colour and name. */
  categories: ScheduleCategory[]
  /** Category id to paint, or null for the eraser. */
  brush: string | null
  onPaint?: (hours: number[]) => void
  /** The column's name for a screen reader ('Today', 'Weekday ideal'). */
  label?: string
  showLabels?: boolean
  /** Write each run's category in its first hour (a run of two hours or more). */
  showNames?: boolean
  /** Marks the current hour by its label (today's column only). */
  nowHour?: number
  size?: keyof typeof ROW_HEIGHTS
  /** A day still to come: nothing to log yet, so its empty hours draw nothing. */
  future?: boolean
}) {
  const colorById = new Map(categories.map((category) => [category.id, category.color]))
  const nameById = new Map(categories.map((category) => [category.id, category.name]))
  const paintable = Boolean(onPaint)
  const descriptionId = useId()

  const columnRef = useRef<HTMLDivElement>(null)
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([])
  // What the stroke (or the keyboard's range) would paint, shown before it lands.
  const [pending, setPending] = useState<Set<number> | null>(null)
  const pendingRef = useRef<Set<number> | null>(null)
  const painting = useRef(false)
  const lastHour = useRef<number | null>(null)
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number; hour: number } | null>(null)
  // A finger lifted before the hold: the hour it would paint, if the browser calls it a tap (its click).
  const tapHour = useRef<number | null>(null)
  // The keyboard's place: the one cell in the Tab order, and where a Shift range began.
  const [active, setActive] = useState(() => nowHour ?? 8)
  const [anchor, setAnchor] = useState<number | null>(null)

  const show = (next: Set<number> | null) => {
    pendingRef.current = next
    setPending(next)
  }

  // A committed stroke stays drawn until the saved day comes back — no flash of the old paint.
  useEffect(() => {
    if (painting.current) return
    pendingRef.current = null
    setPending(null)
  }, [slots])

  // Once a finger is painting, its moves must not scroll the page (touch-action
  // can't change mid-gesture). React's touch listeners are passive, so this one is native.
  useEffect(() => {
    const column = columnRef.current
    if (!column || !paintable) return
    const holdStill = (event: TouchEvent) => {
      if (painting.current && event.cancelable) event.preventDefault()
    }
    column.addEventListener('touchmove', holdStill, { passive: false })
    return () => column.removeEventListener('touchmove', holdStill)
  }, [paintable])

  useEffect(() => () => clearTimeout(hold.current?.timer), [])

  const hourAt = (clientY: number): number => {
    const rect = columnRef.current!.getBoundingClientRect()
    const ratio = (clientY - rect.top) / rect.height
    return Math.min(HOURS_PER_DAY - 1, Math.max(0, Math.floor(ratio * HOURS_PER_DAY)))
  }

  function begin(hour: number) {
    painting.current = true
    lastHour.current = hour
    show(new Set([hour]))
  }

  function extend(hour: number) {
    if (hour === lastHour.current) return
    const next = new Set(pendingRef.current)
    for (const h of hoursBetween(lastHour.current ?? hour, hour)) next.add(h)
    lastHour.current = hour
    show(next)
  }

  function commit(hours: Iterable<number>) {
    painting.current = false
    lastHour.current = null
    const list = [...hours]
    if (list.length) onPaint?.(list)
  }

  function cancelHold() {
    if (!hold.current) return
    clearTimeout(hold.current.timer)
    hold.current = null
  }

  function handleDown(event: ReactPointerEvent) {
    if (!onPaint || event.button !== 0) return
    const hour = hourAt(event.clientY)
    setActive(hour)
    setAnchor(null)
    tapHour.current = null
    if (event.pointerType === 'mouse') {
      event.preventDefault()
      columnRef.current?.setPointerCapture(event.pointerId)
      begin(hour)
      return
    }
    cancelHold()
    const { clientX: x, clientY: y } = event
    hold.current = {
      x,
      y,
      hour,
      timer: setTimeout(() => {
        hold.current = null
        begin(hour)
      }, HOLD_MS),
    }
  }

  function handleMove(event: ReactPointerEvent) {
    if (hold.current) {
      // Moved before resting: a swipe, which scrolls the page.
      if (Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > HOLD_SLOP) cancelHold()
      return
    }
    if (painting.current) extend(hourAt(event.clientY))
  }

  function handleUp() {
    if (hold.current) {
      // Lifted before the hold: maybe a tap, which paints its one hour — from
      // the click that follows. A touch that stopped a fling, or turned into a
      // scroll, lifts the same way, and the browser sends no click for it.
      tapHour.current = hold.current.hour
      cancelHold()
      return
    }
    if (painting.current) commit(pendingRef.current ?? [])
  }

  function handleCancel() {
    // The browser took the touch for a scroll (or the pointer went away): nothing lands.
    tapHour.current = null
    cancelHold()
    painting.current = false
    lastHour.current = null
    show(null)
  }

  function moveTo(hour: number) {
    setActive(hour)
    cellRefs.current[hour]?.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, hour: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape') {
      if (anchor === null) return
      // Lets go of the range; the next Escape is the app's.
      event.preventDefault()
      setAnchor(null)
      show(null)
      return
    }
    const to =
      event.key === 'ArrowUp'
        ? Math.max(0, hour - 1)
        : event.key === 'ArrowDown'
          ? Math.min(HOURS_PER_DAY - 1, hour + 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? HOURS_PER_DAY - 1
              : undefined
    if (to === undefined) return
    event.preventDefault()
    if (event.shiftKey) {
      const from = anchor ?? hour
      setAnchor(from)
      show(new Set(hoursBetween(from, to)))
    } else if (anchor !== null) {
      setAnchor(null)
      show(null)
    }
    moveTo(to)
  }

  function handleClick(event: ReactMouseEvent, hour: number) {
    if (event.detail !== 0) {
      // A finger's tap paints here; a mouse's press already painted (above).
      const tapped = tapHour.current
      tapHour.current = null
      if (tapped !== null) {
        show(new Set([tapped]))
        commit([tapped])
      }
      return
    }
    // A click with no pointer behind it is Enter or Space, or a screen reader's activation.
    const hours = anchor === null ? [hour] : hoursBetween(anchor, hour)
    setAnchor(null)
    show(new Set(hours))
    commit(hours)
  }

  const shownAt = (hour: number): string | null =>
    hour < 0 || hour >= HOURS_PER_DAY ? null : pending?.has(hour) ? brush : slots[hour]
  const brushName = brush === null ? 'the eraser' : (nameById.get(brush) ?? 'the brush')
  const rowHeight = ROW_HEIGHTS[size]
  const fills = size === 'fill'

  return (
    <div className={cn('flex select-none', fills && 'h-full')}>
      {showLabels && (
        <div aria-hidden className={cn('mr-1.5 shrink-0', fills && 'flex flex-col')}>
          {HOURS.map((hour) => (
            <div key={hour} className={cn(rowHeight, 'flex items-center justify-end gap-1')}>
              {(hour % 3 === 0 || hour === nowHour) && (
                <span
                  className={cn(
                    'text-2xs leading-none tabular-nums',
                    hour === nowHour ? 'font-semibold text-ink' : 'text-ink-faint',
                  )}
                >
                  {formatHour(hour)}
                </span>
              )}
              {/* Now: a small tick in the schedule's colour, pointing at the hour. */}
              <span
                className={cn('h-0.5 w-1.5 rounded-full', hour !== nowHour && 'invisible')}
                style={{ backgroundColor: 'var(--color-schedule)' }}
              />
            </div>
          ))}
        </div>
      )}
      <div
        ref={columnRef}
        role={paintable ? 'group' : undefined}
        aria-label={paintable ? label : undefined}
        aria-describedby={paintable ? descriptionId : undefined}
        aria-hidden={paintable ? undefined : true}
        className={cn('min-w-0 flex-1', fills && 'flex flex-col', paintable && 'cursor-crosshair touch-pan-y')}
        // No long-press menu or callout over a stroke in progress.
        style={paintable ? { WebkitTouchCallout: 'none' } : undefined}
        onContextMenu={paintable ? (event) => event.preventDefault() : undefined}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleCancel}
      >
        {HOURS.map((hour) => {
          const id = shownAt(hour)
          const isPending = pending?.has(hour) ?? false
          const color = id === null ? null : (colorById.get(id) ?? null)
          const name = id === null ? undefined : nameById.get(id)
          // A run of one category is one block: joined to its neighbours, rounded only at its ends.
          const joinsAbove = color !== null && shownAt(hour - 1) === id
          const joinsBelow = color !== null && shownAt(hour + 1) === id
          const what = `${formatHour(hour)} — ${name ?? 'empty'}`
          const cellClass = cn(rowHeight, 'block w-full px-px', !joinsAbove && 'pt-px', !joinsBelow && 'pb-px')
          const fill = (
            <span
              className={cn(
                'flex h-full w-full items-center overflow-hidden transition-colors duration-100',
                color === null
                  ? cn(
                      'rounded-[4px]',
                      // Erasing: the hours about to clear are outlined.
                      isPending ? 'inset-ring inset-ring-line-strong' : !future && 'bg-surface-2/70',
                    )
                  : cn(!joinsAbove && 'rounded-t-[5px]', !joinsBelow && 'rounded-b-[5px]'),
              )}
              style={
                color === null
                  ? undefined
                  : { backgroundColor: `color-mix(in srgb, ${color} ${isPending ? 65 : 90}%, transparent)` }
              }
            >
              {showNames && color !== null && !joinsAbove && joinsBelow && (
                <span className="truncate px-2 text-2xs font-semibold text-white [text-shadow:0_1px_1px_rgb(0_0_0/0.25)]">
                  {name}
                </span>
              )}
            </span>
          )
          if (!onPaint) {
            return (
              <div key={hour} className={cellClass} data-tip={color === null ? undefined : what}>
                {fill}
              </div>
            )
          }
          return (
            <button
              key={hour}
              ref={(element) => {
                cellRefs.current[hour] = element
              }}
              type="button"
              tabIndex={hour === active ? 0 : -1}
              aria-label={what}
              // No tips while a stroke is under way: they would trail the pointer.
              data-tip={pending ? undefined : what}
              onKeyDown={(event) => handleKeyDown(event, hour)}
              onClick={(event) => handleClick(event, hour)}
              onFocus={() => setActive(hour)}
              className={cn(cellClass, 'cursor-crosshair focus-visible:z-10 focus-visible:outline-offset-0')}
            >
              {fill}
            </button>
          )
        })}
        {paintable && (
          <span id={descriptionId} className="sr-only">
            Enter paints the hour with {brushName}; Shift with the arrow keys picks several hours.
          </span>
        )}
      </div>
    </div>
  )
}
