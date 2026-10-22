import { Palette } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { Card, EmptyState, LoadingState } from '@/design/components'
import { QuoteList } from '../components/QuoteList'
import { useQuotesRevision, useQuotesService } from '../hooks/useQuotes'

const UNTHEMED = '__unthemed__'

function ThemesIndex() {
  const service = useQuotesService()
  const base = useModuleBasePath('quotes')
  const groups = useAsyncValue(() => service.themeGroups(), [service])

  if (groups === undefined) return <LoadingState />
  if (groups.length === 0) {
    return (
      <EmptyState
        icon={Palette}
        accent="var(--color-quotes)"
        title="No themes yet"
        description="Give quotes a theme in their detail view — discipline, craft, patience — and browse them here."
      />
    )
  }
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {groups.map(({ theme, count }) => (
        <Link key={theme || UNTHEMED} to={`${base}/themes/${encodeURIComponent(theme || UNTHEMED)}`}>
          <Card interactive className="flex items-center gap-3 p-4">
            <Palette className="size-5 shrink-0" style={{ color: 'var(--color-quotes)' }} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{theme || 'Unthemed'}</span>
              <span className="block text-xs text-ink-soft">
                {count} {count === 1 ? 'quote' : 'quotes'}
              </span>
            </span>
          </Card>
        </Link>
      ))}
    </div>
  )
}

function ThemeDetail({ theme }: { theme: string }) {
  const service = useQuotesService()
  const base = useModuleBasePath('quotes')
  const { revision, refresh } = useQuotesRevision()
  const unthemed = theme === UNTHEMED
  const quotes = useAsyncValue(
    async () => {
      const all = await service.listQuotes({ view: 'library', theme: unthemed ? undefined : theme })
      return unthemed ? all.filter((quote) => !quote.theme) : all
    },
    [service, theme, revision],
    { keepPrevious: true },
  )

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{unthemed ? 'Unthemed' : theme}</h3>
        <Link to={`${base}/themes`} className="text-xs text-ink-soft underline underline-offset-4 hover:text-ink">
          All themes
        </Link>
      </div>
      <QuoteList
        quotes={quotes}
        onChanged={refresh}
        emptyTitle="Nothing here"
        emptyDescription="Quotes with this theme will collect here."
      />
    </div>
  )
}

export function QuotesThemesView() {
  const { theme } = useParams()
  // Keyed, so another theme never shows the last one's quotes while its own load.
  return theme ? <ThemeDetail key={theme} theme={decodeURIComponent(theme)} /> : <ThemesIndex />
}
