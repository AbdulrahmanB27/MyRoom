import { keepTypedFields } from '@/core/utils/drafts'

/**
 * Drafts: whatever was typed and not yet saved, kept per editor so leaving
 * mid-edit — closing the overlay, a click elsewhere, Escape, a reload of
 * the wallpaper — never throws it away. Coming back brings it back.
 *
 * Device-local UI state, like the theme hint: kept in this origin's
 * localStorage (the wallpaper and the desktop app's window share one), not
 * in the synced data — a half-typed sentence is this screen's business,
 * not every device's. Where storage is blocked, drafts last as long as the
 * page does.
 */

const PREFIX = 'myroom.draft.'
/** A draft nobody came back to in a month is not coming back. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

export interface KeptDraft<T> {
  value: T
  /** What the record held when this draft was last written (record editors only). */
  base?: T
  at: number
}

/**
 * Drafts storage could not take (blocked, or full) — newer than anything
 * it holds, so read first. A deletion is remembered too (null), or a
 * stale stored copy would come back.
 */
const memory = new Map<string, string | null>()

function storage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

function get(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null
  try {
    return storage()?.getItem(PREFIX + key) ?? null
  } catch {
    return null
  }
}

function set(key: string, text: string | null): void {
  try {
    const store = storage()
    if (!store) throw new Error('no storage')
    if (text === null) store.removeItem(PREFIX + key)
    else store.setItem(PREFIX + key, text)
    memory.delete(key)
  } catch {
    // Blocked or full: kept for this page's life instead.
    memory.set(key, text)
  }
}

export function readDraft<T>(key: string): KeptDraft<T> | undefined {
  const text = get(key)
  if (!text) return undefined
  try {
    const draft = JSON.parse(text) as KeptDraft<T>
    if (typeof draft !== 'object' || draft === null || !('value' in draft)) return undefined
    if (Date.now() - (draft.at ?? 0) > MAX_AGE_MS) {
      set(key, null)
      return undefined
    }
    return draft
  } catch {
    set(key, null)
    return undefined
  }
}

export function writeDraft<T>(key: string, value: T, base?: T): void {
  const draft: KeptDraft<T> = { value, ...(base === undefined ? {} : { base }), at: Date.now() }
  set(key, JSON.stringify(draft))
}

export function clearDraft(key: string): void {
  set(key, null)
}

export function hasDraft(key: string): boolean {
  return readDraft(key) !== undefined
}

/** Forget month-old drafts — records deleted meanwhile, forms never reopened. Once per page. */
export function pruneDrafts(): void {
  const store = storage()
  if (!store) return
  try {
    const keys: string[] = []
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index)
      if (key?.startsWith(PREFIX)) keys.push(key.slice(PREFIX.length))
    }
    keys.forEach((key) => readDraft(key)) // reading an expired draft removes it
  } catch {
    // blocked: nothing kept there to prune
  }
}

function same(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

/**
 * A kept draft laid over the record as it is stored now: a field the draft
 * never touched follows the record (an edit made meanwhile, elsewhere,
 * shows), a field typed into keeps what was typed. Undefined when that
 * leaves nothing unsaved.
 */
export function layDraftOver<T>(kept: KeptDraft<T>, fresh: T): T | undefined {
  const base = kept.base ?? fresh
  const merged =
    typeof fresh === 'object' && fresh !== null && !Array.isArray(fresh)
      ? (keepTypedFields(kept.value as T & object, base as T & object, fresh as T & object) as T)
      : same(kept.value, base)
        ? fresh
        : kept.value
  return same(merged, fresh) ? undefined : merged
}
