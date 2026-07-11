import { Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { Button, SearchInput, SectionHeader, WidgetShell } from '@/design/components'
import { cn } from '@/design/cn'

/** Simple-mode home: every module at a glance. */
export function Dashboard() {
  const navigate = useNavigate()
  const widgets = registry.getWidgets()

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Home"
        description="Everything that matters, one click away."
        actions={
          <Button disabled title="Quick add arrives with the first full module (Phase 2)">
            <Plus className="size-4" /> Quick add
          </Button>
        }
      />
      <SearchInput placeholder="Search everything — arrives in Phase 7" disabled />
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
    </div>
  )
}
