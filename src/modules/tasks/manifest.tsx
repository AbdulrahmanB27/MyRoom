import { ListTodo } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { TasksInsight, TasksStat } from './insight/TasksInsight'
import { tasksReminders } from './reminders'
import { tasksSync } from './services/sync'
import { createTasksService } from './services/tasks.service'
import { tasksSettings } from './settings'
import { PRIORITY_LABELS, PROJECTS_COLLECTION, TASKS_COLLECTION, type Task } from './schema'
import { TasksFullView } from './views/TasksFullView'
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
  version: '0.4.0',
  description: 'Today, and everything later.',
  icon: ListTodo,
  accentColor: 'var(--color-tasks)',
  category: 'execution',
  supportsStandalone: true,
  supportsHub: true,
  basePath: 'tasks',
  collections: [TASKS_COLLECTION, PROJECTS_COLLECTION],
  navItems: [
    { id: 'today', label: 'Today', path: 'today' },
    { id: 'later', label: 'Later', path: 'later' },
    // Folders keep the old 'projects' id and path: links and settings still reach them.
    { id: 'projects', label: 'Folders', path: 'projects' },
    { id: 'all', label: 'All', path: 'all' },
    { id: 'completed', label: 'Done', path: 'completed' },
    { id: 'archived', label: 'Archived', path: 'archived' },
  ],
  fullView: { Component: TasksFullView },
  View: TasksModule,
  widget: {
    title: 'Tasks',
    size: 'medium',
    roomSlot: 'planner',
    Component: TasksWidget,
  },
  insight: {
    title: 'Tasks, last two weeks',
    Component: TasksInsight,
    Stat: TasksStat,
  },
  settings: tasksSettings,
  capabilities: {
    sync: tasksSync,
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
      placeholder: 'Add a task for today…',
      async add(storage, text) {
        await createTasksService(storage).captureTask({ title: text })
      },
    },
    /** The desk planner shows today's load — nothing on Today, nothing shown. */
    async roomCard(storage) {
      const { today, overdue } = await createTasksService(storage).getWidgetOverview()
      if (today === 0) return undefined
      return { text: `${today} to do today`, attribution: overdue > 0 ? `${overdue} overdue` : undefined }
    },
    reminders: tasksReminders,
  },
}
