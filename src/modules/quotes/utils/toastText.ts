/**
 * A quote as a toast or a question names it: its opening words in quotes,
 * cut short at a word so the pill stays one line ('“The best time to plant
 * a tree was…”').
 */
export function toastText(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (clean.length <= 40) return `“${clean}”`
  const cut = clean.slice(0, 39)
  const space = cut.lastIndexOf(' ')
  // One long word runs on: cut it where it stands.
  const words = space >= 20 ? cut.slice(0, space) : cut.slice(0, 38)
  return `“${words.replace(/[\s,;:.–—-]+$/, '')}…”`
}
