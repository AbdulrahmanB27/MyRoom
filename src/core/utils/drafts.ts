/**
 * After a save, the reloaded record refills its editor — but the save took
 * a moment and typing went on (Ctrl+S leaves you in the field). A field
 * still equal to what was sent takes the saved, maybe tidied, value; one
 * typed into since keeps its newer text. Without `sent` (a reload that
 * wasn't this save's) the saved value wins, as it always did.
 */
export function keepTyped<T>(current: T, sent: T | undefined, saved: T): T {
  if (sent === undefined) return saved
  return same(current, sent) ? saved : current
}

/** keepTyped field by field, for an editor that keeps its draft in one object. */
export function keepTypedFields<T extends object>(current: T | null, sent: T | undefined, saved: T): T {
  if (!current || sent === undefined) return saved
  const merged = { ...saved }
  for (const key of Object.keys(saved) as (keyof T)[]) merged[key] = keepTyped(current[key], sent[key], saved[key])
  return merged
}

function same(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}
