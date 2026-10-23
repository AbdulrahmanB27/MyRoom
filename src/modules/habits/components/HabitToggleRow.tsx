import { Check } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { cn } from '@/design/cn'
import type { ReorderItemProps } from '@/design/components'
import type { Habit } from '../schema'

/**
 * One habit, one big binary control — the core daily interaction. The check
 * sits at the left like a task's: a ring in the habit's colour, filled when
 * done. A done habit reads as done (its name goes quiet), not struck out.
 */
export function HabitToggleRow({ habit, done, onToggle, item, grip }: {
  habit: Habit
  done: boolean
  /** Receives the check circle so a celebration can burst from it. */
  onToggle: (origin: Element | null) => void
  /**
   * Dragging the checklist into order: the row's part (useDragReorder's itemProps) and its grip, at the
   * right — the check keeps the left edge, where a task's is.
   */
  item?: ReorderItemProps
  grip?: ReactNode
}) {
  const check = useRef<HTMLSpanElement>(null)
  return (
    <div
      {...item}
      // The list row every module shares: flat on the page, its edge darkening under the pointer.
      className="group flex items-center rounded-panel border border-line bg-surface transition-colors duration-150 hover:border-line-strong"
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        onClick={() => onToggle(check.current)}
        className={cn('flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3 pl-4 text-left', grip ? 'pr-2' : 'pr-4')}
      >
        <span
          ref={check}
          className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150"
          style={
            done
              ? { backgroundColor: habit.color, borderColor: habit.color, color: '#fff' }
              : { borderColor: habit.color }
          }
        >
          {done && <Check className="size-4" />}
        </span>
        <span className={cn('min-w-0 flex-1 text-sm font-medium break-words', done && 'text-ink-soft')}>
          {habit.name}
        </span>
        {habit.category && <span className="shrink-0 text-xs text-ink-faint">{habit.category}</span>}
      </button>
      {grip}
    </div>
  )
}
