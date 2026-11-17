import { CalendarClock } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { createScheduleService } from './services/schedule.service'
import { scheduleSettings } from './settings'
import {
  SCHEDULE_CATEGORIES_COLLECTION,
  SCHEDULE_DAYS_COLLECTION,
  SCHEDULE_TEMPLATES_COLLECTION,
} from './schema'
import { ScheduleInsight, ScheduleStat } from './insight/ScheduleInsight'
import { ScheduleFullView } from './views/ScheduleFullView'
import { ScheduleModule } from './views/ScheduleModule'
import { ScheduleWidget } from './widget/ScheduleWidget'

export const scheduleManifest: ModuleManifest = {
  id: 'schedule',
  name: 'Schedule',
  version: '0.1.0',
  description: 'Where the hours actually go, against how you want them to.',
  icon: CalendarClock,
  accentColor: 'var(--color-schedule)',
  category: 'tracking',
  supportsStandalone: true,
  supportsHub: true,
  // On from the start (since 2026-11-16; until then it shipped `defaultEnabled: false`): an install that
  // never chose shows it after updating, one that switched it off in Settings keeps it off.
  basePath: 'schedule',
  collections: [SCHEDULE_CATEGORIES_COLLECTION, SCHEDULE_DAYS_COLLECTION, SCHEDULE_TEMPLATES_COLLECTION],
  navItems: [
    { id: 'day', label: 'Day', path: '' },
    { id: 'week', label: 'Week', path: 'week' },
    { id: 'ideal', label: 'Ideal', path: 'ideal' },
    { id: 'balance', label: 'Balance', path: 'balance' },
  ],
  View: ScheduleModule,
  fullView: { Component: ScheduleFullView },
  widget: {
    title: 'Schedule',
    size: 'medium',
    roomSlot: 'wall-planner',
    Component: ScheduleWidget,
  },
  insight: {
    title: 'Schedule this week',
    Component: ScheduleInsight,
    span: 2,
    Stat: ScheduleStat,
  },
  settings: scheduleSettings,
  capabilities: {
    async search(storage, text) {
      const needle = text.trim().toLowerCase()
      const categories = await createScheduleService(storage).listCategories()
      return categories
        .filter((category) => category.name.toLowerCase().includes(needle))
        .map((category) => ({
          id: category.id,
          type: 'schedule-category',
          title: category.name,
          subtitle: 'Schedule category',
          path: 'categories',
        }))
    },
    /** Today's dominant awake color — the planner tints with the day. */
    async roomGlow(storage) {
      const { dominantColor } = await createScheduleService(storage).getWidgetOverview()
      return dominantColor
    },
  },
}
