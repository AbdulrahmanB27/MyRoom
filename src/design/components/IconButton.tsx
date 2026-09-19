import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../cn'

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  /** Where the tooltip goes; below by default. */
  tipSide?: 'top' | 'bottom'
  /** Anchor the tooltip to the control's right edge (for controls at the right of the screen). */
  tipAlign?: 'center' | 'end'
}

/** An icon-only control that says what it does on hover (see `[data-tip]` in index.css). */
export function IconButton({ label, tipSide, tipAlign, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      data-tip={label}
      data-tip-side={tipSide === 'top' ? 'top' : undefined}
      data-tip-align={tipAlign === 'end' ? 'end' : undefined}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-control text-ink-soft',
        'transition-colors duration-150 hover:bg-surface-2 hover:text-ink',
        'disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...rest}
    />
  )
}
