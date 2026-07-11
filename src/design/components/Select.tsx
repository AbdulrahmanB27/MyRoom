import type { SelectHTMLAttributes } from 'react'
import { cn } from '../cn'

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'rounded-control border border-line bg-surface px-2.5 py-2 text-sm text-ink',
        'focus:border-line-strong focus:outline-none',
        'disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...rest}
    />
  )
}
