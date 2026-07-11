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
