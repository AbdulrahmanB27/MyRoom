import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import type { ModuleManifest } from '@/core/types'
import { ErrorBoundary, Panel } from '@/design/components'
import { cn } from '@/design/cn'
import type { OpenModule } from './openModule'

export interface KeyNumber {
  module: ModuleManifest
  Stat: ComponentType
}

/**
 * The top row: each shown module's one key number (its insight's `Stat`,
 * a StatTile drawn from its own data) side by side in one panel — a KPI
 * row, never a card per number. The tiles wrap into as many even columns
 * as fit, so one, four or seven all line up, and a lone one keeps a
 * tile's width rather than stretching across the page; a tile opens its
 * module. Nothing to show, nothing drawn.
 */
export function KeyNumbers({ numbers, pathPrefix, onOpen, refreshKey }: {
  numbers: KeyNumber[]
  /** '/simple' or '/room': where a tile's module opens. */
  pathPrefix: string
  /** Opens it the shell's own way instead (the room's overlays); the tile still links there. */
  onOpen?: OpenModule
  /** Lets a tile that failed on half-written data try again at the next refresh. */
  refreshKey: string
}) {
  if (numbers.length === 0) return null
  return (
    <section aria-label="Key numbers">
      <Panel>
        {/*
          Pulled out by the tiles' own padding: the figures line up with the panels' content below.
          At most 16rem a tile — capped on the row, as a capped track would also cap how many fit.
        */}
        <ul
          className="-m-3 grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-1"
          style={{ maxWidth: `calc(${numbers.length * 16}rem + 1.5rem)` }}
        >
          {numbers.map(({ module, Stat }) => (
            <li key={module.id} className="min-w-0">
              <ErrorBoundary label={module.name} resetKey={refreshKey}>
                <Link
                  to={`${pathPrefix}/${module.basePath}`}
                  onClick={
                    onOpen &&
                    ((event) => {
                      event.preventDefault()
                      onOpen(module, event)
                    })
                  }
                  className={cn(
                    'block h-full rounded-control px-3 max-sm:px-1.5 py-2.5 transition-colors duration-150 hover:bg-surface-2',
                    'pointer-coarse:min-h-11',
                  )}
                >
                  {/* Where it goes, ahead of what it shows: the tile's own text names the number. */}
                  <span className="sr-only">Open {module.name}: </span>
                  <Stat />
                </Link>
              </ErrorBoundary>
            </li>
          ))}
        </ul>
      </Panel>
    </section>
  )
}
