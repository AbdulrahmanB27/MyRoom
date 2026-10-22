import { Pin } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { createSettingsService } from '@/core/settings/settingsService'
import { createQuotesService } from '../services/quotes.service'
import { quotesSettingsDefaults, type QuotesSettings } from '../settings'

/** Long quotes trade size for room instead of losing their ending. */
function fitText(text: string): string {
  if (text.length > 220) return 'text-xs line-clamp-6'
  if (text.length > 120) return 'text-[13px] line-clamp-4'
  return 'text-sm line-clamp-3'
}

export function QuotesWidget() {
  const storage = useStorage()
  const overview = useWidgetValue(async () => {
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
          {/* The opening mark hangs in the gutter, so it never sits on a line of its own. */}
          <span className="relative block pl-4 font-display leading-snug">
            <span
              aria-hidden
              className="absolute -top-0.5 left-0 text-2xl leading-none font-bold"
              style={{ color: 'var(--color-quotes)' }}
            >
              “
            </span>
            <span className={fitText(overview.surfaced.text)}>{overview.surfaced.text}</span>
          </span>
          <span className="mt-1.5 flex items-center gap-1.5 pl-4 text-xs text-ink-soft">
            {overview.surfaced.pinned && (
              <Pin aria-label="Pinned to the board" className="size-3 shrink-0" style={{ color: 'var(--color-quotes)' }} />
            )}
            <span className="truncate">— {overview.surfaced.author || 'Unknown'}</span>
          </span>
          <span className="mt-1 block pl-4 text-xs text-ink-faint tabular-nums">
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
