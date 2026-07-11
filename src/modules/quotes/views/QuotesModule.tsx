import { Navigate, Route, Routes } from 'react-router-dom'
import { QuoteDetailView } from './QuoteDetailView'
import { QuotesArchivedView } from './QuotesArchivedView'
import { QuotesFavoritesView } from './QuotesFavoritesView'
import { QuotesLayout } from './QuotesLayout'
import { QuotesLibraryView } from './QuotesLibraryView'
import { QuotesRandomView } from './QuotesRandomView'
import { QuotesThemesView } from './QuotesThemesView'

/** Module root; mounted by any shell at its base path. */
export function QuotesModule() {
  return (
    <Routes>
      <Route element={<QuotesLayout />}>
        <Route index element={<QuotesLibraryView />} />
        <Route path="themes" element={<QuotesThemesView />} />
        <Route path="themes/:theme" element={<QuotesThemesView />} />
        <Route path="favorites" element={<QuotesFavoritesView />} />
        <Route path="random" element={<QuotesRandomView />} />
        <Route path="archived" element={<QuotesArchivedView />} />
      </Route>
      <Route path="quote/:quoteId" element={<QuoteDetailView />} />
      <Route path="*" element={<Navigate to="." replace />} />
    </Routes>
  )
}
