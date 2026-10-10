import { ExternalLink, Link2, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '../hooks/useAsyncValue'
import { Panel, SearchInput, SectionHeader, Tag } from '@/design/components'
import { useLinks } from './LinksProvider'
import type { EntityRef } from './linkService'
import type { Link, ModuleItemRef } from '../types'

interface ResolvedLink {
  link: Link
  otherRef: EntityRef
  item?: ModuleItemRef
}

function otherEnd(link: Link, me: EntityRef): EntityRef {
  const isFrom = link.fromModule === me.module && link.fromId === me.id
  return isFrom
    ? { module: link.toModule, type: link.toType, id: link.toId }
    : { module: link.fromModule, type: link.fromType, id: link.fromId }
}

/**
 * Cross-module links for one entity: see what it connects to, jump
 * there, connect more. Renders nothing in standalone mode — linking is
 * a hub enhancement, never a module requirement.
 */
export function LinkedItemsPanel({ module, type, id }: { module: string; type: string; id: string }) {
  const links = useLinks()
  const navigate = useNavigate()
  const [version, setVersion] = useState(0)
  const [query, setQuery] = useState('')
  const me: EntityRef = { module, type, id }

  const resolved = useAsyncValue(
    async () => {
      if (!links) return []
      const all = await links.listFor(me)
      return Promise.all(
        all.map(async (link): Promise<ResolvedLink> => {
          const otherRef = otherEnd(link, me)
          return { link, otherRef, item: await links.resolveRef(otherRef) }
        }),
      )
    },
    [links, module, type, id, version],
  )
  const results = useAsyncValue(
    async () => (links && query.trim() ? links.searchTargets(query) : []),
    [links, query],
  )

  if (!links) return null

  const linkedIds = new Set((resolved ?? []).map((entry) => `${entry.otherRef.module}:${entry.otherRef.id}`))

  return (
    <Panel className="space-y-3">
      <SectionHeader
        title="Linked items"
        description="Connect this to related items in other modules."
      />
      {(resolved ?? []).length > 0 && (
        <ul className="space-y-1.5">
          {(resolved ?? []).map(({ link, otherRef, item }) => {
            const manifest = links.getModule(otherRef.module)
            return (
              <li
                key={link.id}
                className="flex items-center gap-2.5 rounded-control border border-line bg-surface px-3 py-2"
              >
                {manifest && <manifest.icon className="size-4 shrink-0" style={{ color: manifest.accentColor }} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{item?.title ?? `${otherRef.type} (missing)`}</span>
                  {item?.subtitle && <span className="block truncate text-xs text-ink-soft">{item.subtitle}</span>}
                </span>
                {manifest && item && (
                  <button
                    type="button"
                    data-tip={`Open in ${manifest.name}`} data-tip-align="end"
                    aria-label={`Open linked ${otherRef.type}`}
                    onClick={() => navigate(links.buildPath(manifest.basePath, item.path))}
                    className="flex size-7 items-center justify-center rounded-control text-ink-soft/60 hover:bg-surface-2 hover:text-ink"
                  >
                    <ExternalLink className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  data-tip="Remove link"
                  aria-label="Remove link"
                  onClick={async () => {
                    await links.remove(link.id)
                    setVersion((v) => v + 1)
                  }}
                  className="flex size-7 items-center justify-center rounded-control text-ink-soft/60 hover:bg-surface-2 hover:text-ink"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <SearchInput
        placeholder="Search other modules to link…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {query.trim() && (
        <ul className="max-h-56 space-y-1 overflow-y-auto">
          {(results ?? []).length === 0 && (
            <li className="px-1 py-2 text-sm text-ink-soft/80">No matches.</li>
          )}
          {(results ?? [])
            .filter((hit) => !(hit.module.id === module && hit.item.id === id))
            .filter((hit) => !linkedIds.has(`${hit.module.id}:${hit.item.id}`))
            .map((hit) => (
              <li key={`${hit.module.id}:${hit.item.id}`}>
                <button
                  type="button"
                  onClick={async () => {
                    await links.create(me, { module: hit.module.id, type: hit.item.type, id: hit.item.id })
                    setQuery('')
                    setVersion((v) => v + 1)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-2"
                >
                  <Link2 className="size-4 shrink-0 text-ink-soft/60" />
                  <hit.module.icon className="size-4 shrink-0" style={{ color: hit.module.accentColor }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{hit.item.title}</span>
                    {hit.item.subtitle && (
                      <span className="block truncate text-xs text-ink-soft">{hit.item.subtitle}</span>
                    )}
                  </span>
                  <Tag>{hit.module.name}</Tag>
                </button>
              </li>
            ))}
        </ul>
      )}
    </Panel>
  )
}
