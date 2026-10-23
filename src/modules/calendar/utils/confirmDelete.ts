import { confirmAction } from '@/design/dialogs'

/** Asks before an event goes for good — in the page, never the browser's own box (see design/dialogs). */
export function confirmDelete(title: string): Promise<boolean> {
  return confirmAction({
    title: `Delete “${title}” for good?`,
    message: "It goes from the calendar and the archive. This can't be undone.",
    confirmLabel: 'Delete',
    cancelLabel: 'Keep it',
    tone: 'danger',
  })
}
