import type { ReactNode } from 'react'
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
      className={cn('scroll-mt-8', className)}
    >
      <SectionHeader title={title} description={description} />
      <div className="mt-1.5 divide-y divide-line">{children}</div>
    </Panel>
  )
}
