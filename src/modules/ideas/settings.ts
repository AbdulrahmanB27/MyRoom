import type { ModuleSettingsDefinition } from '@/core/types'

export interface IdeasSettings extends Record<string, unknown> {
  defaultView: string
  promptHelpers: boolean
}

export const ideasSettingsDefaults: IdeasSettings = {
  defaultView: 'inbox',
  promptHelpers: true,
}

export const ideasSettings: ModuleSettingsDefinition = {
  defaults: ideasSettingsDefaults,
  fields: [
    {
      key: 'defaultView',
      label: 'Opens on',
      kind: 'select',
      options: [
        { value: 'inbox', label: 'Inbox' },
        { value: 'all', label: 'All Ideas' },
        { value: 'collections', label: 'Collections' },
        { value: 'favorites', label: 'Favorites' },
      ],
    },
    {
      key: 'promptHelpers',
      label: 'Prompt helpers',
      description: 'Show the prompt-copy panel on idea details.',
      kind: 'toggle',
    },
  ],
}

export const ideasViewPaths: Record<string, string> = {
  inbox: '',
  all: 'all',
  collections: 'collections',
  favorites: 'favorites',
}
