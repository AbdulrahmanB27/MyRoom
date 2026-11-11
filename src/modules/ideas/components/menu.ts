import { confirmAction } from '@/design/dialogs'
import { toastTitle } from '../utils/toastTitle'

/** Asks once, naming the idea, before it is deleted for good. True to go ahead. */
export function confirmDeleteIdea(title: string): Promise<boolean> {
  return confirmAction({
    title: `Delete ${toastTitle(title)}?`,
    message: "This can't be undone.",
    confirmLabel: 'Delete',
    tone: 'danger',
  })
}
