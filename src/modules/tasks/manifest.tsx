import { ListTodo } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { PROJECTS_COLLECTION, TASKS_COLLECTION } from './schema'
import { TasksModule } from './views/TasksModule'
import { TasksWidget } from './widget/TasksWidget'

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
  settings: {
    defaults: { defaultView: 'inbox', defaultSort: 'priority', showArchived: false },
  },
}
