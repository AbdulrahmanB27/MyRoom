import { Tag } from '@/design/components'
import { PRIORITY_LABELS, type TaskPriority } from '../schema'

// Critical is urgent: the danger colour. Important just stands a step out, in ink —
// a module's accent names the module, never a level.
const accents: Partial<Record<TaskPriority, string>> = {
  1: 'var(--color-danger)',
  2: 'var(--color-ink)',
}

/** Priority should help focus, not add noise: normal (3) shows nothing. */
export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  if (priority === 3) return null
  return <Tag accent={accents[priority]}>{PRIORITY_LABELS[priority]}</Tag>
}
