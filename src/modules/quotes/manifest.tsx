import { Quote } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { QUOTES_COLLECTION } from './schema'
import { QuotesModule } from './views/QuotesModule'
import { QuotesWidget } from './widget/QuotesWidget'

export const quotesManifest: ModuleManifest = {
  id: 'quotes',
  name: 'Quotes',
  version: '0.2.0',
  description: 'Words worth keeping close.',
  icon: Quote,
  accentColor: 'var(--color-quotes)',
  category: 'reference',
  supportsStandalone: true,
  supportsHub: true,
  basePath: 'quotes',
  collections: [QUOTES_COLLECTION],
  navItems: [
    { id: 'library', label: 'Library', path: '' },
    { id: 'themes', label: 'Themes', path: 'themes' },
    { id: 'favorites', label: 'Favorites', path: 'favorites' },
    { id: 'random', label: 'Random', path: 'random' },
    { id: 'archived', label: 'Archived', path: 'archived' },
  ],
  View: QuotesModule,
  widget: {
    title: 'Quotes',
    size: 'small',
    roomSlot: 'quote-board',
    Component: QuotesWidget,
  },
  settings: {
    defaults: { defaultView: 'library' },
  },
}
