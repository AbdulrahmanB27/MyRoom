import { useDialogs } from '../dialogs'
import { Button } from './Button'
import { Modal } from './Modal'

/**
 * Draws the confirm and notice dialogs asked for through `confirmAction`
 * and `showNotice` (design/dialogs), one at a time. Focus lands on Cancel
 * when there is one — a stray Enter never deletes anything — and Escape
 * or a click outside answers no.
 */
export function DialogHost() {
  const request = useDialogs((state) => state.queue[0])
  if (!request) return null
  return (
    <Modal key={request.id} open title={request.title} onClose={() => request.answer(false)}>
      {request.message && <p className="text-sm text-ink-soft">{request.message}</p>}
      <div className="mt-5 flex justify-end gap-2">
        {request.kind === 'confirm' && (
          <Button variant="ghost" onClick={() => request.answer(false)}>
            {request.cancelLabel ?? 'Cancel'}
          </Button>
        )}
        <Button variant={request.tone === 'danger' ? 'danger' : 'primary'} onClick={() => request.answer(true)}>
          {request.confirmLabel ?? 'OK'}
        </Button>
      </div>
    </Modal>
  )
}
