import { NotebookPen } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState, LoadingState } from '@/design/components'
import { NotedDayRow } from '../components/NotedDayRow'
import { useHabitsService } from '../hooks/useHabitsService'

/** The notes timeline: day notes as their own reviewable history, newest first. */
export function HabitsNotesView() {
  const service = useHabitsService()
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
        <NotedDayRow key={log.id} log={log} />
      ))}
    </div>
  )
}
