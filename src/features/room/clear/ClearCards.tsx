import { LayoutGrid } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { dateKey } from '@/core/utils/dates'
import { ErrorBoundary, WidgetShell } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria, comboText } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { ClockFace } from '../RoomClock'
import { DASHBOARD_TARGET, type CardsSide } from '../roomConfig'
import { useMinuteNow } from '../useMinuteNow'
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

export interface ClearCardsProps {
  side: CardsSide
  /** The shown modules, in digit order. */
  modules: ModuleManifest[]
  glows: Record<string, string>
  showClock: boolean
  onOpen?: (target: string, element: HTMLElement) => void
}

/**
 * Live widget cards, like desktop widgets: the clock card, then each shown
 * module's own widget (from its manifest — the hub never reaches into a
 * module) on glass, stacked down one side and wrapping inward when the
 * screen runs out. A broken widget costs its card, never the wallpaper.
 */
export function ClearCards({ side, modules, glows, showClock, onOpen }: ClearCardsProps) {
  const refreshKey = useRefreshKey()
  return (
    <nav
      aria-label="Modules"
      data-desktop=""
      className={cn(
        'absolute inset-4 flex flex-col content-start gap-3',
        // Right: a second column grows leftward, and the first starts under the room's controls.
        side === 'right' ? 'flex-wrap-reverse items-end pt-11' : 'flex-wrap items-start',
      )}
    >
      <button
        type="button"
        aria-label="Open the dashboard"
        aria-keyshortcuts={comboAria('0')}
        data-tip={`Dashboard · ${comboText('0')}`}
        onClick={(event) => onOpen?.(DASHBOARD_TARGET, event.currentTarget)}
        className={cn(
          // Glass draws the keyboard focus ring itself, two-tone so it reads on any photo.
          'glass flex w-[272px] shrink-0 items-center justify-center rounded-panel transition-shadow duration-150',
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
      <WidgetRefreshProvider value={refreshKey}>
        {modules.map((module) => (
          <div key={module.id} className="w-[272px] shrink-0">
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
          </div>
        ))}
      </WidgetRefreshProvider>
    </nav>
  )
}
