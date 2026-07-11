import { cn } from '@/design/cn'
import type { DayColor } from '../schema'

const options: { value: DayColor | undefined; label: string; dot?: string }[] = [
  { value: 'green', label: 'Green day', dot: 'var(--color-habits)' },
  { value: 'red', label: 'Red day', dot: 'var(--color-quotes)' },
  { value: undefined, label: 'Unset' },
]

/** How did the day go, in one tap. */
export function DayColorPicker({ value, onChange }: {
  value?: DayColor
  onChange: (color?: DayColor) => void
}) {
  return (
    <div className="flex gap-2">
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            'flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150',
            value === option.value
              ? 'border-line-strong bg-surface-2 text-ink'
              : 'border-line text-ink-soft hover:text-ink',
          )}
        >
          {option.dot && <span className="size-2.5 rounded-full" style={{ backgroundColor: option.dot }} />}
          {option.label}
        </button>
      ))}
    </div>
  )
}
