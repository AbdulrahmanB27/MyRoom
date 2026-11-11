import { useRef, type ComponentType, type KeyboardEvent } from 'react'
import { cn } from '../cn'
import { rovingNext } from '../roving'

export interface SegmentedOption<T extends string = string> {
  value: T
  label: string
  icon?: ComponentType<{ className?: string }>
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** CSS colour the selected segment is tinted with, e.g. 'var(--color-ideas)'; ink without one. */
  accent?: string
  'aria-label': string
  /** Stretch to the full width, segments sharing it equally. */
  fill?: boolean
  /**
   * 'manual' (the default): the arrow keys only move focus, and Enter, Space
   * or a click choose — a change that writes data must not happen for every
   * segment passed on the way. 'auto': moving is choosing, for a choice that
   * only changes what is shown.
   */
  activation?: 'manual' | 'auto'
  className?: string
}

/**
 * One choice of a few, all in view (a status, a scope). A radiogroup: one Tab
 * stop, the arrow keys move, Enter or Space chooses (see `activation`). The
 * selected segment is the accent mixed into the paper with an inset ring of
 * it and ink text, so it stands out in both themes — never a paper chip on a
 * paper track.
 */
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  accent = 'var(--color-ink)',
  'aria-label': ariaLabel,
  fill = false,
  activation = 'manual',
  className,
}: SegmentedControlProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const selectedIndex = options.findIndex((option) => option.value === value)

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const focused = refs.current.findIndex((button) => button === event.target)
    const next = rovingNext(event.key, focused >= 0 ? focused : Math.max(0, selectedIndex), options.length)
    if (next === undefined) return
    event.preventDefault()
    refs.current[next]?.focus()
    if (activation === 'auto' && options[next].value !== value) onChange(options[next].value)
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={cn(
        fill ? 'flex w-full' : 'inline-flex',
        'gap-0.5 rounded-control border border-line bg-surface-2/60 p-0.5',
        className,
      )}
    >
      {options.map((option, index) => {
        const selected = option.value === value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            ref={(element) => {
              refs.current[index] = element
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (selectedIndex < 0 && index === 0) ? 0 : -1}
            onClick={() => !selected && onChange(option.value)}
            className={cn(
              // 44px tall to a finger (the touch rule), compact to a mouse.
              'inline-flex items-center justify-center gap-1.5 rounded-[calc(var(--radius-control)-3px)] px-3 py-1 pointer-coarse:min-h-11',
              'text-sm whitespace-nowrap transition-colors duration-150 focus-visible:relative focus-visible:z-10',
              fill && 'flex-1',
              selected ? 'font-medium text-ink' : 'text-ink-soft hover:text-ink',
            )}
            style={
              selected
                ? {
                    backgroundColor: `color-mix(in oklab, ${accent} 16%, var(--color-surface))`,
                    boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${accent} 45%, transparent)`,
                  }
                : undefined
            }
          >
            {Icon && <Icon className="size-4 shrink-0" />}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
