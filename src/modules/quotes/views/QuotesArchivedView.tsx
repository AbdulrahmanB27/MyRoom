import { ArchiveRestore, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { QuoteList } from '../components/QuoteList'
import { useQuotesService } from '../hooks/useQuotes'
import { confirmAction } from '@/design/dialogs'

export function QuotesArchivedView() {
  const service = useQuotesService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const quotes = useAsyncValue(
    () => service.listQuotes({ view: 'archived', sort: 'updated' }),
    [service, version],
  )
  return (
    <QuoteList
      quotes={quotes}
      onChanged={refresh}
      emptyTitle="Nothing archived"
      emptyDescription="Archived quotes stay preserved here, out of the library."
      cardActions={(quote) => (
        <>
          <button
            type="button"
            data-tip="Restore to the library" data-tip-align="end"
            aria-label="Restore quote"
            onClick={async () => {
              await service.restoreQuote(quote.id)
              refresh()
            }}
            className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
          >
            <ArchiveRestore className="size-4" />
          </button>
          <button
            type="button"
            data-tip="Delete permanently — can't be undone" data-tip-align="end"
            aria-label="Delete quote permanently"
            onClick={async () => {
              const yes = await confirmAction({
                title: 'Delete this quote for good?',
                message: "This can't be undone.",
                confirmLabel: 'Delete',
              })
              if (yes) {
                await service.deleteQuote(quote.id)
                refresh()
              }
            }}
            className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-[color:var(--color-quotes)]"
          >
            <Trash2 className="size-4" />
          </button>
        </>
      )}
    />
  )
}
