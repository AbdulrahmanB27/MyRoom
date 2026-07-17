import { Armchair, House, Settings } from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { useRuntime } from '@/core/runtime/RuntimeProvider'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { cn } from '@/design/cn'
import { ErrorBoundary } from '@/design/components'

function navLinkClass({ isActive }: { isActive: boolean }) {
  return cn(
    'flex items-center gap-2.5 rounded-control px-3 py-2 text-sm transition-colors duration-150',
    isActive ? 'bg-surface-2 font-medium text-ink' : 'text-ink-soft hover:bg-surface-2/60 hover:text-ink',
  )
}

/**
 * Simple mode — the fastest working view. Sidebar of modules on desktop,
 * horizontal rail on mobile, module content in the outlet.
 */
export function SimpleShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const { flags } = useRuntime()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const modules = registry
    .getAll()
    .filter((module) => module.supportsHub && !hidden.includes(module.id))
  // Keyed per section so an error in one module clears when you leave it.
  const section = location.pathname.split('/')[2] ?? 'home'

  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="scrollbar-none flex shrink-0 flex-row items-center gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-2 md:w-56 md:flex-col md:items-stretch md:border-r md:border-b-0 md:px-3 md:py-4">
        <div className="mr-2 flex items-center justify-between md:mr-0 md:mb-4 md:px-3">
          <span className="font-display text-lg tracking-wide">MyRoom</span>
        </div>
        <nav className="flex flex-row gap-1 md:flex-col">
          <NavLink to="/simple" end className={navLinkClass}>
            <House className="size-4" />
            <span className="whitespace-nowrap">Home</span>
          </NavLink>
          {modules.map((module) => (
            <NavLink key={module.id} to={`/simple/${module.basePath}`} className={navLinkClass}>
              <module.icon className="size-4" style={{ color: module.accentColor }} />
              <span className="whitespace-nowrap">{module.name}</span>
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 md:mt-auto md:ml-0 md:flex-col md:items-stretch">
          {flags.room && (
            // The room is desktop-only; small screens stay in simple mode.
            <button
              type="button"
              onClick={() => navigate('/room')}
              className="hidden items-center gap-2.5 rounded-control px-3 py-2 text-sm text-ink-soft transition-colors duration-150 hover:bg-surface-2/60 hover:text-ink md:flex"
            >
              <Armchair className="size-4" />
              <span className="whitespace-nowrap">Room</span>
            </button>
          )}
          <NavLink to="/simple/settings" className={navLinkClass}>
            <Settings className="size-4" />
            <span className="whitespace-nowrap">Settings</span>
          </NavLink>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl p-5 md:p-8">
          <ErrorBoundary key={section} label="This view">
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
    </div>
  )
}
