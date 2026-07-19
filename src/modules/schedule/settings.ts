import type { ModuleSettingsDefinition } from '@/core/types'

export type WeekendKind = 'sat-sun' | 'fri-sat'

export interface ScheduleSettings extends Record<string, unknown> {
  defaultView: string
  /** Which days use the weekend ideal template. */
  weekend: WeekendKind
}

export const scheduleSettingsDefaults: ScheduleSettings = {
  defaultView: 'day',
  weekend: 'sat-sun',
}

export const scheduleSettings: ModuleSettingsDefinition = {
  defaults: scheduleSettingsDefaults,
  fields: [
    {
      key: 'defaultView',
      label: 'Opens on',
      kind: 'select',
      options: [
        { value: 'day', label: 'Day' },
        { value: 'week', label: 'Week' },
        { value: 'balance', label: 'Balance' },
      ],
    },
    {
      key: 'weekend',
      label: 'Weekend',
      description: 'Which days follow the weekend ideal instead of the weekday one.',
      kind: 'select',
      options: [
        { value: 'sat-sun', label: 'Saturday & Sunday' },
        { value: 'fri-sat', label: 'Friday & Saturday' },
      ],
    },
  ],
}

export const scheduleViewPaths: Record<string, string> = {
  day: '',
  week: 'week',
  balance: 'balance',
}
