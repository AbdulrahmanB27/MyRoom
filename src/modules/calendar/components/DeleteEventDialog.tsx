import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Modal } from '@/design/components'

/**
 * Asks before an event is deleted for good — in the page, never with the
 * browser's own confirm box: on the desktop wallpaper that box can't be
 * clicked, and the page waits on it.
 */
export function DeleteEventDialog({ title, open, onCancel, onDelete }: {
  /** The event's title, said in the question. */
  title: string
  open: boolean
  onCancel: () => void
  onDelete: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onCancel} title="Delete for good?">
      <p className="text-sm text-ink-soft">
        “{title}” will be gone from the calendar and the archive. This can't be undone.
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Keep it
        </Button>
        <Button
          variant="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await onDelete()
            } finally {
              setBusy(false)
            }
          }}
        >
          <Trash2 className="size-4" /> Delete
        </Button>
      </div>
    </Modal>
  )
}
