import { Settings as SettingsIcon, X } from 'lucide-react'
import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { IconButton, WidgetShell } from '@/design/components'
import { SettingsView } from '@/features/settings/SettingsView'
import { getOverlayTheme } from './overlayThemes'
import { DASHBOARD_TARGET } from './roomConfig'
import type { ModuleManifest } from '@/core/types'
import type { ReactNode } from 'react'

/** Viewport point an overlay animates out from (the clicked hotspot). */
export interface OverlayOrigin {
  cx: number
  cy: number
}

export function overlayOriginFrom(element: Element): OverlayOrigin {
  const rect = element.getBoundingClientRect()
  return { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 }
}

function OverlayFrame({ targetId, title, icon, accent, children }: {
  targetId: string
  title: string
  icon: ReactNode
  accent: string
  children: ReactNode
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const theme = getOverlayTheme(targetId)
  const close = () => navigate('/room')

  // Grow out of the hotspot that was clicked; fall back to a right-edge
  // origin for deep links. Computed once per mount.
  const transformOrigin = useMemo(() => {
    const origin = (location.state as { origin?: OverlayOrigin } | null)?.origin
    const width = Math.min(600, window.innerWidth * 0.94)
    const left = window.innerWidth - width
    const x = origin ? origin.cx - left : width
    const y = origin ? origin.cy : window.innerHeight / 2
    return `${x}px ${y}px`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="absolute inset-0 z-20">
      <div className="room-overlay-backdrop absolute inset-0 bg-black/30" onClick={close} />
      <aside
        className="room-overlay-panel absolute top-0 right-0 bottom-0 flex w-[min(600px,94vw)] flex-col rounded-l-2xl border-l border-line bg-canvas text-ink shadow-lift"
        style={{ transformOrigin, ...theme.panel }}
        role="dialog"
        aria-label={title}
      >
        <header
          className="flex items-center justify-between gap-3 rounded-tl-2xl border-b border-line bg-surface px-5 py-3 text-ink"
          style={{ borderTopColor: accent, borderTopWidth: 3, ...theme.header }}
        >
          <div className="flex items-center gap-2.5">
            <span style={{ color: accent }}>{icon}</span>
            <h2 className="text-base font-semibold">{title}</h2>
          </div>
          <IconButton label="Close" onClick={close}>
            <X className="size-4" />
          </IconButton>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5" style={theme.body}>
          {children}
        </div>
      </aside>
    </div>
  )
}

/** Settings opened over the wallpaper, in the default (untinted) theme. */
export function RoomSettingsOverlay() {
  return (
    <OverlayFrame
      targetId="settings"
      title="Settings"
      icon={<SettingsIcon className="size-5" />}
      accent="var(--color-ink-soft)"
    >
      <SettingsView />
    </OverlayFrame>
  )
}

/** A module opened in place, floating over the wallpaper. */
export function RoomModuleOverlay({ module }: { module: ModuleManifest }) {
  return (
    <OverlayFrame
      targetId={module.id}
      title={module.name}
      icon={<module.icon className="size-5" />}
      accent={module.accentColor}
    >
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
      targetId={DASHBOARD_TARGET}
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
            onOpen={(event) =>
              navigate(`/room/${module.basePath}`, { state: { origin: overlayOriginFrom(event.currentTarget) } })
            }
          >
            <widget.Component />
          </WidgetShell>
        ))}
      </div>
    </OverlayFrame>
  )
}
