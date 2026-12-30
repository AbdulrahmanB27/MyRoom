import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import type { RegisteredInsight } from '@/core/registry/registry'
import { ErrorBoundary, IconButton, Panel } from '@/design/components'
import { cn } from '@/design/cn'
import { useOpenModule, type OpenModule } from './openModule'
import { SectionToggle } from './SectionToggle'
import './insights.css'

/** The module signals an empty insight on its own placeholder. No duplicate data query or text matching. */
function Chart({ entry: { module, insight }, open }: {
  entry: RegisteredInsight
  open: OpenModule
}) {
  const [showTip, setShowTip] = useState(false)
  return (
    <Panel className={cn(
      'home-chart min-w-0',
      insight.span === 2 && 'col-span-full',
      module.capabilities?.sync && '@max-[52rem]:col-span-full',
    )} data-expanded={showTip}>
      <div className="flex items-center gap-2">
        <module.icon className="size-4 shrink-0" style={{ color: module.accentColor }} />
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{insight.title}</h3>
        <IconButton size="sm" label={`Open ${module.name}`} tipAlign="end"
          onClick={(event) => open(module, event)} className="-my-1.5 -mr-2">
          <ArrowUpRight className="size-4" />
        </IconButton>
      </div>
      <button
        type="button"
        aria-label={`${insight.title} · No activity`}
        aria-expanded={showTip}
        onClick={() => setShowTip(!showTip)}
        className="home-chart-tip mt-1 hidden items-center gap-1 rounded-control text-xs text-ink-soft hover:text-ink"
      >
        No activity
        <ChevronDown aria-hidden className={cn('size-3', showTip && 'rotate-180')} />
      </button>
      <div className="home-chart-content mt-4 min-w-0">
        <insight.Component />
      </div>
    </Panel>
  )
}

export function Insights({ insights, pathPrefix, onOpen, refreshKey, collapsed, disabled, onToggle }: {
  insights: RegisteredInsight[]
  pathPrefix: string
  onOpen?: OpenModule
  refreshKey: string
  collapsed: boolean
  disabled: boolean
  onToggle: () => void
}) {
  const open = useOpenModule(pathPrefix, onOpen)
  return (
    <section className="@container min-w-0 space-y-3">
      <SectionToggle title="Insights" collapsed={collapsed} disabled={disabled} onToggle={onToggle} />
      {!collapsed && (
        <div className="grid grid-cols-1 items-start gap-4 @min-[34rem]:grid-cols-2">
          {insights.map((entry) => (
            <ErrorBoundary key={entry.module.id} label={entry.insight.title} resetKey={refreshKey}>
              <Chart entry={entry} open={open} />
            </ErrorBoundary>
          ))}
        </div>
      )}
    </section>
  )
}
