import { LayoutGrid } from 'lucide-react'
import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { registry, type RegisteredInsight } from '@/core/registry/registry'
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
import { AtAGlance } from './dashboard/AtAGlance'
import { KeyNumbers, type KeyNumber } from './dashboard/KeyNumbers'
import { Insights } from './dashboard/Insights'
import { useWidth } from './dashboard/useWidth'

/** 'Good morning' until noon, 'Good afternoon' until six, then 'Good evening' (and through the small hours). */
function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** From this width (56rem) the page is wide: the insights lead, beside the widgets or above them. */
const WIDE_FROM = 896

/** The rows the insights fill, two to a row and a wide one a row of its own (Insights packs them so). */
function insightRows(insights: RegisteredInsight[]): number {
  const wide = insights.filter(({ insight }) => insight.span === 2).length
  return wide + Math.ceil((insights.length - wide) / 2)
}

/**
 * Simple-mode home, a dashboard: the greeting and the date with search
 * across every module beside them, the day's key numbers in one row, then
 * the modules' insights (their own charts) and each one's widget at a
 * glance. Wide, the insights lead: the widgets stand in a rail at their
 * right when the insights run about as long as it (a row of insights is
 * roughly two widget cards tall), and otherwise spread out under them, so
 * neither side is left half empty. Narrower, the widgets come first —
 * what's next before how it's going — and the insights follow.
 * Everything here is the modules' own, read through the registry (a
 * hidden module is left out of all three); the hub only lays it out.
 * Quick add lives in the shell (the sidebar, a phone's floating button),
 * so the page keeps no button of its own.
 */
export function Dashboard() {
  const navigate = useNavigate()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const shown = (module: ModuleManifest) => module.supportsHub && !hidden.includes(module.id)
  const widgets = registry.getWidgets().filter(({ module }) => shown(module))
  const insights = registry.getInsights().filter(({ module }) => shown(module))
  const numbers = insights.flatMap(({ module, insight }): KeyNumber[] =>
    insight.Stat ? [{ module, Stat: insight.Stat }] : [],
  )
  // Each quick add refreshes the widgets in place so counts reflect it — and so
  // does data changed in another window, an Undo pressed here (the change feed),
  // and midnight: a Home left open overnight wakes on the new day's "today".
  const added = useQuickAdd((state) => state.added)
  const data = useRemoteChanges((state) => state.data)
  const now = useMinuteNow()
  const refreshKey = `${added}:${data}:${dateKey(now)}`
  const searchRef = useRef<HTMLInputElement>(null)
  useSearchFocusRequest(searchRef)
  const rootRef = useRef<HTMLDivElement>(null)
  const wide = useWidth(rootRef) >= WIDE_FROM
  const rail = wide && insights.length > 0 && insightRows(insights) * 2 >= widgets.length
  // A key to press means nothing on a touch screen.
  const touch = window.matchMedia('(pointer: coarse)').matches

  const glance = <AtAGlance key="glance" widgets={widgets} pathPrefix="/simple" refreshKey={refreshKey} />
  const panels = insights.length > 0 && (
    <Insights key="insights" insights={insights} pathPrefix="/simple" refreshKey={refreshKey} />
  )

  return (
    <div ref={rootRef} className="@container space-y-6">
      <div className="flex flex-col gap-4 @3xl:flex-row @3xl:items-start @3xl:justify-between">
        <SectionHeader
          level="page"
          title={greeting(now)}
          description={now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        />
        <GlobalSearch
          float
          pathPrefix="/simple"
          inputRef={searchRef}
          placeholder={touch ? 'Search everything' : `Search everything · ${comboText('mod+k')}`}
          className="@3xl:mt-1 @3xl:w-[22rem] @3xl:shrink-0"
        />
      </div>
      {widgets.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="Nothing on Home"
          description="Every module is switched off. Switch the ones you use back on in Settings, under Modules."
          action={<Button onClick={() => navigate('/simple/settings')}>Open Settings</Button>}
        />
      ) : (
        <WidgetRefreshProvider value={refreshKey}>
          <KeyNumbers numbers={numbers} pathPrefix="/simple" refreshKey={refreshKey} />
          {/* The same two sections either way, reordered rather than remounted: the charts keep their state. */}
          <div className={cn(rail ? 'grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-6' : 'space-y-6')}>
            {wide ? [panels, glance] : [glance, panels]}
          </div>
        </WidgetRefreshProvider>
      )}
    </div>
  )
}
