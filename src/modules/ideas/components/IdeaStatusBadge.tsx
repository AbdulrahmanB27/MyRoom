import { Tag } from '@/design/components'
import type { Idea } from '../schema'

const labels: Record<Exclude<Idea['status'], 'inbox'>, string> = {
  active: 'Active',
  completed: 'Completed',
}

/**
 * The status in a mixed list (All, a collection). Inbox is where every idea
 * starts, so it gets no badge — only Active, Completed and Archived say so.
 */
export function IdeaStatusBadge({ idea }: { idea: Idea }) {
  if (idea.archived) return <Tag>Archived</Tag>
  if (idea.status === 'inbox') return null
  return <Tag accent="var(--color-ideas)">{labels[idea.status]}</Tag>
}
