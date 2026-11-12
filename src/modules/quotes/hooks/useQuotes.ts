import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { clearDraft } from '@/core/drafts/draftStore'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { confirmAction } from '@/design/dialogs'
import { createQuotesService, type QuotesService } from '../services/quotes.service'
import { toastText } from '../utils/toastText'
import type { Quote } from '../schema'

export function useQuotesService() {
  const storage = useStorage()
  return useMemo(() => createQuotesService(storage), [storage])
}

// A change made where no list can refresh itself — an Undo in a toast, which may
// run after the page that showed it has gone back to a list — reaches every
// mounted list through this.
let changes = 0
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Quotes changed outside a list's own refresh: every list on screen reloads. */
export function quotesChanged() {
  changes += 1
  for (const listener of listeners) listener()
}

/**
 * When a list's loads should run again: after its own `refresh()`, after
 * `quotesChanged()`, and on every data change on the change feed — another
 * window's write, or one made in a column standing beside this one
 * (core/storage/changeFeed). Put `revision` in the loads' deps (with
 * `keepPrevious`, so the cards stay on screen while they reload).
 */
export function useQuotesRevision() {
  const [version, setVersion] = useState(0)
  const external = useSyncExternalStore(subscribe, () => changes)
  const data = useRemoteChanges((state) => state.data)
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { revision: `${version}.${external}.${data}`, refresh }
}

/**
 * Delete, asked once, wherever a quote is — its card, its page, Archived —
 * naming it by its opening words. True when it is gone (and every list on
 * screen has reloaded).
 */
export async function deleteQuoteAsked(service: QuotesService, quote: Quote): Promise<boolean> {
  const yes = await confirmAction({
    title: `Delete ${toastText(quote.text)}?`,
    message: "This can't be undone.",
    confirmLabel: 'Delete',
    tone: 'danger',
  })
  if (!yes) return false
  await service.deleteQuote(quote.id)
  clearDraft(`quotes.quote.${quote.id}`) // an edit left unsaved goes with it
  quotesChanged()
  return true
}
