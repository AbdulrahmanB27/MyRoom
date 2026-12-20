import { whenOf, type TasksService, type TasksWidgetOverview } from '../services/tasks.service'

/** Complete only the task still on Today. A stale click must never reopen a finished task. */
export async function completeWidgetTask(service: TasksService, shown: TasksWidgetOverview['next'][number]) {
  const task = await service.getTask(shown.id)
  if (!task || task.archived || task.title !== shown.title || whenOf(task) !== 'today') return
  const finished = await service.setStatus(task.id, 'completed')

  // Undo only this completion, leaving any later edits to the status alone.
  return async () => {
    const current = await service.getTask(task.id)
    if (!current || current.archived || current.status !== 'completed' || current.completedAt !== finished.completedAt) return
    await service.setStatus(task.id, task.status === 'planned' ? 'planned' : 'active')
  }
}
