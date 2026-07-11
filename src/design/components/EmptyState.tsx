import type { ComponentType, ReactNode } from 'react'

export interface EmptyStateProps {
  icon: ComponentType<{ className?: string }>
  title: string
  description: string
  /** CSS color reference for the icon, e.g. 'var(--color-ideas)'. */
  accent?: string
  action?: ReactNode
}

export function EmptyState({ icon: Icon, title, description, accent, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-panel border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
      <div
        className="flex size-12 items-center justify-center rounded-full bg-surface-2"
        style={accent ? { color: accent } : undefined}
      >
        <Icon className="size-6" />
      </div>
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink-soft">{description}</p>
      </div>
      {action}
    </div>
  )
}
