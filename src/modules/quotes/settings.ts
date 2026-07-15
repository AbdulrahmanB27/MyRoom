import type { ModuleSettingsDefinition } from '@/core/types'

export type QuoteSurfaceMode = 'random' | 'daily'

export interface QuotesSettings extends Record<string, unknown> {
  defaultView: string
  surfaceMode: QuoteSurfaceMode
}

export const quotesSettingsDefaults: QuotesSettings = {
  defaultView: 'library',
  surfaceMode: 'daily',
}

export const quotesSettings: ModuleSettingsDefinition = {
  defaults: quotesSettingsDefaults,
  fields: [
    {
      key: 'defaultView',
      label: 'Opens on',
      kind: 'select',
      options: [
        { value: 'library', label: 'Library' },
        { value: 'themes', label: 'Themes' },
        { value: 'favorites', label: 'Favorites' },
        { value: 'random', label: 'Random' },
      ],
    },
    {
      key: 'surfaceMode',
      label: 'Board shows',
      description: 'A pinned quote always holds the board; otherwise pick how it rotates.',
      kind: 'select',
      options: [
        { value: 'daily', label: 'Quote of the day' },
        { value: 'random', label: 'Random each visit' },
      ],
    },
  ],
}

export const quotesViewPaths: Record<string, string> = {
  library: '',
  themes: 'themes',
  favorites: 'favorites',
  random: 'random',
}
