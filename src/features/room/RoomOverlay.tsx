import { Maximize2, Minimize2, Plus, Settings as SettingsIcon, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { registry } from '@/core/registry/registry'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useThemeStore } from '@/core/theme/themeStore'
import { useWeOverrides } from '@/core/we/weOverrides'
import { Button, ErrorBoundary, IconButton, SearchInput, WidgetShell } from '@/design/components'
import { comboAria, comboText, useEscapeLayer } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { GlobalSearchResults } from '@/features/search/GlobalSearchResults'
import { useSearchFocusRequest } from '@/features/search/searchFocus'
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
  const applied = useThemeStore((state) => state.applied)
  const theme = getOverlayTheme(targetId, applied)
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
        ref={panelRef}
        tabIndex={-1}
        className={
          expanded
            ? 'room-overlay-panel absolute inset-0 flex flex-col border-line bg-canvas text-ink shadow-lift outline-none'
            : 'room-overlay-panel absolute top-0 right-0 bottom-0 flex w-[min(600px,94vw)] flex-col rounded-l-2xl border-l border-line bg-canvas text-ink shadow-lift outline-none'
        }
        style={{ transformOrigin, ...theme.panel }}
        role="dialog"
        aria-label={title}
      >
        <header
          className={`flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3 text-ink ${expanded ? '' : 'rounded-tl-2xl'}`}
          style={{ borderTopColor: accent, borderTopWidth: 3, ...theme.header }}
        >
          <div className="flex items-center gap-2.5">
            <span style={{ color: accent }}>{icon}</span>
            <h2 className="text-base font-semibold">{title}</h2>
          </div>
          <div className="flex items-center gap-1">
            <IconButton
              label={expanded ? 'Exit full screen' : 'Full screen'}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </IconButton>
            <IconButton label="Close" onClick={close}>
              <X className="size-4" />
            </IconButton>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto" style={theme.body}>
          {/* Full screen reads like simple mode: a centered column, not
              a 600px layout stretched across the monitor. */}
          <div className={expanded ? 'mx-auto max-w-4xl p-5 md:p-8' : 'p-5'}>
            <ErrorBoundary label={title}>{children}</ErrorBoundary>
          </div>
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
      <SettingsView embedded />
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

/**
 * The widget dashboard as an overlay; widgets open their module overlay.
 * Same powers as the simple-mode home: global search and quick add.
 */
export function RoomDashboardOverlay() {
  const navigate = useNavigate()
  const weHidden = useWeOverrides((state) => state.hiddenModules)
  const appHidden = useModuleVisibility((state) => state.hiddenModules)
  const widgets = registry
    .getWidgets()
    .filter(({ module }) => !weHidden.includes(module.id) && !appHidden.includes(module.id))
  const [query, setQuery] = useState('')
  const showQuickAdd = useQuickAdd((state) => state.show)
  // Each quick add refreshes the widgets in place so counts reflect it.
  const added = useQuickAdd((state) => state.added)
  const searchRef = useRef<HTMLInputElement>(null)
  useSearchFocusRequest(searchRef)
  return (
    <OverlayFrame
      targetId={DASHBOARD_TARGET}
      title="Dashboard"
      icon={<span className="text-lg leading-none">✦</span>}
      accent="var(--color-ideas)"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <SearchInput
            ref={searchRef}
            placeholder={`Search everything — ${comboText('mod+k')}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="flex-1"
          />
          <Button onClick={showQuickAdd} aria-keyshortcuts={comboAria('n')} className="shrink-0">
            <Plus className="size-4" /> Quick add
          </Button>
        </div>
        <GlobalSearchResults query={query} pathPrefix="/room" onNavigate={() => setQuery('')} />
        <WidgetRefreshProvider value={added}>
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
        </WidgetRefreshProvider>
      </div>
    </OverlayFrame>
  )
}
