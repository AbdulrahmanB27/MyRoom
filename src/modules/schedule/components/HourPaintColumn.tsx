import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/design/cn'
import { HOURS_PER_DAY, type ScheduleCategory } from '../schema'
import { formatHour } from '../utils/time'

/**
 * The module's core interaction: one day as a column of 24 hour cells,
 * painted by pressing and dragging with the current brush. Feedback is
 * instant (a local pending overlay); the commit lands once on release,
 * so a whole swipe is a single write.
 */
export function HourPaintColumn({ slots, categories, brush, onPaint, showLabels = false, nowHour, compact = false }: {
  slots: (string | null)[]
  categories: ScheduleCategory[]
  /** Category id to paint, or null for the eraser. */
  brush: string | null
  onPaint?: (hours: number[]) => void
  showLabels?: boolean
  /** Marks the current hour (today's column only). */
  nowHour?: number
  compact?: boolean
}) {
  const colorById = new Map(categories.map((category) => [category.id, category.color]))
  const nameById = new Map(categories.map((category) => [category.id, category.name]))
  const columnRef = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState<Set<number> | null>(null)

  const hourAt = (clientY: number): number => {
    const rect = columnRef.current!.getBoundingClientRect()
    const ratio = (clientY - rect.top) / rect.height
    return Math.min(HOURS_PER_DAY - 1, Math.max(0, Math.floor(ratio * HOURS_PER_DAY)))
  }

  function handleDown(event: ReactPointerEvent) {
    if (!onPaint) return
    event.preventDefault()
    columnRef.current?.setPointerCapture(event.pointerId)
    setPending(new Set([hourAt(event.clientY)]))
  }

  function handleMove(event: ReactPointerEvent) {
    if (!onPaint || pending === null) return
    const hour = hourAt(event.clientY)
    if (pending.has(hour)) return
    setPending((prev) => new Set(prev).add(hour))
  }

  function handleUp() {
    if (!onPaint || pending === null) return
    onPaint([...pending])
    setPending(null)
  }

  const brushColor = brush === null ? null : (colorById.get(brush) ?? null)
  const rowHeight = compact ? 'h-5' : 'h-6 md:h-7'

  return (
    <div className="flex select-none">
      {showLabels && (
        <div aria-hidden className="mr-2 shrink-0 text-right">
          {Array.from({ length: HOURS_PER_DAY }, (_, hour) => (
            <div key={hour} className={cn(rowHeight, 'flex items-center justify-end')}>
              <span className="text-[10px] leading-none text-ink-soft/70 tabular-nums">
                {hour % 3 === 0 ? formatHour(hour) : ''}
              </span>
            </div>
          ))}
        </div>
      )}
      <div
        ref={columnRef}
        className={cn('min-w-0 flex-1 touch-none', onPaint && 'cursor-crosshair')}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={() => setPending(null)}
        role="img"
        aria-label="Hour grid"
      >
        {Array.from({ length: HOURS_PER_DAY }, (_, hour) => {
          const isPending = pending?.has(hour)
          const slot = isPending ? brush : slots[hour]
          const color = isPending ? brushColor : slot === null ? null : (colorById.get(slot) ?? null)
          return (
            <div key={hour} className={cn(rowHeight, 'p-px')} title={slot ? `${formatHour(hour)} — ${nameById.get(slot) ?? ''}` : formatHour(hour)}>
              <div
                className={cn(
                  'h-full w-full rounded-[5px] transition-colors duration-100',
                  color === null && 'border border-dashed border-line',
                  nowHour === hour && 'ring-1 ring-[var(--color-schedule)] ring-offset-1 ring-offset-surface',
                )}
                style={color === null ? undefined : { backgroundColor: color, opacity: isPending ? 0.65 : 0.9 }}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
