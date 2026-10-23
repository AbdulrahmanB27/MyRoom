import { cn } from '@/design/cn'
import { DAY_COLOR_ACCENT, DAY_COLOR_LABEL, type DayColor } from '../schema'

const options: { value: DayColor | undefined; label: string; tip: string }[] = [
  { value: 'green', label: DAY_COLOR_LABEL.green, tip: 'A good day — it shows green on the calendar' },
  { value: 'red', label: DAY_COLOR_LABEL.red, tip: 'A rough day — it shows red on the calendar' },
  { value: undefined, label: 'Unset', tip: 'No colour for this day' },
]

/** How did the day go, in one tap. */
export function DayColorPicker({ value, onChange, label }: {
  value?: DayColor
  onChange: (color?: DayColor) => void
  /** The group's name ('How was the day?'). */
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          data-tip={option.tip}
          data-tip-align="start"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'relative flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150',
            // 38px on touch, and a hit area of 46 around it (::before — the tip owns ::after).
            "pointer-coarse:py-2.5 pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-1 pointer-coarse:before:content-['']",
            value === option.value
              ? 'border-line-strong bg-surface-2 text-ink'
              : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
          )}
        >
          {option.value && (
            <span className="size-2.5 rounded-full" style={{ backgroundColor: DAY_COLOR_ACCENT[option.value] }} />
          )}
          {option.label}
        </button>
      ))}
    </div>
  )
}
