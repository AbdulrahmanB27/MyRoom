/** A title as a toast or a question quotes it: short enough to keep a toast's pill on one line. */
export function quoted(title: string): string {
  const clean = title.trim()
  return `“${clean.length > 36 ? `${clean.slice(0, 35).trimEnd()}…` : clean}”`
}
