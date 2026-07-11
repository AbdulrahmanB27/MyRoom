import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../cn'

type Variant = 'primary' | 'subtle' | 'ghost'
type Size = 'sm' | 'md'

const variants: Record<Variant, string> = {
  primary: 'bg-ink text-canvas hover:opacity-90',
  subtle: 'bg-surface-2 text-ink hover:bg-line',
  ghost: 'bg-transparent text-ink-soft hover:bg-surface-2 hover:text-ink',
}

const sizes: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
}

export function Button({ variant = 'subtle', size = 'md', className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center gap-2 rounded-control font-medium transition-colors duration-150',
        'disabled:cursor-not-allowed disabled:opacity-45',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    />
  )
}
