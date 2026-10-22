import type { ComponentType, CSSProperties, ReactNode } from 'react'
import { cn } from '../cn'

export interface SectionHeaderProps {
  title: string
  description?: ReactNode
  actions?: ReactNode
  /**
   * 'page' is the one title of a page — an <h1>, large and semibold
   * (a module's page in the hub, Home, Settings). 'section' (default) heads
   * a part of a page: an <h2>, sans, a step down.
   */
  level?: 'page' | 'section'
  /** A page title's icon, drawn before it in `accent` (a module's own icon and colour). */
  icon?: ComponentType<{ className?: string; style?: CSSProperties }>
  /** CSS colour for the icon, e.g. 'var(--color-ideas)'. */
  accent?: string
  className?: string
}

/**
 * A title with its description and actions. The actions keep the top-right
 * corner at every width — the title block wraps instead (a phone's Home
 * keeps Quick add beside its title).
 */
export function SectionHeader({
  title,
  description,
  actions,
  level = 'section',
  icon: Icon,
  accent,
  className,
}: SectionHeaderProps) {
  const page = level === 'page'
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        {title &&
          (page ? (
            <h1 className="flex items-center gap-2.5 font-display text-2xl leading-tight font-semibold tracking-tight text-ink">
              {Icon && <Icon className="size-6 shrink-0" style={accent ? { color: accent } : undefined} />}
              <span className="min-w-0">{title}</span>
            </h1>
          ) : (
            <h2 className="text-base font-semibold">{title}</h2>
          ))}
        {description && (
          <p className={cn('text-ink-soft', page ? 'text-sm' : 'text-xs', title && (page ? 'mt-1' : 'mt-0.5'))}>
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
