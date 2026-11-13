import { LibraryFilterMenus, LibrarySearch } from '../components/QuoteLibrary'
import { useQuoteLibrary } from '../hooks/useQuoteLibrary'
import { QuoteList } from '../components/QuoteList'

export function QuotesLibraryView() {
  const library = useQuoteLibrary()
  return (
    <div className="space-y-4">
      {library.hasLibrary && (
        <>
          <LibrarySearch library={library} />
          <LibraryFilterMenus library={library} />
        </>
      )}
      <QuoteList quotes={library.quotes} onChanged={library.refresh} {...library.empty} />
    </div>
  )
}
