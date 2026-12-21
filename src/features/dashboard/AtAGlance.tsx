import type { RegisteredWidget } from '@/core/registry/registry'
import { ErrorBoundary, SectionHeader, WidgetShell } from '@/design/components'
import { cn } from '@/design/cn'
import { useOpenModule, type OpenModule } from './openModule'

/**
 * Each shown module's widget — its live preview, one click into it. The
 * cards use a single column on narrow screens and spread to two
 * and then three as their own width allows, where a large widget spans
 * two.
 */
export function AtAGlance({ widgets, pathPrefix, onOpen, refreshKey, className }: {
  widgets: RegisteredWidget[]
  /** '/simple' or '/room': where a card's module opens. */
  pathPrefix: string
  /** Opens it the shell's own way instead (the room's overlays). */
  onOpen?: OpenModule
  /** Lets a card that failed on half-written data try again at the next refresh. */
  refreshKey: string
  className?: string
}) {
  const open = useOpenModule(pathPrefix, onOpen)
  return (
    <section className={cn('@container min-w-0 space-y-3', className)}>
      <SectionHeader title="At a glance" />
      <div className="grid grid-cols-1 gap-4 @min-[24rem]:grid-cols-2 @4xl:grid-cols-3">
        {widgets.map(({ module, widget }) => (
          <div key={module.id} className={cn('min-w-0 @min-[24rem]:@max-4xl:last:odd:col-span-2', widget.size === 'large' && '@4xl:col-span-2')}>
            <ErrorBoundary label={widget.title} resetKey={refreshKey}>
              <WidgetShell
                title={widget.title}
                icon={module.icon}
                accent={module.accentColor}
                label={`Open ${module.name}`}
                onOpen={(event) => open(module, event)}
                className="h-full"
              >
                <widget.Component />
              </WidgetShell>
            </ErrorBoundary>
          </div>
        ))}
      </div>
    </section>
  )
}
