import type { HTMLAttributes } from 'react'
import { cn } from '../cn'

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  /** CSS color reference, e.g. 'var(--color-ideas)'. Defaults to neutral. */
  accent?: string
}

export function Tag({ accent, className, style, ...rest }: TagProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-ink-soft',
        className,
      )}
      style={accent ? { color: accent, borderColor: 'color-mix(in srgb, currentColor 30%, transparent)', ...style } : style}
      {...rest}
    />
  )
}
