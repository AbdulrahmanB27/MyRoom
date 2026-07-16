import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { Button, SearchInput, SectionHeader, WidgetShell } from '@/design/components'
import { cn } from '@/design/cn'
import { QuickAddDialog } from '@/features/quickadd/QuickAddDialog'
import { GlobalSearchResults } from '@/features/search/GlobalSearchResults'

/** Simple-mode home: every module at a glance, search across all of them. */
export function Dashboard() {
  const navigate = useNavigate()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const widgets = registry.getWidgets().filter(({ module }) => !hidden.includes(module.id))
  const [query, setQuery] = useState('')
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  // Bumping this remounts the widget grid so counts reflect quick adds.
  const [widgetsVersion, setWidgetsVersion] = useState(0)

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Home"
        description="Everything that matters, one click away."
        actions={
          <Button onClick={() => setQuickAddOpen(true)}>
            <Plus className="size-4" /> Quick add
          </Button>
        }
      />
      <div className="space-y-3">
        <SearchInput
          placeholder="Search everything — ideas, tasks, goals, quotes, habits"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <GlobalSearchResults query={query} pathPrefix="/simple" onNavigate={() => setQuery('')} />
      </div>
      <div key={widgetsVersion} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
      <QuickAddDialog
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onAdded={() => setWidgetsVersion((v) => v + 1)}
      />
    </div>
  )
}
