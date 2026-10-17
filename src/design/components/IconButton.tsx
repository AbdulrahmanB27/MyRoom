import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../cn'

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  /** 'sm' (32px) for card and row actions; 'md' (36px, default) for headers and toolbars. Both grow on touch. */
  size?: 'sm' | 'md'
  /** 'danger' turns the hover to the danger colour — for delete-for-good, not for archive or remove. */
  tone?: 'default' | 'danger'
  /**
   * An on toggle (starred, favourited, pinned): the icon draws in `accent`
   * (or full ink without one). Say the state in `label` or `aria-pressed`.
   */
  active?: boolean
  /** CSS colour for the active icon, e.g. 'var(--color-ideas)'. */
  accent?: string
  /** Where the tooltip goes; below by default. */
  tipSide?: 'top' | 'bottom'
  /** Anchor the tooltip to the control's right edge (`end`) or left edge (`start`) near a screen edge. */
  tipAlign?: 'center' | 'start' | 'end'
}

const sizes = {
  sm: 'size-8 pointer-coarse:size-10',
  md: 'size-9 pointer-coarse:size-11',
}

/** An icon-only control that says what it does on hover (see `[data-tip]` in index.css). */
export function IconButton({
  label,
  size = 'md',
  tone = 'default',
  active = false,
  accent,
  tipSide,
  tipAlign,
  className,
  style,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      data-tip={label}
      data-tip-side={tipSide === 'top' ? 'top' : undefined}
      data-tip-align={tipAlign === 'end' || tipAlign === 'start' ? tipAlign : undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control transition-colors duration-150',
        sizes[size],
        active && !accent ? 'text-ink' : 'text-ink-soft',
        'enabled:hover:bg-surface-2',
        tone === 'danger' ? 'enabled:hover:text-danger' : 'enabled:hover:text-ink',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      style={active && accent ? { color: accent, ...style } : style}
      {...rest}
    />
  )
}
