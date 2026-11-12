import { Quote } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { createSettingsService } from '@/core/settings/settingsService'
import { createQuotesService } from './services/quotes.service'
import { quotesSettings, quotesSettingsDefaults, type QuotesSettings } from './settings'
import { QUOTES_COLLECTION, type Quote as QuoteEntity } from './schema'
import { QuotesModule } from './views/QuotesModule'
import { QuotesWidget } from './widget/QuotesWidget'

const toItemRef = (quote: QuoteEntity) => ({
  id: quote.id,
  type: 'quote',
  title: quote.text.length > 80 ? `${quote.text.slice(0, 77)}…` : quote.text,
  subtitle: quote.author || undefined,
  path: `quote/${quote.id}`,
})

export const quotesManifest: ModuleManifest = {
  id: 'quotes',
  name: 'Quotes',
  version: '0.2.0',
  description: 'Words worth keeping close.',
  icon: Quote,
  accentColor: 'var(--color-quotes)',
  category: 'reference',
  supportsStandalone: true,
  supportsHub: true,
  basePath: 'quotes',
  collections: [QUOTES_COLLECTION],
  navItems: [
    { id: 'library', label: 'Library', path: '' },
    { id: 'themes', label: 'Themes', path: 'themes' },
    { id: 'favorites', label: 'Favorites', path: 'favorites' },
    { id: 'random', label: 'Random', path: 'random' },
    { id: 'archived', label: 'Archived', path: 'archived' },
  ],
  wideSections: ['', 'favorites'],
  View: QuotesModule,
  widget: {
    title: 'Quotes',
    size: 'small',
    roomSlot: 'quote-board',
    Component: QuotesWidget,
  },
  settings: quotesSettings,
  capabilities: {
    async search(storage, text) {
      const quotes = await createQuotesService(storage).listQuotes({ view: 'library', search: text })
      return quotes.map(toItemRef)
    },
    async resolveItem(storage, _type, id) {
      const quote = await createQuotesService(storage).getQuote(id)
      return quote && !quote.archived ? toItemRef(quote) : undefined
    },
    quickAdd: {
      placeholder: 'Words worth keeping…',
      async add(storage, text) {
        await createQuotesService(storage).captureQuote({ text })
      },
    },
    /** The board quote, pinned right onto the room's quote board. */
    async roomCard(storage) {
      const prefs = (await createSettingsService(storage).getModuleSettings(
        'quotes',
        quotesSettingsDefaults,
      )) as QuotesSettings
      const { surfaced } = await createQuotesService(storage).getWidgetOverview(prefs.surfaceMode)
      return surfaced ? { text: surfaced.text, attribution: surfaced.author ? `— ${surfaced.author}` : undefined } : undefined
    },
  },
}
