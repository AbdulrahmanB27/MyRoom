import { ArrowUpRight } from 'lucide-react'
import type { RegisteredInsight } from '@/core/registry/registry'
import { ErrorBoundary, IconButton, Panel, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import { useOpenModule, type OpenModule } from './openModule'

/**
 * The modules' own stats panels (their manifest's `insight`), in
 * registration order on a grid that is one column until it has room for
 * two. A wide one (span 2) takes a row; the narrow ones pair up around it
 * (dense), and when they come out odd the last one takes its row whole,
 * so the grid never ends on a hole. The hub draws only the panel — the
 * module's icon and the insight's title, a way into the module — and the
 * module draws what is inside it from its own data.
 */
export function Insights({ insights, pathPrefix, onOpen, refreshKey, className }: {
  insights: RegisteredInsight[]
  /** '/simple' or '/room': where a panel's module opens. */
  pathPrefix: string
  /** Opens it the shell's own way instead (the room's overlays). */
  onOpen?: OpenModule
  /** Lets a panel that failed on half-written data try again at the next refresh. */
  refreshKey: string
  className?: string
}) {
  const open = useOpenModule(pathPrefix, onOpen)
  const singles = insights.filter(({ insight }) => insight.span !== 2)
  const odd = singles.length % 2 === 1 ? singles[singles.length - 1] : undefined

  return (
    <section className={cn('@container min-w-0 space-y-3', className)}>
      <SectionHeader title="Insights" />
      <div className="grid grid-flow-row-dense grid-cols-1 gap-4 @min-[34rem]:grid-cols-2">
        {insights.map((entry) => {
          const { module, insight } = entry
          return (
            <div key={module.id} className={cn('min-w-0', (insight.span === 2 || entry === odd) && '@min-[34rem]:col-span-2')}>
              <ErrorBoundary label={insight.title} resetKey={refreshKey}>
                <Panel className="flex h-full min-w-0 flex-col">
                  <div className="mb-4 flex items-center gap-2">
                    <module.icon className="size-4 shrink-0" style={{ color: module.accentColor }} />
                    <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{insight.title}</h3>
                    <IconButton
                      size="sm"
                      label={`Open ${module.name}`}
                      tipAlign="end"
                      onClick={(event) => open(module, event)}
                      className="-my-1.5 -mr-2"
                    >
                      <ArrowUpRight className="size-4" />
                    </IconButton>
                  </div>
                  <div className="min-w-0 flex-1">
                    <insight.Component />
                  </div>
                </Panel>
              </ErrorBoundary>
            </div>
          )
        })}
      </div>
    </section>
  )
}
