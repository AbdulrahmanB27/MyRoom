import { X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { IconButton, WidgetShell } from '@/design/components'
import type { ModuleManifest } from '@/core/types'
import type { ReactNode } from 'react'

function OverlayFrame({ title, icon, accent, children }: {
  title: string
  icon: ReactNode
  accent: string
  children: ReactNode
}) {
  const navigate = useNavigate()
  const close = () => navigate('/room')
  return (
    <div className="absolute inset-0 z-20">
      <div className="absolute inset-0 bg-black/30" onClick={close} />
      <aside
        className="absolute top-0 right-0 bottom-0 flex w-[min(600px,94vw)] flex-col rounded-l-2xl border-l border-line bg-canvas text-ink shadow-lift"
        role="dialog"
        aria-label={title}
      >
        <header
          className="flex items-center justify-between gap-3 rounded-tl-2xl border-b border-line bg-surface px-5 py-3"
          style={{ borderTopColor: accent, borderTopWidth: 3 }}
        >
          <div className="flex items-center gap-2.5">
            <span style={{ color: accent }}>{icon}</span>
            <h2 className="text-base font-semibold">{title}</h2>
          </div>
          <IconButton label="Close" onClick={close}>
            <X className="size-4" />
          </IconButton>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>
  )
}

/** A module opened in place, floating over the wallpaper. */
export function RoomModuleOverlay({ module }: { module: ModuleManifest }) {
  return (
    <OverlayFrame title={module.name} icon={<module.icon className="size-5" />} accent={module.accentColor}>
      <module.View />
    </OverlayFrame>
  )
}

/** The widget dashboard as an overlay; widgets open their module overlay. */
export function RoomDashboardOverlay() {
  const navigate = useNavigate()
  const widgets = registry.getWidgets()
  return (
    <OverlayFrame
      title="Dashboard"
      icon={<span className="text-lg leading-none">✦</span>}
      accent="var(--color-ideas)"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {widgets.map(({ module, widget }) => (
          <WidgetShell
            key={module.id}
            title={widget.title}
            icon={module.icon}
            accent={module.accentColor}
            onOpen={() => navigate(`/room/${module.basePath}`)}
          >
            <widget.Component />
          </WidgetShell>
        ))}
      </div>
    </OverlayFrame>
  )
}
