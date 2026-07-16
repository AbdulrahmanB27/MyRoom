import { ListTodo } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { createTasksService } from './services/tasks.service'
import { tasksSettings } from './settings'
import { PRIORITY_LABELS, PROJECTS_COLLECTION, TASKS_COLLECTION, type Task } from './schema'
import { TasksModule } from './views/TasksModule'
import { TasksWidget } from './widget/TasksWidget'

const toItemRef = (task: Task) => ({
  id: task.id,
  type: 'task',
  title: task.title,
  subtitle: task.priority !== 3 ? PRIORITY_LABELS[task.priority] : undefined,
  path: `task/${task.id}`,
})

export const tasksManifest: ModuleManifest = {
  id: 'tasks',
  name: 'Tasks',
  version: '0.2.0',
  description: 'Capture first. Focus next.',
  icon: ListTodo,
  accentColor: 'var(--color-tasks)',
  category: 'execution',
  supportsStandalone: true,
  supportsHub: true,
  basePath: 'tasks',
  collections: [TASKS_COLLECTION, PROJECTS_COLLECTION],
  navItems: [
    { id: 'inbox', label: 'Inbox', path: '' },
    { id: 'today', label: 'Today', path: 'today' },
    { id: 'projects', label: 'Projects', path: 'projects' },
    { id: 'all', label: 'All Tasks', path: 'all' },
    { id: 'completed', label: 'Completed', path: 'completed' },
    { id: 'archived', label: 'Archived', path: 'archived' },
  ],
  View: TasksModule,
  widget: {
    title: 'Tasks',
    size: 'medium',
    roomSlot: 'planner',
    Component: TasksWidget,
  },
  settings: tasksSettings,
  capabilities: {
    async search(storage, text) {
      const service = createTasksService(storage)
      const [open, completed] = await Promise.all([
        service.listTasks({ view: 'all', search: text }),
        service.listTasks({ view: 'completed', search: text }),
      ])
      return [...open, ...completed].map(toItemRef)
    },
    async resolveItem(storage, _type, id) {
      const task = await createTasksService(storage).getTask(id)
      return task && !task.archived ? toItemRef(task) : undefined
    },
    quickAdd: {
      placeholder: 'Capture a task…',
      async add(storage, text) {
        await createTasksService(storage).captureTask({ title: text })
      },
    },
    /** The desk planner shows today's load — nothing due, nothing shown. */
    async roomCard(storage) {
      const { dueToday, criticalCount } = await createTasksService(storage).getWidgetOverview()
      if (dueToday > 0) {
        return {
          text: `${dueToday} due today`,
          attribution: criticalCount > 0 ? `${criticalCount} high priority` : undefined,
        }
      }
      return criticalCount > 0 ? { text: `${criticalCount} high priority` } : undefined
    },
  },
}
