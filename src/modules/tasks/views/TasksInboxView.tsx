import { CalendarClock, Play } from 'lucide-react'
import { useEffect } from 'react'
import { TaskList } from '../components/TaskList'
import { useTasksList } from '../hooks/useTasks'
import { useTasksOutletContext } from './TasksLayout'

function triageButton(title: string, onClick: () => void, children: React.ReactNode) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
    >
      {children}
    </button>
  )
}

/** Intake: everything captured lands here for quick triage. */
export function TasksInboxView() {
  const { tasks, refresh, service } = useTasksList({ view: 'inbox', sort: 'newest' })
  const { capturedAt } = useTasksOutletContext()

  useEffect(() => {
    if (capturedAt > 0) refresh()
  }, [capturedAt, refresh])

  return (
    <TaskList
      tasks={tasks}
      onChanged={refresh}
      emptyTitle="Inbox zero"
      emptyDescription="Capture a task above and triage it here. Capture first. Focus next."
      cardActions={(task) => (
        <>
          {triageButton('Plan for later', async () => {
            await service.setStatus(task.id, 'planned')
            refresh()
          }, <CalendarClock className="size-4" />)}
          {triageButton('Start now', async () => {
            await service.setStatus(task.id, 'active')
            refresh()
          }, <Play className="size-4" />)}
        </>
      )}
    />
  )
}
