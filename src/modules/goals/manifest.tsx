import { Target } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { createGoalsService } from './services/goals.service'
import { goalsSettings } from './settings'
import { GOALS_COLLECTION, MILESTONES_COLLECTION, type Goal } from './schema'
import { GoalsInsight, GoalsStat } from './insight/GoalsInsight'
import { GoalsFullView } from './views/GoalsFullView'
import { GoalsModule } from './views/GoalsModule'
import { GoalsWidget } from './widget/GoalsWidget'

const toItemRef = (goal: Goal) => ({
  id: goal.id,
  type: 'goal',
  title: goal.title,
  subtitle: goal.vision || undefined,
  path: `goal/${goal.id}`,
})

export const goalsManifest: ModuleManifest = {
  id: 'goals',
  name: 'Goals',
  version: '0.3.0',
  description: 'Long-range goals, broken down step by step, the next one always in view.',
  icon: Target,
  accentColor: 'var(--color-goals)',
  category: 'direction',
  supportsStandalone: true,
  supportsHub: true,
  basePath: 'goals',
  collections: [GOALS_COLLECTION, MILESTONES_COLLECTION],
  navItems: [
    { id: 'active', label: 'Active', path: '' },
    { id: 'roadmaps', label: 'Roadmaps', path: 'roadmaps' },
    { id: 'completed', label: 'Completed', path: 'completed' },
    { id: 'archived', label: 'Archived', path: 'archived' },
  ],
  wideSections: ['', 'completed'],
  View: GoalsModule,
  fullView: { Component: GoalsFullView },
  widget: {
    title: 'Goals',
    size: 'medium',
    roomSlot: 'poster',
    Component: GoalsWidget,
  },
  insight: {
    title: 'Goals in motion',
    Component: GoalsInsight,
    Stat: GoalsStat,
  },
  settings: goalsSettings,
  capabilities: {
    async search(storage, text) {
      const service = createGoalsService(storage)
      const needle = text.trim().toLowerCase()
      const [active, completed] = await Promise.all([
        service.listGoals('active'),
        service.listGoals('completed'),
      ])
      return [...active, ...completed]
        .filter((goal) => `${goal.title}\n${goal.vision}`.toLowerCase().includes(needle))
        .map(toItemRef)
    },
    async resolveItem(storage, _type, id) {
      const goal = await createGoalsService(storage).getGoal(id)
      return goal && !goal.archived ? toItemRef(goal) : undefined
    },
    quickAdd: {
      placeholder: 'Name a new goal…',
      async add(storage, text) {
        await createGoalsService(storage).createGoal({ title: text })
      },
    },
    /** The wall poster carries the featured goal: its vision or next step. */
    async roomCard(storage) {
      const { featured } = await createGoalsService(storage).getWidgetOverview()
      if (!featured) return undefined
      return {
        text: featured.display,
        attribution: featured.display === featured.title ? undefined : featured.title,
      }
    },
  },
}
