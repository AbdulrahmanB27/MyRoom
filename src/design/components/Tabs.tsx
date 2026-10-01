import { useRef, type KeyboardEvent } from 'react'
import { cn } from '../cn'

export interface TabItem {
  id: string
  label: string
}

export interface TabsProps {
  items: TabItem[]
  activeId: string
  onSelect: (id: string) => void
  /** CSS color reference for the active indicator. */
  accent?: string
  className?: string
}

/**
 * ARIA tabs. One Tab stop (the active tab); ←/→ move along the row and
 * select as they go, Home/End jump to the ends.
 */
export function Tabs({ items, activeId, onSelect, accent, className }: TabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const activeIndex = Math.max(0, items.findIndex((item) => item.id === activeId))

  function onKeyDown(event: KeyboardEvent) {
    // Alt+← is the browser's Back; leave every chord alone.
    if (event.altKey || event.ctrlKey || event.metaKey || items.length === 0) return
    const focused = tabRefs.current.findIndex((tab) => tab === event.target)
    const from = focused >= 0 ? focused : activeIndex
    const next =
      event.key === 'ArrowRight'
        ? (from + 1) % items.length
        : event.key === 'ArrowLeft'
          ? (from - 1 + items.length) % items.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : undefined
    if (next === undefined) return
    event.preventDefault()
    tabRefs.current[next]?.focus()
    if (items[next].id !== activeId) onSelect(items[next].id)
  }

  return (
    <div role="tablist" className={cn('flex gap-1 border-b border-line', className)} onKeyDown={onKeyDown}>
      {items.map((item, index) => {
        const active = item.id === activeId
        return (
          <button
            key={item.id}
            ref={(element) => {
              tabRefs.current[index] = element
            }}
            role="tab"
            type="button"
            aria-selected={active}
            // Roving tab stop; the first tab holds it when none is selected.
            tabIndex={index === activeIndex ? 0 : -1}
            onClick={() => onSelect(item.id)}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm transition-colors duration-150',
              active
                ? 'border-current font-medium text-ink'
                : 'border-transparent text-ink-soft hover:text-ink',
            )}
            style={active && accent ? { borderBottomColor: accent } : undefined}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
