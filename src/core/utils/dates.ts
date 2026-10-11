/**
 * Date-key helpers. Keys are local-timezone 'YYYY-MM-DD' strings — never
 * derived via toISOString(), which shifts dates across midnight in
 * non-UTC timezones.
 */

const pad = (n: number) => String(n).padStart(2, '0')

export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function todayKey(): string {
  return dateKey(new Date())
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(key: string, days: number): string {
  const date = parseDateKey(key)
  date.setDate(date.getDate() + days)
  return dateKey(date)
}

/**
 * Calendar days from one key to another (negative when `to` comes first).
 * Counted on UTC midnights, which have no daylight saving: local midnights
 * across a clock change are 23 or 25 hours apart, so dividing their gap by
 * 24 hours is a day short (or a fraction over) twice a year.
 */
export function daysBetween(from: string, to: string): number {
  const utc = (key: string) => {
    const [y, m, d] = key.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((utc(to) - utc(from)) / 86_400_000)
}

/** A real local 'YYYY-MM-DD' — the shape and an actual day (no Feb 30). */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return dateKey(parseDateKey(value)) === value
}

/** Compact label like "Fri, Jul 11". */
export function formatDayLabel(key: string): string {
  return parseDateKey(key).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

/** Short label like "Jul 11" (year added when not the current one). */
export function formatShortDate(key: string): string {
  const date = parseDateKey(key)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}
