import type { ModuleSettingsDefinition } from '@/core/types'

export interface GoalsSettings extends Record<string, unknown> {
  defaultView: string
}

export const goalsSettingsDefaults: GoalsSettings = {
  defaultView: 'active',
}

export const goalsSettings: ModuleSettingsDefinition = {
  defaults: goalsSettingsDefaults,
  fields: [
    {
      key: 'defaultView',
      label: 'Opens on',
      kind: 'select',
      options: [
        { value: 'active', label: 'Active Goals' },
        { value: 'roadmaps', label: 'Roadmaps' },
      ],
    },
  ],
}

export const goalsViewPaths: Record<string, string> = {
  active: '',
  roadmaps: 'roadmaps',
}
