import { LayoutGrid, Maximize2, Minimize2, Plus, Settings as SettingsIcon, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { StorageScope, useStorage } from '@/core/runtime/RuntimeProvider'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { announcingStorage } from '@/core/storage/changeFeed'
import { useThemeStore } from '@/core/theme/themeStore'
import { cn } from '@/design/cn'
import { Button, ErrorBoundary, IconButton } from '@/design/components'
import { comboAria, useEscapeLayer } from '@/design/keyboard'
import { SectionColumnContext, type SectionColumn } from '@/design/sectionColumn'
import { HubDashboard } from '@/features/dashboard/HubDashboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { SettingsView } from '@/features/settings/SettingsView'
import { getOverlayTheme, hasMaterial } from './overlayThemes'
import { DASHBOARD_TARGET } from './roomConfig'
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
}

/** What a full-screen overlay shows: its main content, and any columns standing beside it (keyed). */
interface FrameColumns {
  main: ReactNode
  beside: { key: string; node: ReactNode }[]
}

/** Full screen, a column of a module's sections is about this wide at least (docs/MODULE_CONTRACT.md → E3). */
const COLUMN_MIN = 420
/** The full-screen body's own side padding round its columns (md:px-4). */
const COLUMNS_INSET = 32
/** One of those columns: an equal share, simple mode's width at most, scrolling on its own. */
const COLUMN = 'min-w-0 max-w-4xl flex-1 overflow-y-auto px-3 py-5 md:px-4 md:py-8'

function OverlayFrame({ targetId, title, icon, accent, glass = false, wide = false, children }: {
  targetId: string
  title: string
  icon: ReactNode
  /** The module's colour, for its icon on a plain or glass header (a material's header draws it in its own ink). */
  accent: string
  glass?: boolean
  /** A wider panel, and a wider column at full screen: the dashboard's. */
  wide?: boolean
  /** The content — or, for columns at full screen, a function of the body's width there (null in the panel). */
  children: ReactNode | ((fullWidth: number | null) => FrameColumns)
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
  const bodyRef = useRef<HTMLDivElement>(null)
  useEscapeLayer(true, close, { level: 'shell' })

  // Full screen, the body's width decides how many columns stand in it: measured
  // before paint (going full screen never flashes one column first) and as the window changes.
  const [fullWidth, setFullWidth] = useState<number | null>(null)
  const columned = typeof children === 'function'
  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!expanded || !columned || !body) {
      setFullWidth(null)
      return
    }
    const measure = () => setFullWidth(body.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(body)
    return () => observer.disconnect()
  }, [expanded, columned])
  const content: FrameColumns =
    typeof children === 'function' ? children(expanded ? fullWidth : null) : { main: children, beside: [] }
  const columns = content.beside.length > 0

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
        <div
          ref={bodyRef}
          className={cn(
            'room-overlay-body min-h-0 flex-1',
            columns ? 'flex justify-center overflow-hidden md:px-4' : 'overflow-y-auto',
          )}
          style={theme.body}
        >
          {/* Full screen reads like simple mode: a centered column (Home's
              wider one for the dashboard), not a panel's layout stretched
              across the monitor — or, where the module names sections that
              stand together and they fit, those sections side by side, each
              scrolling on its own. The main column stays first (and mounted)
              either way, so Tab goes through the columns in order. */}
          <div
            className={
              columns ? COLUMN : expanded ? cn('mx-auto p-5 md:p-8', wide ? 'max-w-7xl' : 'max-w-4xl') : 'p-5'
            }
          >
            <ErrorBoundary label={title}>{content.main}</ErrorBoundary>
          </div>
          {content.beside.map(({ key, node }) => (
            <div key={key} className={cn(COLUMN, 'border-l border-line')}>
              <ErrorBoundary label={title}>{node}</ErrorBoundary>
            </div>
          ))}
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

const SIDE: SectionColumn = { side: true, beside: [] }

/**
 * A module opened in place, floating over the wallpaper. Full screen, the
 * sections it names as `wideSections` stand side by side as far as they
 * fit (docs/NAVIGATION_MODEL.md → "A module's overlay"): the routed
 * section is the main column, first, and the others stand beside it —
 * each the module's own View at that section's path, so a link in any of
 * them still moves the real address: an item opened from a column shows
 * in the main one, and the columns beside keep their sections.
 */
export function RoomModuleOverlay({ module, glass }: RoomOverlayProps & { module: ModuleManifest }) {
  const wide = module.wideSections
  const base = useModuleBasePath(module.basePath)
  // Each column is its own copy of the module's views, re-reading after its
  // own writes only: while one stands beside the main column, every column's
  // writes are announced on the change feed, which their reads follow — a
  // task moved from Today shows up in Later beside it. One storage for all,
  // with or without columns, so going full screen and back re-reads nothing.
  const storage = useStorage()
  const standing = useRef(0)
  const columnStorage = useMemo(() => announcingStorage(storage, () => standing.current > 0), [storage])
  const { pathname } = useLocation()
  const section = pathname.slice(base.length).split('/').filter(Boolean)[0] ?? ''
  // The main column's last wide section, kept while it shows something else
  // (an item, another tab), so what stands beside it stays put meanwhile.
  // (One module's is no other's: switching modules keeps this mounted.)
  const [kept, setKept] = useState(wide?.[0] ?? '')
  if (wide?.includes(section) && section !== kept) setKept(section)
  const primary = wide?.includes(section) ? section : wide?.includes(kept) ? kept : (wide?.[0] ?? '')

  function columns(fullWidth: number | null): FrameColumns {
    const fit = fullWidth === null ? 0 : Math.floor((fullWidth - COLUMNS_INSET) / COLUMN_MIN)
    const beside = fit >= 2 && wide ? wide.filter((path) => path !== primary).slice(0, fit - 1) : []
    const ids = module.navItems.filter((item) => beside.includes(item.path)).map((item) => item.id)
    return {
      main: (
        <StorageScope storage={columnStorage}>
          <SectionColumnContext.Provider value={beside.length > 0 ? { side: false, beside: ids } : null}>
            <module.View />
          </SectionColumnContext.Provider>
        </StorageScope>
      ),
      beside: beside.map((path) => ({
        key: path,
        node: <SideSection module={module} base={base} path={path} storage={columnStorage} standing={standing} />,
      })),
    }
  }

  return (
    <OverlayFrame
      targetId={module.id}
      title={module.name}
      icon={<module.icon className="size-5" />}
      accent={module.accentColor}
      glass={glass}
    >
      {wide ? columns : <module.View />}
    </OverlayFrame>
  )
}

/**
 * A section standing beside the main column: the module's View with the
 * address overridden to that section's — its home with HOME_STATE, so
 * "Opens on" never redirects it (and the real address with it). Counted in
 * `standing` while it stands, so the columns' `storage` announces their writes.
 */
function SideSection({ module, base, path, storage, standing }: {
  module: ModuleManifest
  base: string
  path: string
  storage: StorageInterface
  standing: RefObject<number>
}) {
  const location = useMemo(
    () => (path ? { pathname: `${base}/${path}` } : { pathname: base, state: HOME_STATE }),
    [base, path],
  )
  useLayoutEffect(() => {
    standing.current += 1
    return () => {
      standing.current -= 1
    }
  }, [standing])
  return (
    <StorageScope storage={storage}>
      <SectionColumnContext.Provider value={SIDE}>
        <Routes location={location}>
          <Route path="*" element={<module.View />} />
        </Routes>
      </SectionColumnContext.Provider>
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
export function RoomDashboardOverlay({ glass }: RoomOverlayProps) {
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
