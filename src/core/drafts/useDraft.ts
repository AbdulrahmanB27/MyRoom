import { useEffect, useRef, useState } from 'react'
import { keepTypedFields } from '@/core/utils/drafts'
import { clearDraft, layDraftOver, pruneDrafts, readDraft, writeDraft } from './draftStore'

let pruned = false
function pruneOnce() {
  if (pruned) return
  pruned = true
  pruneDrafts()
}

function same(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

/**
 * useState for a field (or a form's fields) that survives leaving: what is
 * typed is kept under `key` and comes back when the form does, until it is
 * submitted — call `clear()` then — or emptied by hand. For forms that make
 * something new (a quick add, a new goal); record editors use useDraftedForm.
 * An empty `key` keeps nothing: plain state, for a field with nowhere to keep it.
 *
 *   const [title, setTitle, clearTitle] = useDraftState('tasks.quick-add', '')
 */
export function useDraftState<T>(key: string, empty: T): [T, (next: T | ((current: T) => T)) => void, () => void] {
  const [value, setValue] = useState<T>(() => {
    pruneOnce()
    return key ? (readDraft<T>(key)?.value ?? empty) : empty
  })
  // A form that switches what it edits (another goal's step field) reads that one's draft.
  const [shownKey, setShownKey] = useState(key)
  if (shownKey !== key) {
    setShownKey(key)
    setValue(key ? (readDraft<T>(key)?.value ?? empty) : empty)
  }

  function update(next: T | ((current: T) => T)) {
    setValue((current) => {
      const resolved = typeof next === 'function' ? (next as (current: T) => T)(current) : next
      if (!key) return resolved
      if (same(resolved, empty)) clearDraft(key)
      else writeDraft(key, resolved)
      return resolved
    })
  }
  function clear() {
    if (key) clearDraft(key)
    setValue(empty)
  }
  return [value, update, clear]
}

export interface DraftedForm<T> {
  /** What the form shows; null until the record has loaded. */
  draft: T | null
  setDraft: (next: T) => void
  /** The form differs from the stored record. */
  dirty: boolean
  /** The form came back with last time's unsaved edits. */
  restored: boolean
  /** Throw the edits away: back to what is stored. */
  discard: () => void
  /**
   * Save through `send` (the service call). The reload that follows takes
   * the saved — maybe tidied — values but keeps anything typed meanwhile;
   * once the save lands the kept draft is dropped, even if the view is gone
   * by then. A save that fails changes nothing: the edits stay, kept.
   */
  save: (send: (value: T) => Promise<unknown>) => Promise<void>
}

/** The form for one record: what it shows, and whether that came back from a kept draft. */
interface Filled<T> {
  record: string
  draft: T
  restored: boolean
}

/**
 * The editing half of a record's detail view: a form over `stored` (the
 * record in the form's shape, null while loading) whose unsaved edits are
 * kept as a draft under `${prefix}.${recordId}` if you leave, and restored
 * — laid over the record as it is then — when you come back.
 *
 * `recordId` is the id of the record `stored` came from, never the route's:
 * while a view switches records the old one can still be what is loaded,
 * and its form must not be kept (or restored) under the new one's name.
 */
export function useDraftedForm<T extends object>(prefix: string, recordId: string | undefined, stored: T | null): DraftedForm<T> {
  const [filled, setFilled] = useState<Filled<T> | null>(null)
  // A record arriving, or another one: the form starts from it and its kept
  // draft — here in render, so nothing ever sees one record's form under
  // another's name.
  if (stored && recordId !== undefined && filled?.record !== recordId) {
    pruneOnce()
    const kept = readDraft<T>(`${prefix}.${recordId}`)
    const back = kept ? layDraftOver(kept, stored) : undefined
    setFilled({ record: recordId, draft: back ?? stored, restored: Boolean(back) })
  }
  const current = filled && filled.record === recordId ? filled : null
  const draft = current?.draft ?? null
  const dirty = Boolean(
    stored && draft && (Object.keys(stored) as (keyof T)[]).some((field) => !same(draft[field], stored[field])),
  )
  const key = `${prefix}.${recordId ?? ''}`

  // Kept while it differs from the record, dropped once saved or undone.
  useEffect(() => {
    if (!draft || !stored) return
    if (dirty) writeDraft(key, draft, stored)
    else clearDraft(key)
  }, [key, draft, stored, dirty])

  // What the last save sent, and what the form was last filled from: a
  // reload takes the new values only into fields nobody typed into since
  // (a save's own reload measures that against what it sent).
  const sent = useRef<T>(undefined)
  const filledFrom = useRef<{ record: string; stored: T }>(undefined)
  useEffect(() => {
    if (!stored || recordId === undefined) return
    const last = filledFrom.current
    filledFrom.current = { record: recordId, stored }
    if (last?.record !== recordId) {
      sent.current = undefined
      return // a new record: the render above filled the form
    }
    if (last.stored === stored) return
    const base = sent.current ?? last.stored
    sent.current = undefined
    setFilled((form) =>
      form && form.record === recordId ? { ...form, draft: keepTypedFields(form.draft, base, stored) } : form,
    )
  }, [stored, recordId])

  // The latest form, for a save that lands after it has moved on.
  const latest = useRef<T | null>(null)
  useEffect(() => {
    latest.current = draft
  })

  return {
    draft,
    setDraft: (next) => setFilled((form) => (form ? { ...form, draft: next } : form)),
    dirty,
    restored: Boolean(current?.restored) && dirty,
    discard: () => {
      if (stored) setFilled((form) => (form ? { ...form, draft: stored, restored: false } : form))
    },
    save: async (send) => {
      if (!draft) return
      const value = draft
      sent.current = value
      try {
        await send(value)
      } catch (error) {
        sent.current = undefined
        throw error
      }
      // Saved. Typing that went on meanwhile stays kept; otherwise the draft
      // is done with, even if the view was left before its reload.
      if (latest.current === null || same(latest.current, value)) clearDraft(key)
    },
  }
}
