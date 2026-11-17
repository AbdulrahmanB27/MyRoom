import { CalendarCheck } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { createHabitsService } from './services/habits.service'
import { habitsReminders } from './reminders'
import { habitsSettings } from './settings'
import { DAY_COLOR_ACCENT, DAY_LOGS_COLLECTION, HABITS_COLLECTION, HABIT_ENTRIES_COLLECTION, type Habit } from './schema'
import { HabitsInsight, HabitsStat } from './insight/HabitsInsight'
import { HabitsFullView } from './views/HabitsFullView'
import { HabitsModule } from './views/HabitsModule'
import { HabitsWidget } from './widget/HabitsWidget'

const toItemRef = (habit: Habit) => ({
  id: habit.id,
  type: 'habit',
  title: habit.name,
  subtitle: habit.category || undefined,
  path: 'habits',
})

export const habitsManifest: ModuleManifest = {
  id: 'habits',
  name: 'Habits',
  version: '0.3.0',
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
  ],
  fullView: { Component: HabitsFullView },
  View: HabitsModule,
  widget: {
    title: 'Habits',
    size: 'medium',
    roomSlot: 'tracker-wall',
    Component: HabitsWidget,
  },
  insight: {
    title: 'Habits, last twelve weeks',
    Component: HabitsInsight,
    span: 2,
    Stat: HabitsStat,
  },
  settings: habitsSettings,
  capabilities: {
    async search(storage, text) {
      const needle = text.trim().toLowerCase()
      const habits = await createHabitsService(storage).listHabits(false)
      return habits
        .filter((habit) => `${habit.name}\n${habit.category}`.toLowerCase().includes(needle))
        .map(toItemRef)
    },
    async resolveItem(storage, _type, id) {
      const habit = await createHabitsService(storage).getHabit(id)
      return habit && !habit.archived ? toItemRef(habit) : undefined
    },
    async roomGlow(storage) {
      const { dayColor } = await createHabitsService(storage).getWidgetOverview()
      return dayColor ? DAY_COLOR_ACCENT[dayColor] : undefined
    },
    reminders: habitsReminders,
  },
}
