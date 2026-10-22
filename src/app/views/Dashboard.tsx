import { Plus } from 'lucide-react'
import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { registry } from '@/core/registry/registry'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { Button, SectionHeader, WidgetShell } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria, comboText } from '@/design/keyboard'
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

/** Simple-mode home: every module at a glance, search across all of them. */
export function Dashboard() {
  const navigate = useNavigate()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const widgets = registry.getWidgets().filter(({ module }) => !hidden.includes(module.id))
  const showQuickAdd = useQuickAdd((state) => state.show)
  // Each quick add refreshes the widgets in place so counts reflect it.
  const added = useQuickAdd((state) => state.added)
  const searchRef = useRef<HTMLInputElement>(null)
  useSearchFocusRequest(searchRef)
  const now = new Date()

  return (
    <div className="space-y-6">
      <SectionHeader
        level="page"
        title={greeting(now)}
        description={now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        actions={
          // A phone has the floating Quick add button instead.
          <Button onClick={() => showQuickAdd()} aria-keyshortcuts={comboAria('n')} className="max-md:hidden">
            <Plus className="size-4" /> Quick add
          </Button>
        }
      />
      <GlobalSearch
        pathPrefix="/simple"
        inputRef={searchRef}
        placeholder={`Search everything · ${comboText('mod+k')}`}
      />
      <WidgetRefreshProvider value={added}>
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
