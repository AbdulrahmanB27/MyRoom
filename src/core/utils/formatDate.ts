const sameYear = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const otherYear = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/** Compact human date: "Jul 11" this year, "Jul 11, 2025" otherwise. */
export function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const format = date.getFullYear() === new Date().getFullYear() ? sameYear : otherYear
  return format.format(date)
}
