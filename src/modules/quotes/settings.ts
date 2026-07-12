import type { ModuleSettingsDefinition } from '@/core/types'

export type QuoteSurfaceMode = 'random' | 'daily'

export interface QuotesSettings extends Record<string, unknown> {
  defaultView: string
  surfaceMode: QuoteSurfaceMode
}

export const quotesSettingsDefaults: QuotesSettings = {
  defaultView: 'library',
  surfaceMode: 'random',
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
      label: 'Widget shows',
      description: 'A stable quote of the day, or a new one every visit.',
      kind: 'select',
      options: [
        { value: 'random', label: 'Random each visit' },
        { value: 'daily', label: 'Quote of the day' },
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
