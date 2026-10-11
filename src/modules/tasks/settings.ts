import type { ModuleSettingsDefinition } from '@/core/types'

/** A list's own order (Today: overdue first; Later: soonest first) or "My order", dragged by hand. */
export type ListOrder = 'natural' | 'manual'

export interface TasksSettings extends Record<string, unknown> {
  defaultView: string
  /** Chosen with the switch above each list (useListOrder), so they have no field on the settings page. */
  todayOrder: ListOrder
  laterOrder: ListOrder
}

export const tasksSettingsDefaults: TasksSettings = {
  defaultView: 'today',
  todayOrder: 'natural',
  laterOrder: 'natural',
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
