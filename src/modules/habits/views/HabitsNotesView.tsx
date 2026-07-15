import { Moon, NotebookPen } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatDayLabel } from '@/core/utils/dates'
import { Card, EmptyState, SectionHeader } from '@/design/components'
import { useHabitsService } from '../hooks/useHabitsService'
import { DAY_COLOR_ACCENT } from '../schema'
import { formatHours, sleepMinutes } from '../utils/time'

/** The notes timeline: day notes as their own reviewable history. */
export function HabitsNotesView() {
  const service = useHabitsService()
  const navigate = useNavigate()
  const base = useModuleBasePath('habits')
  const days = useAsyncValue(() => service.listNotedDays(), [service])

  if (days === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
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
    <div className="space-y-4">
      <SectionHeader title="Notes" description="Every day you wrote something, newest first." />
      <div className="space-y-2.5">
        {days.map((log) => {
          const minutes = log.sleepStart && log.sleepEnd ? sleepMinutes(log.sleepStart, log.sleepEnd) : undefined
          return (
            <Card
              key={log.id}
              interactive
              role="button"
              tabIndex={0}
              onClick={() => navigate(`${base}/day/${log.date}`)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') navigate(`${base}/day/${log.date}`)
              }}
              className="cursor-pointer p-4"
            >
              <div className="flex items-center gap-2 text-xs text-ink-soft">
                {log.dayColor && (
                  <span
                    aria-label={`${log.dayColor} day`}
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: DAY_COLOR_ACCENT[log.dayColor] }}
                  />
                )}
                <span className="font-medium text-ink">{formatDayLabel(log.date)}</span>
                {minutes !== undefined && minutes > 0 && (
                  <span className="flex items-center gap-1 text-ink-soft/80">
                    <Moon className="size-3" /> {formatHours(minutes)}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap">{log.note}</p>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
