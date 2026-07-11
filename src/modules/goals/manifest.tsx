import { Target } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { GOALS_COLLECTION, MILESTONES_COLLECTION } from './schema'
import { GoalsHome } from './views/GoalsHome'
import { GoalsWidget } from './widget/GoalsWidget'

export const goalsManifest: ModuleManifest = {
  id: 'goals',
  name: 'Goals',
  version: '0.1.0',
  description: 'Long-range goals with visible next milestones.',
  icon: Target,
  accentColor: 'var(--color-goals)',
  category: 'direction',
  supportsStandalone: true,
  supportsHub: true,
  basePath: 'goals',
  collections: [GOALS_COLLECTION, MILESTONES_COLLECTION],
  navItems: [
    { id: 'active', label: 'Active Goals', path: '' },
    { id: 'roadmaps', label: 'Roadmaps', path: 'roadmaps' },
    { id: 'completed', label: 'Completed', path: 'completed' },
    { id: 'archived', label: 'Archived', path: 'archived' },
  ],
  View: GoalsHome,
  widget: {
    title: 'Goals',
    size: 'medium',
    roomSlot: 'poster',
    Component: GoalsWidget,
  },
  settings: {
    defaults: { widgetShows: 'next-milestone' },
  },
}
