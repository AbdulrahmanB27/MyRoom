import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { createIdeasService } from '../services/ideas.service'

export function IdeasWidget() {
  const storage = useStorage()
  const overview = useWidgetValue(() => createIdeasService(storage).getOverview(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{overview?.inboxCount ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">
        in inbox
        {/* Active is the status, as in the module; an empty count says nothing. */}
        {overview !== undefined && overview.activeCount > 0 && ` · ${overview.activeCount} active`}
      </span>
      {overview?.latestTitle && (
        <span className="mt-2 block truncate text-xs text-ink-faint">
          Latest: <span className="text-ink">{overview.latestTitle}</span>
        </span>
      )}
    </span>
  )
}
