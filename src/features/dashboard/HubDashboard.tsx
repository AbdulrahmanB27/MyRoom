import { LayoutGrid } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { registry, type RegisteredInsight } from '@/core/registry/registry'
import { useModules } from '@/core/registry/useModules'
import { inModuleOrder, useModuleVisibility } from '@/core/settings/moduleVisibility'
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
import type { OpenModule } from './openModule'
import { useWidth } from './useWidth'

/** 'Good morning' until noon, 'Good afternoon' until six, then 'Good evening' (and through the small hours). */
function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** From this width (56rem) the dashboard is wide: the insights lead, beside the widgets or above them. */
const WIDE_FROM = 896

/** The rows the insights fill, two to a row and a wide one a row of its own (Insights packs them so). */
function insightRows(insights: RegisteredInsight[]): number {
  const wide = insights.filter(({ insight }) => insight.span === 2).length
  return wide + Math.ceil((insights.length - wide) / 2)
}

/**
 * The hub's dashboard — simple mode's Home and the room's dashboard
 * overlay alike: the greeting and the date with search across every
 * module beside them, the day's key numbers in one row, then the
 * modules' insights (their own charts) and each one's widget at a
 * glance. Wide, the insights lead: the widgets stand in a rail at their
 * right when the insights run about as long as it (two small widgets
 * fit beside each row of insights), and otherwise spread out under them, so
 * neither side is left half empty. Narrower, the widgets come first —
 * what's next before how it's going — and the insights follow. It lays
 * itself out by its own width, so a page column and an overlay panel each
 * get the layout that fits them.
 * Everything here is the modules' own, read through the registry (a
 * module `shown` leaves out is left out of all three); the hub only lays
 * it out.
 */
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
  // In the user's module order, like every other list of modules.
  const order = useModuleVisibility((state) => state.moduleOrder)
  const onHubInOrder = <T extends { module: ModuleManifest }>(items: T[]) =>
    inModuleOrder(items, order, ({ module }) => module.id).filter(({ module }) => onHub(module))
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
  const wide = width >= WIDE_FROM
  // Leave enough width for two widget columns and a full row of charts.
  const rail = width >= 964 && insights.length > 0 && insightRows(insights) * 2 >= widgets.length
  // A key to press means nothing on a touch screen.
  const touch = window.matchMedia('(pointer: coarse)').matches

  const glance = (
    <AtAGlance key="glance" widgets={widgets} pathPrefix={pathPrefix} onOpen={onOpen} refreshKey={refreshKey} />
  )
  const panels = insights.length > 0 && (
    <Insights key="insights" insights={insights} pathPrefix={pathPrefix} onOpen={onOpen} refreshKey={refreshKey} />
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
          <KeyNumbers numbers={numbers} pathPrefix={pathPrefix} onOpen={onOpen} refreshKey={refreshKey} />
          {/* The same two sections either way, reordered rather than remounted: the charts keep their state. */}
          <div className={cn(rail ? 'grid grid-cols-[minmax(0,1fr)_max(24rem,40%)] items-start gap-6' : 'space-y-6')}>
            {wide ? [panels, glance] : [glance, panels]}
          </div>
        </WidgetRefreshProvider>
      )}
    </div>
  )
}
