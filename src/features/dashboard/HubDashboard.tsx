import { LayoutGrid } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { registry } from '@/core/registry/registry'
import { useModules } from '@/core/registry/useModules'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import type { ModuleManifest } from '@/core/types'
import { dateKey } from '@/core/utils/dates'
import { Button, EmptyState, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import { comboText } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { useMinuteNow } from '@/features/room/useMinuteNow'
import { GlobalSearch } from '@/features/search/GlobalSearchResults'
import { useSearchFocusRequest } from '@/features/search/searchFocus'
import { AtAGlance } from './AtAGlance'
import { Insights } from './Insights'
import { KeyNumbers, type KeyNumber } from './KeyNumbers'
import { fitsColumns, homeOrder, type WidgetLayout } from './layout'
import { useDashboardLayout } from './useDashboardLayout'
import type { OpenModule } from './openModule'
import { useWidth } from './useWidth'

/** 'Good morning' until noon, 'Good afternoon' until six, then 'Good evening' (and through the small hours). */
function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** Shared by Home and the room overlay. Layout follows the panel width and the visible modules. */
export function HubDashboard({ pathPrefix, shown, onOpen, actions }: {
  /** '/simple' or '/room': where modules, search results and Settings open. */
  pathPrefix: string
  /** Which hub modules are on it: the caller's hidden-module filter. */
  shown: (module: ModuleManifest) => boolean
  /** Opens a module the shell's own way (the room grows its overlay out of what was clicked). */
  onOpen?: OpenModule
  /** Beside the search: the room's Quick add (simple mode's lives in its shell). */
  actions?: ReactNode
}) {
  const navigate = useNavigate()
  const onHub = (module: ModuleManifest) => module.supportsHub && shown(module)
  const order = useModuleVisibility((state) => state.moduleOrder)
  const onHubInOrder = <T extends { module: ModuleManifest }>(items: T[]) =>
    homeOrder(items.filter(({ module }) => onHub(module)), order)
  const widgets = onHubInOrder(useModules().map((module) => ({ module, widget: module.widget })))
  const insights = onHubInOrder(registry.getInsights())
  const numbers = insights.flatMap(({ module, insight }): KeyNumber[] =>
    insight.Stat ? [{ module, Stat: insight.Stat }] : [],
  )
  // Each quick add refreshes the widgets in place so counts reflect it — and so
  // does data changed in another window, an Undo pressed here (the change feed),
  // and midnight: a dashboard left open overnight wakes on the new day's "today".
  const added = useQuickAdd((state) => state.added)
  const data = useRemoteChanges((state) => state.data)
  const now = useMinuteNow()
  const refreshKey = `${added}:${data}:${dateKey(now)}`
  const searchRef = useRef<HTMLInputElement>(null)
  useSearchFocusRequest(searchRef)
  const rootRef = useRef<HTMLDivElement>(null)
  const width = useWidth(rootRef)
  const { layout, save, error, ready, saving, reload } = useDashboardLayout()
  // Stage only edited properties so other windows can still change independent preferences.
  const [draft, setDraft] = useState<Partial<WidgetLayout> | null>(null)
  const active = draft ? { ...layout, ...draft } : layout
  const disabled = !ready || saving
  const widgetsCollapsed = layout.widgetsCollapsed && !draft
  const rail = fitsColumns(width) && insights.length > 0 && !layout.insightsCollapsed && !widgetsCollapsed
  // When one section is closed, keep its toggle within reach above the expanded section.
  const insightsFirst = rail || layout.insightsCollapsed

  async function saveDraft() {
    if (draft && await save({ ...draft, widgetsCollapsed: false })) setDraft(null)
  }

  // A key to press means nothing on a touch screen.
  const touch = window.matchMedia('(pointer: coarse)').matches

  const glance = (
    <AtAGlance
      key="glance"
      widgets={widgets}
      pathPrefix={pathPrefix}
      onOpen={onOpen}
      refreshKey={refreshKey}
      collapsed={widgetsCollapsed}
      disabled={disabled}
      onToggle={() => void save({ widgetsCollapsed: !widgetsCollapsed })}
      layout={active}
      editing={draft !== null}
      change={(patch) => setDraft((previous) => patch ? { ...previous, ...patch } : null)}
      onSave={() => void saveDraft()}
    />
  )
  const panels = insights.length > 0 && (
    <Insights
      key="insights"
      insights={insights}
      pathPrefix={pathPrefix}
      onOpen={onOpen}
      refreshKey={refreshKey}
      collapsed={layout.insightsCollapsed}
      disabled={disabled}
      onToggle={() => void save({ insightsCollapsed: !layout.insightsCollapsed })}
    />
  )

  return (
    <div ref={rootRef} className="@container space-y-6 [@media(max-height:800px)]:space-y-4">
      <div className="flex flex-col gap-4 @3xl:flex-row @3xl:items-start @3xl:justify-between">
        <SectionHeader
          level="page"
          title={greeting(now)}
          description={now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        />
        <div className="flex items-start gap-2 @3xl:mt-1 @3xl:shrink-0">
          <GlobalSearch
            float
            pathPrefix={pathPrefix}
            inputRef={searchRef}
            placeholder={touch ? 'Search everything' : `Search everything · ${comboText('mod+k')}`}
            className="min-w-0 flex-1 @3xl:w-[22rem] @3xl:flex-none"
          />
          {actions}
        </div>
      </div>
      {widgets.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="Nothing on the dashboard"
          description="Every module is switched off. Switch the ones you use back on in Settings, under Modules."
          action={<Button onClick={() => navigate(`${pathPrefix}/settings`)}>Open Settings</Button>}
        />
      ) : (
        <WidgetRefreshProvider value={refreshKey}>
          {error && (
            <div role="alert" className="flex items-center gap-2 text-sm text-danger">
              {error}
              {!ready && <Button size="sm" onClick={reload}>Retry</Button>}
            </div>
          )}
          {!active.hideNumbers && (
            <KeyNumbers numbers={numbers} pathPrefix={pathPrefix} onOpen={onOpen} refreshKey={refreshKey} />
          )}
          {/* The same two sections either way, reordered rather than remounted: the charts keep their state. */}
          <div className={cn(rail ? 'grid grid-cols-[minmax(0,1fr)_max(24rem,40%)] items-start gap-6' : 'space-y-6')}>
            {insightsFirst ? [panels, glance] : [glance, panels]}
          </div>
        </WidgetRefreshProvider>
      )}
    </div>
  )
}
