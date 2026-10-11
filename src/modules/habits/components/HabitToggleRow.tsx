import { Check } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { cn } from '@/design/cn'
import type { ReorderItemProps } from '@/design/components'
import type { Habit } from '../schema'

/** One habit, one big binary control. The core daily interaction. */
export function HabitToggleRow({ habit, done, onToggle, item, grip }: {
  habit: Habit
  done: boolean
  /** Receives the check circle so a celebration can burst from it. */
  onToggle: (origin: Element | null) => void
  /** Dragging the checklist into order: the row's part (useDragReorder's itemProps) and its grip. */
  item?: ReorderItemProps
  grip?: ReactNode
}) {
  const check = useRef<HTMLSpanElement>(null)
  return (
    <div
      {...item}
      className={cn(
        'group flex items-center rounded-control border border-line transition-colors duration-150',
        done ? 'bg-surface-2/70' : 'bg-surface hover:bg-surface-2/40',
      )}
    >
      {grip}
      <button
        type="button"
        onClick={() => onToggle(check.current)}
        className={cn('flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left', grip ? 'pl-1.5' : 'pl-4')}
      >
        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: habit.color }} />
        <span className={cn('flex-1 text-sm font-medium', done && 'text-ink-soft line-through decoration-1')}>
          {habit.name}
        </span>
        {habit.category && <span className="text-xs text-ink-soft/70">{habit.category}</span>}
        <span
          ref={check}
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150',
          )}
          style={
            done
              ? { backgroundColor: habit.color, borderColor: habit.color, color: '#fff' }
              : { borderColor: 'var(--color-line-strong)' }
          }
        >
          {done && <Check className="size-4" />}
        </span>
      </button>
    </div>
  )
}
