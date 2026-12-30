import { Columns2, MoveHorizontal, Pin, PinOff, SlidersHorizontal } from 'lucide-react'
import { useId } from 'react'
import type { RegisteredWidget } from '@/core/registry/registry'
import { Button, ErrorBoundary, IconButton, ReorderGrip, WidgetShell } from '@/design/components'
import { cn } from '@/design/cn'
import { useDragReorder } from '@/design/useDragReorder'
import { reorderVisible, toggleId, widgetGroups, type WidgetLayout } from './layout'
import { useOpenModule, type OpenModule } from './openModule'
import { SectionToggle } from './SectionToggle'

interface WidgetOptions {
  layout: WidgetLayout
  editing: boolean
  disabled: boolean
  change: (next: Partial<WidgetLayout> | null) => void
  refreshKey: string
}

/** Keep drag and arrow movement inside each group. Pinning moves a card between them. */
function WidgetGroup({ items, pinned, open, prefix, layout, editing, disabled, change, refreshKey }: WidgetOptions & {
  items: RegisteredWidget[]
  pinned: boolean
  open: OpenModule
  prefix: string
}) {
  const key = pinned ? 'pinned' : 'order'
  const byId = new Map(items.map((item) => [item.module.id, item]))
  const drag = useDragReorder({
    ids: [...byId.keys()],
    disabled: !editing || disabled,
    onReorder: (ids) => change({ [key]: reorderVisible(layout[key], ids) }),
  })
  if (!items.length) return null

  return (
    <div className="grid grid-cols-1 gap-4 [@media(max-height:800px)]:gap-y-3 @min-[24rem]:grid-cols-2 @4xl:grid-cols-3">
      {drag.order.map((id, index) => {
        const entry = byId.get(id)
        if (!entry) return null
        const { module, widget } = entry
        const wide = layout.wide.includes(id)
        const pinId = `${prefix}-pin-${id}`
        return (
          <div
            key={id}
            {...drag.itemProps(id)}
            className={cn(
              'relative flex min-w-0 flex-col data-dragging:z-10 data-dragging:drop-shadow-lg',
              wide && '@min-[24rem]:col-span-2',
            )}
          >
            {editing && (
              <div className="mb-1 flex items-center gap-1 rounded-control bg-surface-2 px-1">
                <ReorderGrip
                  name={module.name}
                  aria-description={`${index + 1} of ${items.length}. Use arrow keys to reorder.`}
                  className="mr-auto size-8 pointer-coarse:size-11"
                  disabled={disabled}
                  {...drag.handleProps(id)}
                />
                <IconButton
                  id={pinId}
                  size="sm"
                  label={`${pinned ? 'Unpin' : 'Pin'} ${module.name}`}
                  active={pinned}
                  accent={module.accentColor}
                  disabled={disabled}
                  onClick={() => {
                    change({ pinned: toggleId(layout.pinned, id) })
                    // The button moves to a new grid. Keep keyboard focus on the same card.
                    requestAnimationFrame(() => document.getElementById(pinId)?.focus())
                  }}
                >
                  {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
                </IconButton>
                <IconButton
                  size="sm"
                  label={`Make ${module.name} ${wide ? 'standard' : 'wide'}`}
                  tipAlign="end"
                  active={wide}
                  accent={module.accentColor}
                  disabled={disabled}
                  onClick={() => change({ wide: toggleId(layout.wide, id) })}
                >
                  {wide ? <Columns2 className="size-4" /> : <MoveHorizontal className="size-4" />}
                </IconButton>
              </div>
            )}
            <div className="min-w-0 flex-1" inert={editing}>
              <ErrorBoundary label={widget.title} resetKey={refreshKey}>
                <WidgetShell
                  title={widget.title}
                  icon={module.icon}
                  accent={module.accentColor}
                  label={`Open ${module.name}`}
                  onOpen={(event) => open(module, event)}
                  compactOnShortScreens
                  className="h-full"
                >
                  <widget.Component />
                </WidgetShell>
              </ErrorBoundary>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function AtAGlance({ widgets, pathPrefix, onOpen, onSave, onToggle, collapsed, ...options }: WidgetOptions & {
  widgets: RegisteredWidget[]
  pathPrefix: string
  onOpen?: OpenModule
  collapsed: boolean
  onToggle: () => void
  onSave: () => void
}) {
  const { layout, editing, disabled, change } = options
  const { hideNumbers } = layout
  const open = useOpenModule(pathPrefix, onOpen)
  const groups = widgetGroups(widgets, layout)
  const prefix = useId()
  const shared = { ...options, open, prefix }
  return (
    <section className="@container min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionToggle title="At a glance" collapsed={collapsed} disabled={disabled || editing} onToggle={onToggle} />
        <div className="flex flex-wrap items-center gap-1">
          {editing && (
            <>
              <Button size="sm" variant="ghost" disabled={disabled}
                onClick={() => change({ order: [], pinned: [], wide: [], hideNumbers: false })}>Reset</Button>
              <Button size="sm" variant="ghost" disabled={disabled} onClick={() => change(null)}>Cancel</Button>
            </>
          )}
          <Button
            size="sm"
            variant={editing ? 'primary' : 'ghost'}
            className={cn(!editing && '-my-1 -mr-2')}
            disabled={disabled}
            aria-label={editing ? 'Save layout' : 'Arrange widgets'}
            onClick={editing ? onSave : () => change({})}
          >
            {!editing && <SlidersHorizontal className="size-4" />}
            {editing ? 'Save layout' : 'Arrange'}
          </Button>
        </div>
      </div>
      {editing && (
        <div className="space-y-2 text-sm text-ink-soft">
          <p>Drag a handle or use its arrow keys to reorder. Pin favorites to the top. Wide cards take two columns when space allows.</p>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!hideNumbers} disabled={disabled}
              onChange={() => change({ hideNumbers: !hideNumbers })} />
            Show key numbers
          </label>
        </div>
      )}
      {!collapsed && (
        <>
          {groups.pinned.length > 0 && (
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
              <Pin className="size-3" /> Pinned
            </h3>
          )}
          <WidgetGroup items={groups.pinned} pinned {...shared} />
          <WidgetGroup items={groups.regular} pinned={false} {...shared} />
        </>
      )}
    </section>
  )
}
