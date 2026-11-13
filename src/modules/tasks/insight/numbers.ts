import type { TasksInsight } from '../services/tasks.service'

/** Tasks finished in the two weeks the insight covers. */
export const doneInTwoWeeks = (insight: TasksInsight) => insight.donePerDay.reduce((sum, day) => sum + day.count, 0)

/** Nothing open and nothing done lately: the insight has nothing to draw. */
export const isQuiet = (insight: TasksInsight) => insight.open === 0 && doneInTwoWeeks(insight) === 0
