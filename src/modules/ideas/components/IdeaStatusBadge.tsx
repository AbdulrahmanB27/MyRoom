import { Tag } from '@/design/components'
import type { Idea } from '../schema'

const labels: Record<Idea['status'], string> = {
  inbox: 'Inbox',
  active: 'Active',
  completed: 'Completed',
}

export function IdeaStatusBadge({ idea }: { idea: Idea }) {
  if (idea.archived) return <Tag>Archived</Tag>
  return <Tag accent={idea.status === 'inbox' ? undefined : 'var(--color-ideas)'}>{labels[idea.status]}</Tag>
}
