import type { ReactNode } from 'react'
import { cn } from '../cn'
import { comboParts } from '../keyboard'

/** One key cap: <Kbd>N</Kbd>. */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-b-2 border-line-strong/70',
        'bg-surface-2 px-1.5 font-sans text-[11px] leading-none font-medium text-ink-soft',
        className,
      )}
    >
      {children}
    </kbd>
  )
}

/** A combo as key caps in this platform's words: 'mod+k' → Ctrl K (⌘ K on a Mac). */
export function KbdCombo({ combo, className }: { combo: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)}>
      {comboParts(combo).map((part, index) => (
        <Kbd key={index}>{part}</Kbd>
      ))}
    </span>
  )
}
