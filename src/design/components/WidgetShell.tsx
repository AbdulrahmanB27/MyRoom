import { useId, type ComponentType, type MouseEvent, type ReactNode } from 'react'
import { cn } from '../cn'

export interface WidgetShellProps {
  title: string
  icon: ComponentType<{ className?: string }>
  /** CSS color reference, e.g. 'var(--color-ideas)'. */
  accent: string
  onOpen?: (event: MouseEvent<HTMLButtonElement>) => void
  /**
   * The button's accessible name ("Open Tasks"); the widget's own text
   * then describes it rather than being read out as its name.
   */
  label?: string
  children: ReactNode
  className?: string
  /**
   * 'glass' floats over a desktop picture (clear mode's widget cards): the
   * glass material re-points ink, lines and accents, so the widget inside
   * re-skins without knowing — and draws its own focus ring.
   */
  variant?: 'surface' | 'glass'
}

/**
 * Shared frame for every module widget: accent-tinted header, glanceable
 * body, one click opens the module (docs/DESIGN_SYSTEM.md, widget rules).
 */
export function WidgetShell({
  title,
  icon: Icon,
  accent,
  onOpen,
  label,
  children,
  className,
  variant = 'surface',
}: WidgetShellProps) {
  const bodyId = useId()
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      aria-describedby={label ? bodyId : undefined}
      className={cn(
        'flex w-full flex-col rounded-panel text-left',
        variant === 'glass'
          ? 'glass hover:bg-glass-hover'
          : 'border border-line bg-surface shadow-soft focus-visible:outline-2 focus-visible:outline-offset-2',
        'transition-shadow duration-150 hover:shadow-lift',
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
      <span id={bodyId} className="block flex-1 px-4 pb-4">
        {children}
      </span>
    </button>
  )
}
