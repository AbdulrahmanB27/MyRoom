import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { registry } from '@/core/registry/registry'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { SectionHeader, WidgetShell } from '@/design/components'
import { cn } from '@/design/cn'
import { comboText } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { GlobalSearch } from '@/features/search/GlobalSearchResults'
import { useSearchFocusRequest } from '@/features/search/searchFocus'

/** 'Good morning' until noon, 'Good afternoon' until six, then 'Good evening' (and through the small hours). */
function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/**
 * Simple-mode home: a greeting, search across every module, and each one
 * at a glance. Quick add lives in the shell (the sidebar, a phone's
 * floating button), so the page keeps no button of its own.
 */
export function Dashboard() {
  const navigate = useNavigate()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const widgets = registry.getWidgets().filter(({ module }) => !hidden.includes(module.id))
  // Each quick add refreshes the widgets in place so counts reflect it — and so
  // does data changed in another window, or an Undo pressed here (the change feed).
  const added = useQuickAdd((state) => state.added)
  const data = useRemoteChanges((state) => state.data)
  const searchRef = useRef<HTMLInputElement>(null)
  useSearchFocusRequest(searchRef)
  const now = new Date()
  // A key to press means nothing on a touch screen.
  const touch = window.matchMedia('(pointer: coarse)').matches

  return (
    <div className="space-y-6">
      <SectionHeader
        level="page"
        title={greeting(now)}
        description={now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
      />
      <GlobalSearch
        pathPrefix="/simple"
        inputRef={searchRef}
        placeholder={touch ? 'Search everything' : `Search everything · ${comboText('mod+k')}`}
      />
      <WidgetRefreshProvider value={`${added}:${data}`}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {widgets.map(({ module, widget }) => (
            <WidgetShell
              key={module.id}
              title={widget.title}
              icon={module.icon}
              accent={module.accentColor}
              onOpen={() => navigate(`/simple/${module.basePath}`)}
              className={cn(widget.size === 'large' && 'lg:col-span-2')}
            >
              <widget.Component />
            </WidgetShell>
          ))}
        </div>
      </WidgetRefreshProvider>
    </div>
  )
}
