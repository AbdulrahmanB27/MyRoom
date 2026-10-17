import { Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { registry } from '@/core/registry/registry'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { Button, SearchInput, SectionHeader, WidgetShell } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria, comboText } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { GlobalSearchResults } from '@/features/search/GlobalSearchResults'
import { useSearchFocusRequest } from '@/features/search/searchFocus'

/** Simple-mode home: every module at a glance, search across all of them. */
export function Dashboard() {
  const navigate = useNavigate()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const widgets = registry.getWidgets().filter(({ module }) => !hidden.includes(module.id))
  const [query, setQuery] = useState('')
  const showQuickAdd = useQuickAdd((state) => state.show)
  // Each quick add refreshes the widgets in place so counts reflect it.
  const added = useQuickAdd((state) => state.added)
  const searchRef = useRef<HTMLInputElement>(null)
  useSearchFocusRequest(searchRef)

  return (
    <div className="space-y-6">
      <SectionHeader
        level="page"
        title="Home"
        description="Everything that matters, one click away."
        actions={
          <Button onClick={showQuickAdd} aria-keyshortcuts={comboAria('n')}>
            <Plus className="size-4" /> Quick add
          </Button>
        }
      />
      <div className="space-y-3">
        <SearchInput
          ref={searchRef}
          placeholder={`Search everything — ideas, tasks, goals, quotes, habits · ${comboText('mod+k')}`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <GlobalSearchResults query={query} pathPrefix="/simple" onNavigate={() => setQuery('')} />
      </div>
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
