import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../cn'

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'role'> {
  checked: boolean
  onChange: (checked: boolean) => void
  /** CSS colour for the on track, e.g. 'var(--color-calendar)'; ink without one. */
  accent?: string
  /** The accessible name when no <label> names it (a SettingRow as="label" does). */
  label?: string
}

/**
 * An on/off setting that takes effect at once — in place of a raw browser
 * checkbox. Off is a hollow well with the knob at the left; on fills the
 * track and moves the knob right, so both themes read the state at a glance.
 */
export function Switch({ checked, onChange, accent, label, className, style, onClick, ...rest }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) onChange(!checked)
      }}
      className={cn(
        'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150',
        // A 44px-tall target on touch screens, the track drawn the same size.
        "pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:content-['']",
        checked ? 'bg-ink' : 'bg-surface-2 inset-ring inset-ring-line-strong',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      style={checked && accent ? { backgroundColor: accent, ...style } : style}
      {...rest}
    >
      <span
        aria-hidden
        className={cn(
          'block size-5 rounded-full shadow-soft transition-transform duration-150',
          checked ? 'translate-x-4 bg-surface' : 'translate-x-0 bg-ink-soft',
        )}
      />
    </button>
  )
}
