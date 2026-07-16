import { useNavigate } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { globalSearch } from '@/core/search/globalSearch'
import { Panel, Tag } from '@/design/components'

/** Results for the hub-wide search, grouped flat with module badges. */
export function GlobalSearchResults({ query, pathPrefix, onNavigate }: {
  query: string
  /** '/simple' or '/room'. */
  pathPrefix: string
  onNavigate?: () => void
}) {
  const storage = useStorage()
  const navigate = useNavigate()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const hits = useAsyncValue(
    () => globalSearch(registry.getAll().filter((module) => !hidden.includes(module.id)), storage, query),
    [storage, query, hidden],
  )

  if (!query.trim()) return null
  if (hits === undefined) {
    return <Panel className="p-4 text-sm text-ink-soft/70">Searching…</Panel>
  }
  if (hits.length === 0) {
    return <Panel className="p-4 text-sm text-ink-soft">Nothing found across your modules.</Panel>
  }
  return (
    <Panel className="max-h-80 overflow-y-auto p-2">
      <ul className="space-y-0.5">
        {hits.map(({ module, item }) => (
          <li key={`${module.id}:${item.id}`}>
            <button
              type="button"
              onClick={() => {
                navigate(`${pathPrefix}/${module.basePath}/${item.path}`)
                onNavigate?.()
              }}
              className="flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-2"
            >
              <module.icon className="size-4 shrink-0" style={{ color: module.accentColor }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{item.title}</span>
                {item.subtitle && <span className="block truncate text-xs text-ink-soft">{item.subtitle}</span>}
              </span>
              <Tag>{module.name}</Tag>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
