import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../cn'

type Variant = 'primary' | 'subtle' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

// A disabled primary (or danger) button is a quiet warm well, never a faded
// slab: an empty capture field's button rests here most of the time, so it
// must be the calmest thing on the page, not the loudest.
const well = 'disabled:bg-surface-2 disabled:text-ink-soft disabled:inset-ring disabled:inset-ring-line'

const variants: Record<Variant, string> = {
  primary: cn('bg-ink text-canvas enabled:hover:opacity-90', well),
  subtle: 'bg-surface-2 text-ink enabled:hover:bg-line disabled:text-ink-soft',
  ghost: 'bg-transparent text-ink-soft enabled:hover:bg-surface-2 enabled:hover:text-ink disabled:opacity-60',
  // Destructive and for good (a confirm's Delete). text-surface reads on the
  // danger fill in both themes.
  danger: cn('bg-danger text-surface enabled:hover:opacity-90', well),
}

// The confirmation after an action ('✓ Captured', '✓ Added'): success, at full
// strength — the field it came from has just been cleared, but this is no
// disabled button.
const doneClass = 'bg-success text-surface'

// With the transparent border, md and sm match the 38px and 34px fields beside them.
const sizes: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  /**
   * The success confirmation state: drawn in the success colour whatever the
   * variant, never as disabled. Pair it with the flash that sets the label —
   * `disabled={!done && !text.trim()}`, `done={flash}`.
   */
  done?: boolean
}

export function Button({ variant = 'subtle', size = 'md', done = false, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-control border border-transparent font-medium',
        'whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed',
        done ? doneClass : variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    />
  )
}
