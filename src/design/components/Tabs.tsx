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

export function Tabs({ items, activeId, onSelect, accent, className }: TabsProps) {
  return (
    <div role="tablist" className={cn('flex gap-1 border-b border-line', className)}>
      {items.map((item) => {
        const active = item.id === activeId
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={active}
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
