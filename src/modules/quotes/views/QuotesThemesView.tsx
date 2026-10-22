import { ChevronRight, Palette } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { EmptyState, LoadingState } from '@/design/components'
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
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {groups.map(({ theme, count }) => (
        <Link
          key={theme || UNTHEMED}
          to={`${base}/themes/${encodeURIComponent(theme || UNTHEMED)}`}
          className="flex items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3 transition-colors duration-150 hover:border-line-strong"
        >
          <Palette className="size-4 shrink-0" style={{ color: 'var(--color-quotes)' }} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{theme || 'Unthemed'}</span>
          <span className="shrink-0 text-xs text-ink-faint tabular-nums">
            {count} {count === 1 ? 'quote' : 'quotes'}
          </span>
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
      {/* Where you are, and the way back up: Themes › this one. */}
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm">
        <Link
          to={`${base}/themes`}
          className="-ml-1.5 shrink-0 rounded-control px-1.5 py-1 text-ink-soft transition-colors duration-150 hover:text-ink pointer-coarse:py-2.5"
        >
          Themes
        </Link>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-faint" />
        <h2 aria-current="page" className="min-w-0 truncate font-medium text-ink">
          {unthemed ? 'Unthemed' : theme}
        </h2>
      </nav>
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
