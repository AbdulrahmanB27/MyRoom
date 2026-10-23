import { ArchiveRestore, Trash2 } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { IconButton } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { showToast } from '@/design/toasts'
import { QuoteList } from '../components/QuoteList'
import { quotesChanged, useQuotesRevision, useQuotesService } from '../hooks/useQuotes'
import { toastText } from '../utils/toastText'

export function QuotesArchivedView() {
  const service = useQuotesService()
  const { revision, refresh } = useQuotesRevision()
  const quotes = useAsyncValue(
    () => service.listQuotes({ view: 'archived', sort: 'updated' }),
    [service, revision],
    { keepPrevious: true },
  )
  return (
    <QuoteList
      quotes={quotes}
      onChanged={refresh}
      emptyTitle="Nothing archived"
      emptyDescription="Archived quotes stay preserved here, out of the library."
      cardActions={(quote) => (
        <>
          <IconButton
            size="sm"
            label="Restore quote"
            data-tip="Restore to the library"
            tipAlign="end"
            onClick={async () => {
              await service.restoreQuote(quote.id)
              refresh()
              showToast({
                message: `Restored ${toastText(quote.text)}`,
                action: {
                  label: 'Undo',
                  run: async () => {
                    await service.archiveQuote(quote.id, quote.archivedAt)
                    quotesChanged()
                  },
                },
              })
            }}
          >
            <ArchiveRestore className="size-4" />
          </IconButton>
          <IconButton
            size="sm"
            tone="danger"
            label="Delete quote permanently"
            data-tip="Delete permanently — can't be undone"
            tipAlign="end"
            onClick={async () => {
              const yes = await confirmAction({
                title: 'Delete this quote for good?',
                message: "This can't be undone.",
                confirmLabel: 'Delete',
                tone: 'danger',
              })
              if (yes) {
                await service.deleteQuote(quote.id)
                refresh()
              }
            }}
          >
            <Trash2 className="size-4" />
          </IconButton>
        </>
      )}
    />
  )
}
