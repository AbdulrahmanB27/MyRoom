import type { ComponentType, MouseEvent, ReactNode } from 'react'
import { cn } from '../cn'

export interface WidgetShellProps {
  title: string
  icon: ComponentType<{ className?: string }>
  /** CSS color reference, e.g. 'var(--color-ideas)'. */
  accent: string
  onOpen?: (event: MouseEvent<HTMLButtonElement>) => void
  children: ReactNode
  className?: string
}

/**
 * Shared frame for every module widget: accent-tinted header, glanceable
 * body, one click opens the module (docs/DESIGN_SYSTEM.md, widget rules).
 */
export function WidgetShell({ title, icon: Icon, accent, onOpen, children, className }: WidgetShellProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'flex w-full flex-col rounded-panel border border-line bg-surface text-left shadow-soft',
        'transition-shadow duration-150 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2',
        className,
      )}
      style={{ borderTopColor: accent, borderTopWidth: 3 }}
    >
      <span className="flex items-center gap-2 px-4 pt-3 pb-2">
        <span className="flex size-6 items-center justify-center rounded-md" style={{ color: accent }}>
          <Icon className="size-4" />
        </span>
        <span className="text-sm font-semibold">{title}</span>
      </span>
      <span className="block flex-1 px-4 pb-4">{children}</span>
    </button>
  )
}
