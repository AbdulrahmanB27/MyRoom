import type { ModuleSettingsDefinition } from '@/core/types'

export interface HabitsSettings extends Record<string, unknown> {
  defaultView: string
  weekStartsOn: 'monday' | 'sunday'
}

export const habitsSettingsDefaults: HabitsSettings = {
  defaultView: 'today',
  weekStartsOn: 'monday',
}

export const habitsSettings: ModuleSettingsDefinition = {
  defaults: habitsSettingsDefaults,
  fields: [
    {
      key: 'defaultView',
      label: 'Opens on',
      kind: 'select',
      options: [
        { value: 'today', label: 'Today' },
        { value: 'calendar', label: 'Calendar' },
        { value: 'trends', label: 'Trends' },
        { value: 'notes', label: 'Notes' },
      ],
    },
    {
      key: 'weekStartsOn',
      label: 'Week starts on',
      description: 'First column of the calendar grid.',
      kind: 'select',
      options: [
        { value: 'monday', label: 'Monday' },
        { value: 'sunday', label: 'Sunday' },
      ],
    },
  ],
}

export const habitsViewPaths: Record<string, string> = {
  today: '',
  calendar: 'calendar',
  trends: 'trends',
  notes: 'notes',
}
