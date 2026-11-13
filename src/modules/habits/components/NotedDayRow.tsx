import { useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatDayLabel } from '@/core/utils/dates'
import { cn } from '@/design/cn'
import { DAY_COLOR_ACCENT, DAY_COLOR_LABEL, type DayLog } from '../schema'

/**
 * A day's note in the notes timeline: how the day went as a dot, the day,
 * then the note. It opens the day. On its own a card like every module's
 * list rows; `plain` inside a panel (the full view), where the note is
 * held to three lines.
 */
export function NotedDayRow({ log, plain = false }: { log: DayLog; plain?: boolean }) {
  const navigate = useNavigate()
  const base = useModuleBasePath('habits')
  const open = () => navigate(`${base}/day/${log.date}`)
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) open()
      }}
      className={cn(
        'cursor-pointer transition-colors duration-150',
        plain
          ? 'rounded-control px-2 py-2 hover:bg-surface-2/60'
          : // The list row every module shares: flat, the edge darkening under the pointer.
            'rounded-panel border border-line bg-surface px-4 py-3 hover:border-line-strong',
      )}
    >
      <div className="flex items-center gap-2 text-xs">
        {log.dayColor && (
          <span
            role="img"
            aria-label={DAY_COLOR_LABEL[log.dayColor]}
            className="size-2 shrink-0 rounded-full"
            style={{ background: DAY_COLOR_ACCENT[log.dayColor] }}
          />
        )}
        <span className="font-medium text-ink-soft">{formatDayLabel(log.date)}</span>
      </div>
      <p className={cn('mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap', plain && 'line-clamp-3')}>
        {log.note}
      </p>
    </div>
  )
}
