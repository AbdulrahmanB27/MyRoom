import { GripVertical, LayoutGrid } from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router-dom'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { dateKey } from '@/core/utils/dates'
import { ErrorBoundary, WidgetShell } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria, comboText } from '@/design/keyboard'
import { DRAG_THRESHOLD_PX, useDragReorder } from '@/design/useDragReorder'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { ClockFace } from '../RoomClock'
import { DASHBOARD_TARGET, type ClearPoint } from '../roomConfig'
import { useMinuteNow } from '../useMinuteNow'
import { cardOrder, freePoint, nudge, tileTargets, type CardLayout } from './clearLayout'
import type { ModuleManifest } from '@/core/types'

// Bursts (typing in another window, several quick adds) settle into one refresh.
const REFRESH_DEBOUNCE_MS = 1000

/**
 * When the cards should read their numbers again (useWidgetValue, in
 * place — the cards never remount): data written in another window, a
 * quick add here, every return to the room from an overlay (where the
 * data was probably just changed), and midnight (today's counts start over).
 */
function useRefreshKey(): string {
  const { pathname } = useLocation()
  const data = useRemoteChanges((state) => state.data)
  const added = useQuickAdd((state) => state.added)
  const day = dateKey(useMinuteNow())
  const [returns, setReturns] = useState(0)
  const last = useRef(pathname)
  useEffect(() => {
    if (pathname === '/room' && last.current !== '/room') setReturns((count) => count + 1)
    last.current = pathname
  }, [pathname])
  const wanted = `${data}:${added}:${returns}:${day}`
  const [key, setKey] = useState(wanted)
  useEffect(() => {
    const timer = setTimeout(() => setKey(wanted), REFRESH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [wanted])
  return key
}

/**
 * A placed free card: `point` of the way along the spare width and height
 * (see ClearPoint) — the left edge at x% of the area, pulled back by x% of
 * the card itself. Inline, so it beats the drag lift's `position: relative`.
 */
function freeStyle(point: ClearPoint): CSSProperties {
  return {
    position: 'absolute',
    left: `${point.x}%`,
    top: `${point.y}%`,
    transform: `translate(-${point.x}%, -${point.y}%)`,
  }
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export interface ClearCardsProps {
  /** This screen's cards (screenCards): their side, order, free places, and the ones it hides. */
  layout: CardLayout
  /** The shown modules, in digit order. */
  modules: ModuleManifest[]
  glows: Record<string, string>
  showClock: boolean
  onOpen?: (target: string, element: HTMLElement) => void
  /**
   * The room editor: cards never open. Down a side they drag into a new
   * order — the whole card is the handle, the arrow keys move a focused
   * one; in Free they drag anywhere, the arrow keys nudging (Shift for
   * bigger steps).
   */
  edit?: {
    onReorder: (order: string[]) => void
    /** Free: new points for these cards, laid over the rest. */
    onPlace: (points: Record<string, ClearPoint>) => void
  }
}

/**
 * Live widget cards, like desktop widgets: the clock card, then each shown
 * module's own widget (from its manifest — the hub never reaches into a
 * module) on glass, stacked down one side in the user's order and
 * wrapping inward when the screen runs out — or, in Free, each card where
 * it was dragged, the ones never dragged still in the stack. A broken
 * widget costs its card, never the wallpaper.
 */
export function ClearCards({ layout, modules, glows, showClock, onOpen, edit }: ClearCardsProps) {
  const refreshKey = useRefreshKey()
  const free = layout.side === 'free'
  const ids = cardOrder(tileTargets(modules.map((module) => module.id)), layout.order, layout.hidden)
  const reorder = useDragReorder({ ids, onReorder: (order) => edit?.onReorder(order), disabled: !edit || free })
  const navRef = useRef<HTMLElement>(null)
  const grab = useRef<{ id: string; dx: number; dy: number; startX: number; startY: number; moved: boolean } | null>(
    null,
  )
  const [carried, setCarried] = useState<string | null>(null)

  /** Free: the point of every card not placed yet, from where it sits in the stack. */
  function stackedPoints(): Record<string, ClearPoint> {
    const nav = navRef.current
    if (!nav) return {}
    const area = nav.getBoundingClientRect()
    const points: Record<string, ClearPoint> = {}
    for (const element of nav.querySelectorAll<HTMLElement>('[data-card]')) {
      const id = element.dataset.card
      if (id && !layout.points[id]) points[id] = freePoint(element.getBoundingClientRect(), area)
    }
    return points
  }

  function freeDown(event: ReactPointerEvent<HTMLElement>, id: string) {
    if (event.button !== 0) return
    const card = event.currentTarget.getBoundingClientRect()
    grab.current = {
      id,
      dx: event.clientX - card.left,
      dy: event.clientY - card.top,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function freeMove(event: ReactPointerEvent<HTMLElement>) {
    const current = grab.current
    const area = navRef.current?.getBoundingClientRect()
    if (!edit || !current || !area) return
    // The first move also places every card still in the stack just where
    // it is, so none of them slides up into the gap the carried one leaves.
    let placed: Record<string, ClearPoint> = {}
    if (!current.moved) {
      if (Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < DRAG_THRESHOLD_PX) return
      current.moved = true
      setCarried(current.id)
      placed = stackedPoints()
    }
    const card = event.currentTarget.getBoundingClientRect()
    const at = {
      left: event.clientX - current.dx,
      top: event.clientY - current.dy,
      width: card.width,
      height: card.height,
    }
    edit.onPlace({ ...placed, [current.id]: freePoint(at, area) })
  }

  function freeUp() {
    grab.current = null
    setCarried(null)
  }

  function freeKey(event: KeyboardEvent<HTMLElement>, id: string) {
    const arrow = ARROWS[event.key]
    if (!edit || !arrow) return
    event.preventDefault()
    const step = event.shiftKey ? 5 : 1
    const placed = stackedPoints()
    const from = layout.points[id] ?? placed[id]
    if (from) edit.onPlace({ ...placed, [id]: nudge(from, arrow[0] * step, arrow[1] * step) })
  }

  function handleProps(id: string, name: string): HTMLAttributes<HTMLDivElement> {
    if (!edit) return {}
    const common = { role: 'button', tabIndex: 0 }
    if (!free) return { ...common, 'aria-label': `Move ${name}`, ...reorder.handleProps(id) }
    return {
      ...common,
      'aria-label': `${name} card`,
      'aria-roledescription': 'movable card',
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => freeDown(event, id),
      onPointerMove: freeMove,
      onPointerUp: freeUp,
      onPointerCancel: freeUp,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => freeKey(event, id),
    }
  }

  function card(id: string): { name: string; body: ReactNode } | null {
    if (id === DASHBOARD_TARGET) {
      return {
        name: showClock ? 'Clock' : 'Dashboard',
        body: (
          <button
            type="button"
            aria-label="Open the dashboard"
            aria-keyshortcuts={comboAria('0')}
            data-tip={`Dashboard · ${comboText('0')}`}
            onClick={(event) => onOpen?.(DASHBOARD_TARGET, event.currentTarget)}
            className={cn(
              // Glass draws the keyboard focus ring itself, two-tone so it reads on any photo.
              'glass flex w-full items-center justify-center rounded-panel transition-shadow duration-150',
              'hover:bg-glass-hover hover:shadow-lift',
              showClock ? 'py-5' : 'gap-2 py-3',
            )}
            style={{ borderTopColor: 'var(--color-room-glow)', borderTopWidth: 3 }}
          >
            {showClock ? (
              <ClockFace variant="card" />
            ) : (
              <>
                <LayoutGrid className="size-4" style={{ color: 'var(--color-ideas)' }} />
                <span className="text-sm font-semibold">Dashboard</span>
              </>
            )}
          </button>
        ),
      }
    }
    const module = modules.find((candidate) => candidate.id === id)
    if (!module) return null
    return {
      name: module.name,
      body: (
        <ErrorBoundary label={module.widget.title} resetKey={refreshKey}>
          <WidgetShell
            variant="glass"
            label={`Open ${module.name}`}
            title={module.widget.title}
            icon={module.icon}
            accent={glows[module.id] ?? module.accentColor}
            onOpen={(event) => onOpen?.(module.id, event.currentTarget)}
          >
            <module.widget.Component />
          </WidgetShell>
        </ErrorBoundary>
      ),
    }
  }

  return (
    <nav
      ref={navRef}
      aria-label="Modules"
      // In the editor the whole surface is the room's (cards are dragged there).
      data-desktop={edit ? undefined : ''}
      className={cn(
        'absolute inset-4 flex flex-col content-start gap-3',
        // Right: a second column grows leftward, and the first starts under the room's controls.
        layout.stack === 'right' ? 'flex-wrap-reverse items-end pt-11' : 'flex-wrap items-start',
        edit && 'touch-none select-none',
      )}
    >
      <WidgetRefreshProvider value={refreshKey}>
        {reorder.order.map((id) => {
          const shown = card(id)
          if (!shown) return null
          const point = free ? layout.points[id] : undefined
          const item = reorder.itemProps(id)
          const handle = handleProps(id, shown.name)
          return (
            <div
              key={id}
              ref={item.ref}
              data-card={id}
              data-dragging={item['data-dragging'] ?? (carried === id ? '' : undefined)}
              {...handle}
              className={cn(
                'relative w-[272px] shrink-0 rounded-panel',
                edit && 'cursor-grab focus-visible:outline-2 focus-visible:outline-offset-2',
                edit && 'focus-visible:shadow-[0_0_0_6px_var(--color-glass-hover)] focus-visible:outline-glass-ink',
              )}
              style={{ ...handle.style, ...(point && freeStyle(point)) }}
            >
              {edit ? (
                <>
                  {/* Only the card moves: nothing inside it opens, takes focus or shows a tip. */}
                  <div inert className="pointer-events-none">
                    {shown.body}
                  </div>
                  {!free && (
                    <span
                      data-tip="Drag to reorder"
                      data-tip-align={layout.stack === 'right' ? 'end' : undefined}
                      className="absolute top-2.5 right-2.5 flex size-6 items-center justify-center text-glass-ink-soft"
                    >
                      <GripVertical aria-hidden className="size-4" />
                    </span>
                  )}
                </>
              ) : (
                shown.body
              )}
            </div>
          )
        })}
      </WidgetRefreshProvider>
    </nav>
  )
}
