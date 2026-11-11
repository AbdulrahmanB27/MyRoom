import { LayoutGrid, Maximize2, Minimize2, Plus, Settings as SettingsIcon, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useThemeStore } from '@/core/theme/themeStore'
import { useWeOverrides } from '@/core/we/weOverrides'
import { cn } from '@/design/cn'
import { Button, ErrorBoundary, IconButton } from '@/design/components'
import { comboAria, useEscapeLayer } from '@/design/keyboard'
import { HubDashboard } from '@/features/dashboard/HubDashboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { SettingsView } from '@/features/settings/SettingsView'
import { getOverlayTheme, hasMaterial } from './overlayThemes'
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

/**
 * The panel's width: 600px, growing with a big screen past about 1760px
 * (a third of it), never wider than the window. The dashboard's is `wide`:
 * 1000px — its six key numbers in one row, its insights beside a rail of
 * widgets — growing past 2000px (half of it). Mirrored by the panel's
 * width classes below — the grow-from-hotspot origin is worked out from it.
 */
function panelWidth(wide: boolean): number {
  const screen = window.innerWidth
  return Math.min(wide ? Math.max(1000, screen * 0.5) : Math.max(600, screen * 0.34), screen * 0.94)
}

/** The overlays' common props: `glass` in clear mode, where no room object has a material to open onto. */
export interface RoomOverlayProps {
  glass?: boolean
}

function OverlayFrame({ targetId, title, icon, accent, glass = false, wide = false, children }: {
  targetId: string
  title: string
  icon: ReactNode
  /** The module's colour, for its icon on a plain or glass header (a material's header draws it in its own ink). */
  accent: string
  glass?: boolean
  /** A wider panel, and a wider column at full screen: the dashboard's. */
  wide?: boolean
  children: ReactNode
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const applied = useThemeStore((state) => state.applied)
  const theme = getOverlayTheme(targetId, applied, glass)
  const material = hasMaterial(theme)
  const close = () => navigate('/room')
  // Full screen for deep sessions in a module; panel for a quick glance.
  const [expanded, setExpanded] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  useEscapeLayer(true, close, { level: 'shell' })

  // Focus moves into the panel (unless something in it took it) so Tab
  // starts here — the room behind is inert while the overlay is open.
  // Per target: switching modules keeps this frame mounted.
  useEffect(() => {
    const panel = panelRef.current
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true })
  }, [targetId])

  // Grow out of the hotspot that was clicked; fall back to a right-edge
  // origin for deep links. Computed once per mount.
  const transformOrigin = useMemo(() => {
    const origin = (location.state as { origin?: OverlayOrigin } | null)?.origin
    const width = panelWidth(wide)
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
        ref={panelRef}
        tabIndex={-1}
        data-paper={theme.paper ? '' : undefined}
        className={cn(
          'room-overlay-panel absolute flex flex-col text-ink outline-none',
          expanded
            ? 'inset-0'
            : cn(
                'top-0 right-0 bottom-0 rounded-l-2xl',
                wide ? 'w-[min(max(1000px,50vw),94vw)]' : 'w-[min(max(600px,34vw),94vw)]',
              ),
          // Clear mode: the same glass as the dock, tiles and cards, not a room material over the picture.
          glass ? 'room-overlay-glass glass' : cn('bg-canvas shadow-lift', expanded ? 'border-line' : 'border-l border-line'),
        )}
        style={{ transformOrigin, ...theme.panel, ...theme.paper }}
        role="dialog"
        aria-label={title}
      >
        <header
          className={cn(
            'flex items-center justify-between gap-3 border-b border-line px-5 py-3 text-ink',
            // On glass the bar is the panel's own glass, ruled off by its line.
            !glass && 'bg-surface',
            !expanded && 'rounded-tl-2xl',
          )}
          style={theme.header}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {/* On a material's coloured bar the module's own accent would vanish: its ink instead. */}
            <span className={cn('shrink-0', material && 'text-ink-soft')} style={material ? undefined : { color: accent }}>
              {icon}
            </span>
            <h2 className="truncate text-base font-semibold">{title}</h2>
          </div>
          <div className="flex items-center gap-1">
            <IconButton
              label={expanded ? 'Exit full screen' : 'Full screen'}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </IconButton>
            <IconButton label="Close" tipAlign="end" onClick={close}>
              <X className="size-4" />
            </IconButton>
          </div>
        </header>
        <div className="room-overlay-body min-h-0 flex-1 overflow-y-auto" style={theme.body}>
          {/* Full screen reads like simple mode: a centered column (Home's
              wider one for the dashboard), not a panel's layout stretched
              across the monitor. */}
          <div className={expanded ? cn('mx-auto p-5 md:p-8', wide ? 'max-w-7xl' : 'max-w-4xl') : 'p-5'}>
            <ErrorBoundary label={title}>{children}</ErrorBoundary>
          </div>
        </div>
      </aside>
    </div>
  )
}

/** Settings opened over the wallpaper, in the default (untinted) theme. */
export function RoomSettingsOverlay({ glass }: RoomOverlayProps) {
  return (
    <OverlayFrame
      targetId="settings"
      title="Settings"
      icon={<SettingsIcon className="size-5" />}
      accent="var(--color-ink-soft)"
      glass={glass}
    >
      <SettingsView embedded />
    </OverlayFrame>
  )
}

/** A module opened in place, floating over the wallpaper. */
export function RoomModuleOverlay({ module, glass }: RoomOverlayProps & { module: ModuleManifest }) {
  return (
    <OverlayFrame
      targetId={module.id}
      title={module.name}
      icon={<module.icon className="size-5" />}
      accent={module.accentColor}
      glass={glass}
    >
      <module.View />
    </OverlayFrame>
  )
}

/**
 * The hub's dashboard (src/features/dashboard — simple mode's Home) as an
 * overlay, in a wider panel: the key numbers, the modules' insights and
 * their widgets, laid out for the panel's width, with search and Quick
 * add. A key number, an insight or a widget opens its module's overlay,
 * growing out of what was clicked.
 */
export function RoomDashboardOverlay({ glass }: RoomOverlayProps) {
  const navigate = useNavigate()
  const weHidden = useWeOverrides((state) => state.hiddenModules)
  const appHidden = useModuleVisibility((state) => state.hiddenModules)
  const shown = (module: ModuleManifest) => !weHidden.includes(module.id) && !appHidden.includes(module.id)
  const showQuickAdd = useQuickAdd((state) => state.show)
  return (
    <OverlayFrame
      targetId={DASHBOARD_TARGET}
      title="Dashboard"
      icon={<LayoutGrid className="size-5" />}
      accent="var(--color-ideas)"
      glass={glass}
      wide
    >
      <HubDashboard
        pathPrefix="/room"
        shown={shown}
        onOpen={(module, event) =>
          navigate(`/room/${module.basePath}`, { state: { origin: overlayOriginFrom(event.currentTarget) } })
        }
        actions={
          <Button onClick={showQuickAdd} aria-keyshortcuts={comboAria('n')} className="shrink-0">
            <Plus className="size-4" /> Quick add
          </Button>
        }
      />
    </OverlayFrame>
  )
}
