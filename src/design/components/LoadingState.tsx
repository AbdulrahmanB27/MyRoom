import { cn } from '../cn'

/**
 * The quiet line while a view's data loads. It only appears once loading
 * has taken longer than 250ms (`loading-delay` in index.css), so a local
 * load — milliseconds — never flashes it; with reduced motion it shows at once.
 */
export function LoadingState({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return (
    <p role="status" className={cn('loading-delay py-10 text-center text-sm text-ink-faint', className)}>
      {label}
    </p>
  )
}
