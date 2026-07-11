import { Tag } from '@/design/components'
import { PRIORITY_LABELS, type TaskPriority } from '../schema'

const accents: Partial<Record<TaskPriority, string>> = {
  1: 'var(--color-quotes)',
  2: 'var(--color-ideas)',
}

/** Priority should help focus, not add noise: normal (3) shows nothing. */
export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  if (priority === 3) return null
  return <Tag accent={accents[priority]}>{PRIORITY_LABELS[priority]}</Tag>
}
