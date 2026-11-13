import type { IdeasInsight } from '../services/ideas.service'

/** Ideas captured in the twelve weeks the insight covers. */
export const capturedInTwelveWeeks = (insight: IdeasInsight) => insight.perWeek.reduce((sum, week) => sum + week.count, 0)
