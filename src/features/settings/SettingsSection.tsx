import { useEffect, useState, type ReactNode } from 'react'
import { Panel, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'

export interface SettingsSectionProps {
  /** The anchor the page's section index scrolls to. */
  id: string
  title: string
  description?: ReactNode
  /** The rows — SettingRows and the like; each is divided from the next. */
  children: ReactNode
  className?: string
}

/**
 * One card of the Settings page: its title, then its rows divided by a
 * hairline — the same rule in every card. Focusable (not tabbable), so the
 * section index can move the keyboard here along with the scroll.
 */
export function SettingsSection({ id, title, description, children, className }: SettingsSectionProps) {
  return (
    <Panel
      id={id}
      role="region"
      aria-label={title}
      tabIndex={-1}
      className={cn('scroll-mt-8 space-y-1.5', className)}
    >
      <SectionHeader title={title} description={description} />
      <div className="divide-y divide-line">{children}</div>
    </Panel>
  )
}

export interface SettingsIndexEntry {
  id: string
  label: string
}

/**
 * The Settings page's table of contents, beside the cards on a wide
 * column: a click scrolls to a card and takes the keyboard there, and the
 * card at the top of the view is marked as you scroll. The app routes by
 * hash, so these are buttons, never `#id` links.
 */
export function SettingsIndex({ sections }: { sections: SettingsIndexEntry[] }) {
  const [current, setCurrent] = useState(sections[0]?.id)
  const ids = sections.map((section) => section.id).join(' ')

  useEffect(() => {
    const visible = new Set<string>()
    const order = ids.split(' ')
    // A card counts while any of it is in the upper part of the view.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id)
          else visible.delete(entry.target.id)
        }
        const first = order.find((id) => visible.has(id))
        if (first) setCurrent(first)
      },
      { rootMargin: '0px 0px -55% 0px' },
    )
    for (const id of order) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [ids])

  function go(id: string) {
    const element = document.getElementById(id)
    if (!element) return
    const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollIntoView({ block: 'start', behavior: instant ? 'auto' : 'smooth' })
    element.focus({ preventScroll: true })
    setCurrent(id)
  }

  return (
    <nav aria-label="Settings sections" className="sticky top-8">
      <ul className="space-y-0.5 border-l border-line">
        {sections.map(({ id, label }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => go(id)}
              aria-current={current === id ? 'true' : undefined}
              className={cn(
                '-ml-px block w-full border-l-2 py-1.5 pl-3 text-left text-sm transition-colors duration-150',
                current === id
                  ? 'border-ink font-medium text-ink'
                  : 'border-transparent text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              {label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
