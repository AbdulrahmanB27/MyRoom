import { Armchair, House, Plus, Search, Settings } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { useRuntime } from '@/core/runtime/RuntimeProvider'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { cn } from '@/design/cn'
import { ErrorBoundary, Kbd, KbdCombo } from '@/design/components'
import { comboAria, comboText, useEscapeLayer } from '@/design/keyboard'
import { ShortcutSheetHost } from '@/features/keyboard/ShortcutSheet'
import { useHubShortcuts } from '@/features/keyboard/useHubShortcuts'
import { QuickAddHost } from '@/features/quickadd/QuickAddHost'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { searchFocusState } from '@/features/search/searchFocus'

// A finger's height on a touch screen; the look stays the same.
const navItemClass = cn(
  'group flex shrink-0 items-center gap-2.5 rounded-control px-3 py-2 text-sm transition-colors duration-150',
  'pointer-coarse:min-h-11',
)
const idleClass = 'text-ink-soft hover:bg-surface-2/60 hover:text-ink'

function navLinkClass({ isActive }: { isActive: boolean }) {
  return cn(navItemClass, isActive ? 'bg-surface-2 font-medium text-ink' : idleClass)
}

/** Whether a sideways-scrolling rail has more beyond its right edge. */
function hasMore(rail: HTMLElement | null): boolean {
  return !!rail && rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 1
}

/**
 * The phone rail: the current page's link scrolled to the middle on every
 * route (it may sit far off to the right), and whether to fade the right
 * edge — there is more to scroll to. On desktop the rail is the sidebar and
 * nothing scrolls sideways, so both are no-ops there.
 */
function useRail(pathname: string) {
  const railRef = useRef<HTMLElement>(null)
  const [more, setMore] = useState(false)

  // The rail's own scroll only — scrollIntoView could scroll the page as well.
  useLayoutEffect(() => {
    const rail = railRef.current
    const link = rail?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!rail || !link || rail.scrollWidth <= rail.clientWidth) return
    const railBox = rail.getBoundingClientRect()
    const linkBox = link.getBoundingClientRect()
    rail.scrollLeft += linkBox.left - railBox.left - (railBox.width - linkBox.width) / 2
    setMore(hasMore(rail))
  }, [pathname])

  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const update = () => setMore(hasMore(rail))
    const observer = new ResizeObserver(update)
    observer.observe(rail)
    rail.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      rail.removeEventListener('scroll', update)
    }
  }, [])

  return { railRef, more }
}

/**
 * Simple mode — the fastest working view. Sidebar of modules on desktop,
 * with search and quick add at its top; a horizontal rail and a floating
 * Quick add button on a phone; module content in the outlet.
 */
export function SimpleShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const { flags } = useRuntime()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const showQuickAdd = useQuickAdd((state) => state.show)
  const modules = registry
    .getAll()
    .filter((module) => module.supportsHub && !hidden.includes(module.id))
  // Keyed per section so an error in one module clears when you leave it.
  const section = location.pathname.split('/')[2] ?? 'home'
  // The room is desktop-only; small screens stay in simple mode.
  const offersRoom = flags.room && window.matchMedia('(min-width: 768px)').matches
  const { railRef, more } = useRail(location.pathname)

  useHubShortcuts({
    prefix: '/simple',
    modules,
    home: { path: '/simple', label: 'Home' },
    switchTo: offersRoom ? { path: '/room', label: 'Switch to the room' } : undefined,
  })
  // Escape from any module or Settings lands on Home (a module's own views step back first).
  useEscapeLayer(section !== 'home' && section !== '', () => navigate('/simple'), { level: 'shell' })

  function searchEverything() {
    navigate('/simple', { state: searchFocusState(), replace: location.pathname === '/simple' })
  }

  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside
        ref={railRef}
        className={cn(
          'scrollbar-none flex shrink-0 flex-row items-center gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-2',
          'md:w-56 md:flex-col md:items-stretch md:border-r md:border-b-0 md:px-3 md:py-4',
          // A cut-off rail reads as "more this way" while there is more.
          more && 'max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-3rem),transparent)]',
        )}
      >
        {/* On a phone every pixel of the rail is for getting somewhere. */}
        <div className="mb-4 hidden px-3 md:block">
          <span className="font-display text-lg font-semibold tracking-tight">MyRoom</span>
        </div>
        {/* Find and capture, from any page — on a phone, Quick add floats and search is on Home. */}
        <div className="mb-3 hidden flex-col gap-1 md:flex">
          <button
            type="button"
            onClick={searchEverything}
            aria-keyshortcuts={comboAria('mod+k')}
            className={cn(navItemClass, idleClass)}
          >
            <Search className="size-4" />
            <span className="whitespace-nowrap">Search</span>
            <span aria-hidden="true" className="ml-auto">
              <KbdCombo combo="mod+k" />
            </span>
          </button>
          <button
            type="button"
            onClick={() => showQuickAdd()}
            aria-keyshortcuts={comboAria('n')}
            className={cn(navItemClass, idleClass)}
          >
            <Plus className="size-4" />
            <span className="whitespace-nowrap">Quick add</span>
            <span aria-hidden="true" className="ml-auto">
              <Kbd>N</Kbd>
            </span>
          </button>
        </div>
        <nav className="flex flex-row gap-1 md:flex-col">
          <NavLink to="/simple" end className={navLinkClass} aria-keyshortcuts={comboAria('0')}>
            <House className="size-4" />
            <span className="whitespace-nowrap">Home</span>
          </NavLink>
          {modules.map((module, index) => (
            <NavLink
              key={module.id}
              to={`/simple/${module.basePath}`}
              className={navLinkClass}
              aria-keyshortcuts={index < 9 ? comboAria(String(index + 1)) : undefined}
            >
              <module.icon className="size-4" style={{ color: module.accentColor }} />
              <span className="whitespace-nowrap">{module.name}</span>
              {index < 9 && (
                // Its number key, shown quietly on hover — aria-keyshortcuts already says it, so the
                // cap stays out of the link's name.
                <span aria-hidden="true" className="contents">
                  <Kbd
                    className={cn(
                      'ml-auto hidden opacity-0 transition-opacity duration-150 md:inline-flex',
                      'group-hover:opacity-100 group-focus-visible:opacity-100',
                    )}
                  >
                    {index + 1}
                  </Kbd>
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1 md:mt-auto md:ml-0 md:flex-col md:items-stretch">
          {flags.room && (
            // The room is desktop-only; small screens stay in simple mode.
            <button
              type="button"
              onClick={() => navigate('/room')}
              aria-keyshortcuts={comboAria('m')}
              data-tip={`Back to the room · ${comboText('m')}`}
              data-tip-side="top"
              className={cn(navItemClass, idleClass, 'max-md:hidden')}
            >
              <Armchair className="size-4" />
              <span className="whitespace-nowrap">Room</span>
            </button>
          )}
          <NavLink to="/simple/settings" className={navLinkClass} aria-keyshortcuts={comboAria(',')}>
            <Settings className="size-4" />
            <span className="whitespace-nowrap">Settings</span>
          </NavLink>
        </div>
      </aside>
      {/* Clipped sideways as a backstop: nothing inside may widen a phone's page. */}
      <main className="min-w-0 flex-1 overflow-x-clip overflow-y-auto">
        {/* Room at the bottom on a phone for the floating Quick add button. */}
        <div className="mx-auto max-w-4xl px-5 pt-5 pb-24 md:p-8">
          <ErrorBoundary key={section} label="This view">
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
      <button
        type="button"
        aria-label="Quick add"
        onClick={() => showQuickAdd()}
        className={cn(
          'fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex size-14 items-center justify-center',
          'rounded-full bg-ink text-canvas shadow-lift transition-opacity duration-150 active:opacity-90 md:hidden',
        )}
      >
        <Plus className="size-6" />
      </button>
      <QuickAddHost />
      <ShortcutSheetHost wallpaperNote />
    </div>
  )
}
