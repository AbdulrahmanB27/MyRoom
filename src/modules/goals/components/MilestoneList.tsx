import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Input } from '@/design/components'
import { cn } from '@/design/cn'
import { useGoalsService } from '../hooks/useGoals'
import type { Milestone } from '../schema'

function MilestoneRow({ milestone, editable, onChanged, isFirst, isLast }: {
  milestone: Milestone
  editable: boolean
  onChanged: () => void
  isFirst: boolean
  isLast: boolean
}) {
  const service = useGoalsService()
  return (
    <div className="flex items-center gap-2.5 rounded-control border border-line bg-surface px-3 py-2">
      <button
        type="button"
        aria-label={milestone.completed ? `Reopen ${milestone.title}` : `Complete ${milestone.title}`}
        onClick={async () => {
          await service.toggleMilestone(milestone.id)
          onChanged()
        }}
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150',
          milestone.completed
            ? 'border-[color:var(--color-goals)] bg-[color:var(--color-goals)] text-white'
            : 'border-line-strong hover:border-[color:var(--color-goals)]',
        )}
      >
        {milestone.completed && <Check className="size-3" />}
      </button>
      <span
        className={cn('min-w-0 flex-1 truncate text-sm', milestone.completed && 'text-ink-soft line-through')}
      >
        {milestone.title}
      </span>
      {editable && (
        <span className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label="Move milestone up"
            disabled={isFirst}
            onClick={async () => {
              await service.moveMilestone(milestone.id, 'up')
              onChanged()
            }}
            className="flex size-7 items-center justify-center rounded-control text-ink-soft/60 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
          >
            <ArrowUp className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label="Move milestone down"
            disabled={isLast}
            onClick={async () => {
              await service.moveMilestone(milestone.id, 'down')
              onChanged()
            }}
            className="flex size-7 items-center justify-center rounded-control text-ink-soft/60 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
          >
            <ArrowDown className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label="Delete milestone"
            onClick={async () => {
              if (window.confirm(`Delete milestone "${milestone.title}"?`)) {
                await service.deleteMilestone(milestone.id)
                onChanged()
              }
            }}
            className="flex size-7 items-center justify-center rounded-control text-ink-soft/60 hover:bg-surface-2 hover:text-[color:var(--color-quotes)]"
          >
            <Trash2 className="size-3.5" />
          </button>
        </span>
      )}
    </div>
  )
}

/**
 * Ordered roadmap for one goal: check off steps, and in editable mode
 * add, reorder, and remove them.
 */
export function MilestoneList({ goalId, milestones, editable = false, onChanged }: {
  goalId: string
  milestones: Milestone[]
  editable?: boolean
  onChanged: () => void
}) {
  const service = useGoalsService()
  const [title, setTitle] = useState('')

  return (
    <div className="space-y-2">
      {milestones.map((milestone, index) => (
        <MilestoneRow
          key={milestone.id}
          milestone={milestone}
          editable={editable}
          onChanged={onChanged}
          isFirst={index === 0}
          isLast={index === milestones.length - 1}
        />
      ))}
      {milestones.length === 0 && !editable && (
        <p className="text-sm text-ink-soft/80">No roadmap yet — open the goal to add milestones.</p>
      )}
      {editable && (
        <form
          className="flex items-center gap-2 pt-1"
          onSubmit={async (event) => {
            event.preventDefault()
            if (!title.trim()) return
            await service.addMilestone(goalId, title)
            setTitle('')
            onChanged()
          }}
        >
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Add a milestone"
            aria-label="New milestone title"
          />
          <Button type="submit" size="sm" disabled={!title.trim()} className="shrink-0">
            <Plus className="size-4" /> Add
          </Button>
        </form>
      )}
    </div>
  )
}
