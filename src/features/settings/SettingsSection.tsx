import { useEffect, useRef, useState, type ReactNode } from 'react'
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

/** The element that scrolls `element` up and down: the shell's main column, else the page. */
function scrollerOf(element: HTMLElement | null): HTMLElement {
  for (let parent = element?.parentElement; parent; parent = parent.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent
  }
  return document.scrollingElement as HTMLElement
}

/**
 * The Settings page's table of contents, beside the cards on a wide
 * column: a click scrolls to a card and takes the keyboard there, and the
 * card you are reading is marked as you scroll. The app routes by hash, so
 * these are buttons, never `#id` links.
 */
export function SettingsIndex({ sections }: { sections: SettingsIndexEntry[] }) {
  const [current, setCurrent] = useState(sections[0]?.id)
  // A card picked here stays marked until the reader scrolls on their own: the last cards can't
  // reach the top of the view, so where the scroll stops says nothing about which was asked for.
  const picked = useRef<string | undefined>(undefined)
  const ids = sections.map((section) => section.id).join(' ')

  useEffect(() => {
    const order = ids.split(' ')
    const scroller = scrollerOf(document.getElementById(order[0]))
    const page = scroller === document.scrollingElement
    const events: EventTarget = page ? window : scroller

    function update() {
      if (picked.current) return
      const cards = order.map((id) => document.getElementById(id)).filter((card): card is HTMLElement => card !== null)
      const view = page ? { top: 0, height: window.innerHeight } : scroller.getBoundingClientRect()
      // The last card whose top has passed the upper third of the view — and at the very end, the last card.
      let next = cards[0]?.id
      for (const card of cards) if (card.getBoundingClientRect().top <= view.top + view.height / 3) next = card.id
      const { scrollTop, scrollHeight, clientHeight } = scroller
      const atEnd = scrollHeight > clientHeight && scrollTop + clientHeight >= scrollHeight - 2
      if (atEnd) next = cards[cards.length - 1]?.id
      if (next) setCurrent(next)
    }
    function release() {
      picked.current = undefined
    }

    update()
    events.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    for (const type of ['wheel', 'touchstart', 'keydown']) window.addEventListener(type, release, { passive: true })
    return () => {
      events.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      for (const type of ['wheel', 'touchstart', 'keydown']) window.removeEventListener(type, release)
    }
  }, [ids])

  function go(id: string) {
    const element = document.getElementById(id)
    if (!element) return
    picked.current = id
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
