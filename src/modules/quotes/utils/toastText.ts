/** A quote as a toast names it: its opening words in quotes, cut short so the pill stays one line. */
export function toastText(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ')
  return `“${clean.length > 40 ? `${clean.slice(0, 38).trimEnd()}…` : clean}”`
}
