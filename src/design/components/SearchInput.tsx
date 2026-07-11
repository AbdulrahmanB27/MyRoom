import { Search } from 'lucide-react'
import type { InputHTMLAttributes } from 'react'
import { cn } from '../cn'

export function SearchInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft/70" />
      <input
        type="search"
        className={cn(
          'w-full rounded-control border border-line bg-surface py-2 pr-3 pl-9 text-sm text-ink',
          'placeholder:text-ink-soft/70 focus:border-line-strong focus:outline-none',
          'disabled:cursor-not-allowed disabled:opacity-45',
        )}
        {...rest}
      />
    </div>
  )
}
