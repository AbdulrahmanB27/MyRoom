import type { HTMLAttributes } from 'react'
import { cn } from '../cn'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean
}

export function Card({ interactive = false, className, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-panel border border-line bg-surface shadow-soft',
        interactive && 'transition-shadow duration-150 hover:shadow-lift',
        className,
      )}
      {...rest}
    />
  )
}
