import { confirmAction } from '@/design/dialogs'

/** Asks before an event goes for good — in the page, never the browser's own box (see design/dialogs). */
export function confirmDelete(title: string, { series = false }: { series?: boolean } = {}): Promise<boolean> {
  return confirmAction({
    title: series ? `Delete “${title}”, every time it comes?` : `Delete “${title}”?`,
    message: series
      ? "The whole series goes from the calendar, past and future. This can't be undone."
      : "It goes from the calendar for good. This can't be undone.",
    confirmLabel: series ? 'Delete the series' : 'Delete',
    cancelLabel: 'Keep it',
    tone: 'danger',
  })
}
