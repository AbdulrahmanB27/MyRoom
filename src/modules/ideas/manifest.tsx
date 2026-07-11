import { Lightbulb } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { IDEA_COLLECTIONS_COLLECTION, IDEAS_COLLECTION } from './schema'
import { IdeasModule } from './views/IdeasModule'
import { IdeasWidget } from './widget/IdeasWidget'

export const ideasManifest: ModuleManifest = {
  id: 'ideas',
  name: 'Ideas',
  version: '0.2.0',
  description: 'Capture sparks before they fade.',
  icon: Lightbulb,
  accentColor: 'var(--color-ideas)',
  category: 'capture',
  supportsStandalone: true,
  supportsHub: true,
  basePath: 'ideas',
  collections: [IDEAS_COLLECTION, IDEA_COLLECTIONS_COLLECTION],
  navItems: [
    { id: 'inbox', label: 'Inbox', path: '' },
    { id: 'all', label: 'All Ideas', path: 'all' },
    { id: 'collections', label: 'Collections', path: 'collections' },
    { id: 'favorites', label: 'Favorites', path: 'favorites' },
    { id: 'completed', label: 'Completed', path: 'completed' },
    { id: 'archived', label: 'Archived', path: 'archived' },
  ],
  View: IdeasModule,
  widget: {
    title: 'Ideas',
    size: 'medium',
    roomSlot: 'file-cabinet',
    Component: IdeasWidget,
  },
  settings: {
    defaults: {
      defaultView: 'inbox',
      defaultSort: 'newest',
      showArchivedInSearch: false,
      promptHelpers: true,
    },
  },
}
