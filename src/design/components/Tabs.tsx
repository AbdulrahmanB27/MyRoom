import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useFullView } from '@/core/runtime/fullView'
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

/** The full view's tab, first on a module's row where a shell shows it (core/runtime/fullView). */
const OVERVIEW: TabItem = { id: '@overview', label: 'Overview' }

// Room kept clear at the end, beyond the edge fade, for a tab scrolled into view.
const FADE = 40

function hasMore(list: HTMLElement | null): boolean {
  return !!list && list.scrollLeft + list.clientWidth < list.scrollWidth - 1
}

/**
 * ARIA tabs. One Tab stop (the active tab); ←/→ move along the row and
 * select as they go, Home/End jump to the ends. A row wider than its box
 * (a phone) scrolls sideways — never wraps, never widens the page — keeps
 * the active tab in view, and fades out at the right while there is more.
 *
 * A module's section tabs know when a shell shows its full view in place
 * of its home (core/runtime/fullView): Overview comes first, lit while the
 * full view is on screen, and the home section's own tab gives way to it.
 */
export function Tabs(props: TabsProps) {
  const fullView = useFullView()
  if (!fullView) return <TabRow {...props} />
  const { items, activeId, onSelect } = props
  return (
    <TabRow
      {...props}
      items={[OVERVIEW, ...items.filter((item) => !fullView.replaces.includes(item.id))]}
      activeId={fullView.active ? OVERVIEW.id : activeId}
      onSelect={(id) => (id === OVERVIEW.id ? fullView.open() : onSelect(id))}
    />
  )
}

function TabRow({ items, activeId, onSelect, accent, className }: TabsProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const activeIndex = Math.max(0, items.findIndex((item) => item.id === activeId))
  const [more, setMore] = useState(false)

  // Whether there is more to the right: when the labels change, on scroll and on resize.
  const labels = items.map((item) => item.label).join('|')
  useLayoutEffect(() => setMore(hasMore(listRef.current)), [labels])
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const update = () => setMore(hasMore(list))
    const observer = new ResizeObserver(update)
    observer.observe(list)
    list.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      list.removeEventListener('scroll', update)
    }
  }, [])

  // The active tab in view, on mount and on change. The row's own scroll only —
  // scrollIntoView could also scroll the page or an overlay still growing in.
  useLayoutEffect(() => {
    const list = listRef.current
    const tab = tabRefs.current[activeIndex]
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return
    const start = tab.offsetLeft
    const end = start + tab.offsetWidth
    if (start < list.scrollLeft) list.scrollLeft = start
    else if (end > list.scrollLeft + list.clientWidth - FADE) list.scrollLeft = end - list.clientWidth + FADE
  }, [activeIndex])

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
    <div
      ref={listRef}
      role="tablist"
      className={cn(
        // The baseline is an inset shadow, not a border: a scrolling row clips
        // anything below its padding box, and the active tab's own 2px edge
        // must cover the line, not sit above it.
        'scrollbar-none relative flex gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-line)]',
        more && '[mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)]',
        className,
      )}
      onKeyDown={onKeyDown}
    >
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
              // The focus ring sits inside: the row clips anything outside it.
              'shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors duration-150',
              'focus-visible:-outline-offset-2',
              active ? 'border-current font-medium text-ink' : 'border-transparent text-ink-soft hover:text-ink',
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
