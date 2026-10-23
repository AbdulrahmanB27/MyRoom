import { NotebookPen } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatDayLabel } from '@/core/utils/dates'
import { EmptyState, LoadingState } from '@/design/components'
import { useHabitsService } from '../hooks/useHabitsService'
import { DAY_COLOR_ACCENT, DAY_COLOR_LABEL } from '../schema'

/** The notes timeline: day notes as their own reviewable history, newest first. */
export function HabitsNotesView() {
  const service = useHabitsService()
  const navigate = useNavigate()
  const base = useModuleBasePath('habits')
  const days = useAsyncValue(() => service.listNotedDays(), [service])

  if (days === undefined) return <LoadingState />
  if (days.length === 0) {
    return (
      <EmptyState
        icon={NotebookPen}
        accent="var(--color-habits)"
        title="No notes yet"
        description="Jot a line on any day — from Today or the calendar — and it lands here as a running history."
      />
    )
  }
  return (
    <div className="space-y-2">
      {days.map((log) => (
        <div
          key={log.id}
          role="button"
          tabIndex={0}
          onClick={() => navigate(`${base}/day/${log.date}`)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && event.target === event.currentTarget) navigate(`${base}/day/${log.date}`)
          }}
          // The list row every module shares: flat, the edge darkening under the pointer.
          className="cursor-pointer rounded-panel border border-line bg-surface px-4 py-3 transition-colors duration-150 hover:border-line-strong"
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
          <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap">{log.note}</p>
        </div>
      ))}
    </div>
  )
}
