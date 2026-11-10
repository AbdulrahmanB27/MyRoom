import type { ModuleSettingsDefinition } from '@/core/types'

/** The lists that can be shown in folders (useFolderGrouping). */
export type GroupedList = 'inbox' | 'all' | 'starred'

export interface IdeasSettings extends Record<string, unknown> {
  defaultView: string
  promptHelpers: boolean
  /** Each list in its folders or not — the folder button above it (useFolderGrouping); no settings field. */
  inboxGroups: boolean
  allGroups: boolean
  starredGroups: boolean
}

export const ideasSettingsDefaults: IdeasSettings = {
  defaultView: 'inbox',
  promptHelpers: true,
  inboxGroups: false,
  allGroups: false,
  starredGroups: false,
}

export const ideasSettings: ModuleSettingsDefinition = {
  defaults: ideasSettingsDefaults,
  fields: [
    {
      key: 'defaultView',
      label: 'Opens on',
      kind: 'select',
      // Folders keeps the old 'collections' value, so a stored choice still opens it.
      options: [
        { value: 'inbox', label: 'Inbox' },
        { value: 'all', label: 'All' },
        { value: 'collections', label: 'Folders' },
        { value: 'favorites', label: 'Starred' },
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
