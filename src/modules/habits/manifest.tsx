import { CalendarCheck } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { DAY_LOGS_COLLECTION, HABITS_COLLECTION, HABIT_ENTRIES_COLLECTION } from './schema'
import { HabitsHome } from './views/HabitsHome'
import { HabitsWidget } from './widget/HabitsWidget'

export const habitsManifest: ModuleManifest = {
  id: 'habits',
  name: 'Habits',
  version: '0.1.0',
  description: 'Track habits and how each day went.',
  icon: CalendarCheck,
  accentColor: 'var(--color-habits)',
  category: 'tracking',
  supportsStandalone: true,
  supportsHub: true,
  basePath: 'habits',
  collections: [HABITS_COLLECTION, HABIT_ENTRIES_COLLECTION, DAY_LOGS_COLLECTION],
  navItems: [
    { id: 'today', label: 'Today', path: '' },
    { id: 'calendar', label: 'Calendar', path: 'calendar' },
    { id: 'habits', label: 'Habits', path: 'habits' },
    { id: 'trends', label: 'Trends', path: 'trends' },
    { id: 'notes', label: 'Notes', path: 'notes' },
  ],
  View: HabitsHome,
  widget: {
    title: 'Habits',
    size: 'medium',
    roomSlot: 'tracker-wall',
    Component: HabitsWidget,
  },
  settings: {
    defaults: { weekStartsOn: 'monday' },
  },
}
