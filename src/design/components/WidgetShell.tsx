import { useId, type ComponentType, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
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
   * re-skins without knowing — and draws its own focus ring (the surface
   * variant takes the global one).
   */
  variant?: 'surface' | 'glass'
  /** Trim dashboard padding on short screens without clipping widget content. */
  compactOnShortScreens?: boolean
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
  compactOnShortScreens = false,
}: WidgetShellProps) {
  const bodyId = useId()
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      aria-describedby={label ? bodyId : undefined}
      className={cn(
        'relative flex w-full flex-col rounded-panel text-left transition-shadow duration-150 hover:shadow-lift',
        variant === 'glass' ? 'glass hover:bg-glass-hover' : 'border border-line bg-surface shadow-soft',
        // The accent band: an inset shadow on a layer of its own, not a thick top
        // border — it follows the corner radius instead of tapering into the
        // sides, and leaves the frame's own shadow (and glass's focus ring) alone.
        "before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:content-['']",
        'before:shadow-[inset_0_3px_0_var(--accent)]',
        className,
      )}
      style={{ '--accent': accent } as CSSProperties}
    >
      <span className={cn('flex items-center gap-2 px-4 pt-3 pb-2', compactOnShortScreens && '[@media(max-height:800px)]:pt-2 [@media(max-height:800px)]:pb-1')}>
        <span className="flex size-6 items-center justify-center rounded-md" style={{ color: accent }}>
          <Icon className="size-4" />
        </span>
        <span className="text-sm font-semibold">{title}</span>
      </span>
      <span id={bodyId} className={cn('block flex-1 px-4 pb-4', compactOnShortScreens && '[@media(max-height:800px)]:pb-3')}>
        {children}
      </span>
    </button>
  )
}
