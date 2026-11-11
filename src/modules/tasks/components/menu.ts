import { confirmAction } from '@/design/dialogs'
import { quoted } from '../utils/quoted'

/** Asks once, naming the task, before it is deleted for good. True to go ahead. */
export function confirmDeleteTask(title: string): Promise<boolean> {
  return confirmAction({
    title: `Delete ${quoted(title)}?`,
    message: "This can't be undone.",
    confirmLabel: 'Delete',
    tone: 'danger',
  })
}
