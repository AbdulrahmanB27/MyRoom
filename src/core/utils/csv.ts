export type Cell = string | number | boolean | undefined

/**
 * Rows as CSV text. A text cell a spreadsheet would run as a formula gets a
 * leading apostrophe, so a caption or name from elsewhere stays text.
 */
export function toCsv(rows: Cell[][]) {
  return rows.map((row) => row.map((cell) => {
    if (cell === undefined) return ''
    if (typeof cell !== 'string') return String(cell)
    const text = /^[\s]*[=+\-@]/.test(cell) ? "'" + cell : cell
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }).join(',')).join('\r\n') + '\r\n'
}

/** Saves CSV text as a file. The byte-order mark is what makes Excel read it as UTF-8. */
export function downloadCsv(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name + '.csv'
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
