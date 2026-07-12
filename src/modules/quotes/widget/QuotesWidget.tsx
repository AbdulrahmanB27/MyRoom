import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createSettingsService } from '@/core/settings/settingsService'
import { createQuotesService } from '../services/quotes.service'
import { quotesSettingsDefaults, type QuotesSettings } from '../settings'

export function QuotesWidget() {
  const storage = useStorage()
  const overview = useAsyncValue(async () => {
    const prefs = (await createSettingsService(storage).getModuleSettings(
      'quotes',
      quotesSettingsDefaults,
    )) as QuotesSettings
    return createQuotesService(storage).getWidgetOverview(prefs.surfaceMode)
  }, [storage])
  return (
    <span className="block">
      {overview?.surfaced ? (
        <>
          <span className="font-display block text-sm leading-snug">
            <span aria-hidden style={{ color: 'var(--color-quotes)' }}>
              “
            </span>
            <span className="line-clamp-3">{overview.surfaced.text}</span>
          </span>
          <span className="mt-1.5 block truncate text-xs text-ink-soft">
            — {overview.surfaced.author || 'Unknown'}
          </span>
          <span className="mt-1 block text-xs text-ink-soft/70 tabular-nums">
            {overview.totalCount} collected
          </span>
        </>
      ) : (
        <>
          <span className="text-2xl font-semibold tabular-nums">{overview?.totalCount ?? '–'}</span>
          <span className="mt-0.5 block text-xs text-ink-soft">quotes collected</span>
        </>
      )}
    </span>
  )
}
