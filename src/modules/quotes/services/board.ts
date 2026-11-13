import { createSettingsService } from '@/core/settings/settingsService'
import type { StorageInterface } from '@/core/types'
import { quotesSettingsDefaults, type QuoteSurfaceMode, type QuotesSettings } from '../settings'
import { createQuotesService, type QuotesWidgetOverview } from './quotes.service'

export interface QuotesBoard extends QuotesWidgetOverview {
  /** How the board picks when nothing is pinned (Settings → Board shows). */
  mode: QuoteSurfaceMode
}

/**
 * The quote on the board — pinned, or the day's or a random one by the
 * person's setting — as the widget, the room's quote board and the full
 * view all show it.
 */
export async function getQuotesBoard(storage: StorageInterface): Promise<QuotesBoard> {
  const prefs = (await createSettingsService(storage).getModuleSettings('quotes', quotesSettingsDefaults)) as QuotesSettings
  const overview = await createQuotesService(storage).getWidgetOverview(prefs.surfaceMode)
  return { ...overview, mode: prefs.surfaceMode }
}
