import { LayoutGrid, Maximize2, Minimize2, Plus, Settings as SettingsIcon, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { FullViewContext, type FullViewSlot } from '@/core/runtime/fullView'
import { StorageScope, useStorage } from '@/core/runtime/RuntimeProvider'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { announcingStorage } from '@/core/storage/changeFeed'
import { useThemeStore } from '@/core/theme/themeStore'
import { cn } from '@/design/cn'
import { Button, ErrorBoundary, IconButton } from '@/design/components'
import { comboAria, useEscapeLayer } from '@/design/keyboard'
import { HubDashboard } from '@/features/dashboard/HubDashboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { SettingsView } from '@/features/settings/SettingsView'
import type { FaceMaterial } from './faces'
import './roomMaterials.css'
import { getOverlayTheme, hasMaterial } from './overlayThemes'
import { DASHBOARD_TARGET } from './roomConfig'
import { useRoomScene } from './roomScene'
import type { ModuleManifest, StorageInterface } from '@/core/types'
import type { ReactNode, RefObject } from 'react'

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
  surface?: FaceMaterial
}

/** What a module's overlay shows: its content, and whether that is a canvas the screen's width (its full view). */
interface FrameContent {
  content: ReactNode
  canvas: boolean
}

function OverlayFrame({ targetId, title, icon, accent, glass = false, surface, wide = false, onExpand, children }: {
  targetId: string
  title: string
  icon: ReactNode
  /** The module's colour, for its icon on a plain or glass header (a material's header draws it in its own ink). */
  accent: string
  glass?: boolean
  surface?: FaceMaterial
  /** A wider panel, and a wider column at full screen: the dashboard's. */
  wide?: boolean
  /** Called on going full screen: a module moves to its full view there. */
  onExpand?: () => void
  /** The content — or a function of the body's width at full screen (null in the panel) that may make it a canvas. */
  children: ReactNode | ((fullWidth: number | null) => FrameContent)
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const applied = useThemeStore((state) => state.applied)
  const theme = getOverlayTheme(targetId, applied, glass || !!surface)
  const material = hasMaterial(theme)
  const close = () => navigate('/room')
  // Full screen for deep sessions in a module; panel for a quick glance.
  const [expanded, setExpanded] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  useEscapeLayer(true, close, { level: 'shell' })

  // At full screen an opaque panel hides the whole room: a 3D room stops drawing under it (roomScene.ts).
  const setCovered = useRoomScene((state) => state.setCovered)
  useEffect(() => {
    setCovered(expanded && !glass)
    return () => setCovered(false)
  }, [expanded, glass, setCovered])

  // In a 3D room a module opens on its object's face — the calendar's page, the monitor's screen —
  // where the camera comes to a stop in front of it: the scene says where that is, and lays the panel
  // on the face while the camera is on its way (scene3d/RoomScene). No such face, the usual panel.
  const face = useRoomScene((state) => (glass ? undefined : state.panels[targetId]))
  const onFace = face !== undefined && !expanded
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    if (onFace) useRoomScene.getState().place?.()
    else {
      // The scene's hand on it, let go: full screen and the edge panel lie flat.
      panel.style.transform = ''
      panel.style.visibility = ''
    }
  }, [onFace, targetId, face])

  // Full screen — and on a face, which can be as wide — the body's width decides whether a module's
  // full view fits: measured before paint (it never flashes the single view first) and as the window changes.
  const [fullWidth, setFullWidth] = useState<number | null>(null)
  const measured = typeof children === 'function'
  const roomy = expanded || onFace
  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!roomy || !measured || !body) {
      setFullWidth(null)
      return
    }
    const measure = () => setFullWidth(body.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(body)
    return () => observer.disconnect()
  }, [roomy, measured])
  const { content, canvas }: FrameContent =
    typeof children === 'function' ? children(roomy ? fullWidth : null) : { content: children, canvas: false }

  // Focus moves into the panel (unless something in it took it) so Tab
  // starts here — the room behind is inert while the overlay is open.
  // Per target: switching modules keeps this frame mounted.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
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
      {/* On a face the room stays lit round the panel — it is where you are — and only its far corners dim.
          A click on another module's object that is in view goes to it; anywhere else, back to the room. */}
      <div
        className={cn('room-overlay-backdrop absolute inset-0', onFace ? 'room-face-backdrop' : 'bg-black/30')}
        onClick={(event) => {
          const other = onFace ? useRoomScene.getState().faceAt?.(event.clientX, event.clientY) : null
          if (!other || other === targetId) close()
          else navigate('/room', { state: { roomPreview: other, fromPanel: true } })
        }}
      />
      <aside
        ref={panelRef}
        tabIndex={-1}
        data-paper={theme.paper ? '' : undefined}
        data-room-panel={onFace ? targetId : undefined}
        data-face-ink={surface?.ink}
        data-face-hour={surface?.phase}
        data-face-custom={surface?.custom ? '' : undefined}
        className={cn(
          'room-overlay-panel absolute flex flex-col text-ink outline-none',
          // On a face the camera's own journey is the way in: no growing out of the hotspot as well.
          onFace && 'room-face-panel overflow-hidden',
          expanded
            ? 'inset-0'
            : !onFace &&
                cn(
                  'top-0 right-0 bottom-0 rounded-l-2xl',
                  wide ? 'w-[min(max(1000px,50vw),94vw)]' : 'w-[min(max(600px,34vw),94vw)]',
                ),
          // Clear mode: the same glass as the dock, tiles and cards, not a room material over the picture.
          glass
            ? 'room-overlay-glass glass'
            : cn('bg-canvas', onFace ? 'shadow-soft' : 'shadow-lift', expanded ? 'border-line' : !onFace && 'border-l border-line'),
        )}
        style={{
          transformOrigin: onFace ? '0 0' : transformOrigin,
          ...(onFace ? { left: face.left, top: face.top, width: face.width, height: face.height } : undefined),
          ...theme.panel,
          ...theme.paper,
        }}
        role="dialog"
        aria-label={title}
      >
        <header
          className={cn(
            'flex items-center justify-between gap-3 border-b border-line px-5 py-3 text-ink',
            // On glass the bar is the panel's own glass, ruled off by its line.
            !glass && 'bg-surface',
            !expanded && !onFace && 'rounded-tl-2xl',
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
              onClick={() => {
                if (!expanded) onExpand?.()
                setExpanded(!expanded)
              }}
            >
              {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </IconButton>
            <IconButton label="Close" tipAlign="end" onClick={close}>
              <X className="size-4" />
            </IconButton>
          </div>
        </header>
        <div ref={bodyRef} className="room-overlay-body min-h-0 flex-1 overflow-y-auto overscroll-y-none" style={theme.body}>
          {/* Full screen reads like simple mode: a centered column (Home's
              wider one for the dashboard), not a panel's layout stretched
              across the monitor — except a module's full view, its own
              dashboard, which takes the screen as one canvas. */}
          <div
            className={
              canvas
                ? 'mx-auto w-full max-w-[105rem] px-5 py-5 md:px-8 md:py-6'
                : roomy
                  ? cn('mx-auto p-5', expanded && 'md:p-8', wide ? 'max-w-7xl' : 'max-w-4xl')
                  : 'p-5'
            }
          >
            <ErrorBoundary label={title}>{content}</ErrorBoundary>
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

/** A full view's width at the least, unless its manifest says otherwise (docs/MODULE_CONTRACT.md → "Full view"). */
const FULL_VIEW_MIN = 1100

/**
 * A module opened in place, floating over the wallpaper — or, in a 3D
 * room, lying on its object's face. Full screen and wide enough, a module
 * with a full view (its manifest's `fullView`) shows that at its home —
 * its own dashboard, on a canvas the screen's width — with its tabs above
 * it led by Overview, and going full screen opens it
 * (docs/NAVIGATION_MODEL.md → "A module's overlay"); a face as wide (the
 * cork board) shows it too. Its sections and items show as they do
 * anywhere; going back to its home returns to the full view.
 */
export function RoomModuleOverlay({ module, glass, surface }: RoomOverlayProps & { module: ModuleManifest }) {
  const navigate = useNavigate()
  const base = useModuleBasePath(module.basePath)
  const { pathname } = useLocation()
  const segments = pathname.slice(base.length).split('/').filter(Boolean)
  const atHome = segments.length === 0
  // A section (a tab), not an item: the first segment is one of the module's navItems paths.
  const atSection = atHome || module.navItems.some((item) => item.path !== '' && item.path === segments[0])
  // One storage either way, so going full screen and back re-reads nothing; it announces only while the
  // full view is on screen (FullViewScope).
  const storage = useStorage()
  const onFullView = useRef(false)
  const scoped = useMemo(() => announcingStorage(storage, () => onFullView.current), [storage])
  const fullView = module.fullView
  const minWidth = fullView?.minWidth ?? FULL_VIEW_MIN
  const slot = useMemo<FullViewSlot | null>(
    () =>
      fullView
        ? {
            Component: fullView.Component,
            active: atHome,
            open: () => navigate(base),
            replaces: module.navItems.filter((item) => item.path === '').map((item) => item.id),
          }
        : null,
    [fullView, atHome, navigate, base, module.navItems],
  )

  function frame(fullWidth: number | null): FrameContent {
    const shown = fullWidth !== null && fullWidth >= minWidth ? slot : null
    return {
      content: (
        <FullViewScope slot={shown} storage={scoped} showing={onFullView}>
          <module.View />
        </FullViewScope>
      ),
      // Its sections share the full view's canvas, so the tabs above stay put going between them.
      canvas: Boolean(shown) && atSection,
    }
  }

  return (
    <OverlayFrame
      targetId={module.id}
      title={module.name}
      icon={<module.icon className="size-5" />}
      accent={module.accentColor}
      glass={glass}
      surface={surface}
      // Full screen opens on the full view — from any of the module's sections; an open item stays.
      onExpand={() => {
        if (fullView && atSection && !atHome && window.innerWidth >= minWidth) navigate(base)
      }}
    >
      {fullView ? frame : <module.View />}
    </OverlayFrame>
  )
}

/**
 * A module's View with its full view standing in for its home (`slot`), or
 * not (null) — the same tree either way, so nothing remounts as the width
 * crosses the line. A full view reads several of the module's lists at once,
 * each its own copy; while it is on screen (`showing`) every write made
 * through `storage` is announced on the change feed, which the lists follow,
 * so a task ticked on Today leaves the counts beside it at once.
 */
function FullViewScope({ slot, storage, showing, children }: {
  slot: FullViewSlot | null
  storage: StorageInterface
  showing: RefObject<boolean>
  children: ReactNode
}) {
  useLayoutEffect(() => {
    showing.current = Boolean(slot?.active)
  })
  return (
    <StorageScope storage={storage}>
      <FullViewContext.Provider value={slot}>{children}</FullViewContext.Provider>
    </StorageScope>
  )
}

/**
 * The hub's dashboard (src/features/dashboard — simple mode's Home) as an
 * overlay, in a wider panel: the key numbers, the modules' insights and
 * their widgets, laid out for the panel's width, with search and Quick
 * add. A key number, an insight or a widget opens its module's overlay,
 * growing out of what was clicked.
 */
export function RoomDashboardOverlay({ glass, surface }: RoomOverlayProps) {
  const navigate = useNavigate()
  const appHidden = useModuleVisibility((state) => state.hiddenModules)
  const shown = (module: ModuleManifest) => !appHidden.includes(module.id)
  const showQuickAdd = useQuickAdd((state) => state.show)
  return (
    <OverlayFrame
      targetId={DASHBOARD_TARGET}
      title="Dashboard"
      icon={<LayoutGrid className="size-5" />}
      accent="var(--color-ideas)"
      glass={glass}
      surface={surface}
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
