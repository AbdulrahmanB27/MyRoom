import type { InputHTMLAttributes } from 'react'
import { cn } from '../cn'

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink',
        'placeholder:text-ink-soft/70 focus:border-line-strong focus:outline-none',
        'disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...rest}
    />
  )
}
