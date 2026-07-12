import type { ModuleSettingsDefinition } from '@/core/types'

export interface TasksSettings extends Record<string, unknown> {
  defaultView: string
}

export const tasksSettingsDefaults: TasksSettings = {
  defaultView: 'inbox',
}

export const tasksSettings: ModuleSettingsDefinition = {
  defaults: tasksSettingsDefaults,
  fields: [
    {
      key: 'defaultView',
      label: 'Opens on',
      kind: 'select',
      options: [
        { value: 'inbox', label: 'Inbox' },
        { value: 'today', label: 'Today' },
        { value: 'projects', label: 'Projects' },
        { value: 'all', label: 'All Tasks' },
      ],
    },
  ],
}

export const tasksViewPaths: Record<string, string> = {
  inbox: '',
  today: 'today',
  projects: 'projects',
  all: 'all',
}
