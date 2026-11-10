import { useState, type ReactNode } from 'react'
import { Button, Modal } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { ideasChanged, useIdeasService } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'

interface Asking {
  id: string
  name: string
  count: number
}

/**
 * Deleting a folder: an empty one asks once; one with ideas asks what
 * becomes of them — kept without a folder, or deleted with it (completed
 * and archived ones too, which is why the count is every idea it holds).
 * Returns the ask and the dialog to render; `onDeleted` runs once it's gone.
 */
export function useDeleteFolder(onDeleted: () => void): [(folder: { id: string; name: string }) => Promise<void>, ReactNode] {
  const service = useIdeasService()
  const [asking, setAsking] = useState<Asking | null>(null)
  const [busy, setBusy] = useState(false)

  async function remove(id: string, withIdeas: boolean) {
    await service.deleteCollection(id, { withIdeas })
    ideasChanged()
    onDeleted()
  }

  async function ask(folder: { id: string; name: string }) {
    const count = await service.countInCollection(folder.id)
    if (count > 0) {
      setAsking({ ...folder, count })
      return
    }
    const yes = await confirmAction({
      title: `Delete the folder ${toastTitle(folder.name)}?`,
      message: "It's empty. This can't be undone.",
      confirmLabel: 'Delete folder',
      tone: 'danger',
    })
    if (yes) await remove(folder.id, false)
  }

  async function answer(withIdeas: boolean) {
    if (!asking || busy) return
    setBusy(true)
    try {
      await remove(asking.id, withIdeas)
    } finally {
      setBusy(false)
      setAsking(null)
    }
  }

  const one = asking?.count === 1
  const ideas = asking && (one ? 'its idea' : `its ${asking.count} ideas`)
  const dialog = (
    <Modal
      open={asking !== null}
      title={asking ? `Delete the folder ${toastTitle(asking.name)}?` : ''}
      onClose={() => setAsking(null)}
    >
      {asking && (
        <>
          <p className="text-sm text-ink-soft">
            {one ? 'It holds one idea' : `It holds ${asking.count} ideas`}, counting completed and archived ones.
            Keep {one ? 'it' : 'them'} without a folder, or delete {one ? 'it' : 'them'} too? Deleting can't be undone.
          </p>
          {/* Cancel first: a stray Enter never deletes anything. */}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setAsking(null)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void answer(false)}>
              Keep {ideas}
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void answer(true)}>
              Delete {ideas} too
            </Button>
          </div>
        </>
      )}
    </Modal>
  )
  return [ask, dialog]
}
