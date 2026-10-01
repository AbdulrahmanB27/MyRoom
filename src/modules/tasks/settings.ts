import type { ModuleSettingsDefinition } from '@/core/types'

export interface TasksSettings extends Record<string, unknown> {
  defaultView: string
}

export const tasksSettingsDefaults: TasksSettings = {
  defaultView: 'today',
}

export const tasksSettings: ModuleSettingsDefinition = {
  defaults: tasksSettingsDefaults,
  fields: [
    {
      key: 'defaultView',
      label: 'Opens on',
      kind: 'select',
      options: [
        { value: 'today', label: 'Today' },
        { value: 'later', label: 'Later' },
        { value: 'projects', label: 'Projects' },
        { value: 'all', label: 'All' },
      ],
    },
  ],
}

/** Every view has its own segment. A stored 'inbox' (the old home) opens Today. */
export const tasksViewPaths: Record<string, string> = {
  today: 'today',
  later: 'later',
  projects: 'projects',
  all: 'all',
  inbox: 'today',
}
