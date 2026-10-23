/** An idea's title as a toast names it: in quotes, cut short so the pill stays one line. */
export function toastTitle(title: string): string {
  const clean = title.trim()
  return `“${clean.length > 40 ? `${clean.slice(0, 38).trimEnd()}…` : clean}”`
}
