import { Check } from 'lucide-react'
import { useRef } from 'react'
import { cn } from '@/design/cn'
import type { Habit } from '../schema'

/** One habit, one big binary control. The core daily interaction. */
export function HabitToggleRow({ habit, done, onToggle }: {
  habit: Habit
  done: boolean
  /** Receives the check circle so a celebration can burst from it. */
  onToggle: (origin: Element | null) => void
}) {
  const check = useRef<HTMLSpanElement>(null)
  return (
    <button
      type="button"
      onClick={() => onToggle(check.current)}
      className={cn(
        'flex w-full items-center gap-3 rounded-control border px-4 py-3 text-left transition-colors duration-150',
        done ? 'border-line bg-surface-2/70' : 'border-line bg-surface hover:bg-surface-2/40',
      )}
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
  )
}
