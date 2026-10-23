import { SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import type { ModuleManifest } from '@/core/types'

/**
 * Mounts a module inside the hub's simple shell, under its page title —
 * the name alone: the sidebar already says where you are, and a tagline
 * would only push the work down.
 * A module's lists show its sections (navItems) as Tabs; a detail or
 * editor page — an idea, a new event — has none, and its own toolbar
 * (back to the list, its actions) is the header there, so the title
 * steps aside. Read from what the page shows rather than from its path:
 * a month or a day inside a list (calendar/month/…) is no detail.
 */
export function HubModuleView({ module }: { module: ModuleManifest }) {
  const sectioned = module.navItems.length > 1
  return (
    <div className={cn('space-y-6', sectioned && '[&:not(:has([role=tablist]))>.module-title]:hidden')}>
      <SectionHeader
        level="page"
        title={module.name}
        icon={module.icon}
        accent={module.accentColor}
        className="module-title"
      />
      <module.View />
    </div>
  )
}
