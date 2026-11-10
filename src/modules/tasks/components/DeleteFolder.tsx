import { useState, type ReactNode } from 'react'
import { Button, Modal } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { touchTasks, useTasksService } from '../hooks/useTasks'
import { quoted } from '../utils/quoted'

interface Asking {
  id: string
  name: string
  count: number
}

/**
 * Deleting a folder: an empty one asks once; one with tasks asks what
 * becomes of them — kept without a folder, or deleted with it (done and
 * archived ones too, which is why the count is every task it holds).
 * Returns the ask and the dialog to render; `onDeleted` runs once it's gone.
 */
export function useDeleteFolder(onDeleted: () => void): [(folder: { id: string; name: string }) => Promise<void>, ReactNode] {
  const service = useTasksService()
  const [asking, setAsking] = useState<Asking | null>(null)
  const [busy, setBusy] = useState(false)

  async function remove(id: string, withTasks: boolean) {
    await service.deleteProject(id, { withTasks })
    touchTasks()
    onDeleted()
  }

  async function ask(folder: { id: string; name: string }) {
    const count = await service.countInProject(folder.id)
    if (count > 0) {
      setAsking({ ...folder, count })
      return
    }
    const yes = await confirmAction({
      title: `Delete the folder ${quoted(folder.name)}?`,
      message: "It's empty. This can't be undone.",
      confirmLabel: 'Delete folder',
      tone: 'danger',
    })
    if (yes) await remove(folder.id, false)
  }

  async function answer(withTasks: boolean) {
    if (!asking || busy) return
    setBusy(true)
    try {
      await remove(asking.id, withTasks)
    } finally {
      setBusy(false)
      setAsking(null)
    }
  }

  const tasks = asking && (asking.count === 1 ? 'its task' : `its ${asking.count} tasks`)
  const dialog = (
    <Modal open={asking !== null} title={asking ? `Delete the folder ${quoted(asking.name)}?` : ''} onClose={() => setAsking(null)}>
      {asking && (
        <>
          <p className="text-sm text-ink-soft">
            {asking.count === 1 ? 'It holds one task' : `It holds ${asking.count} tasks`}, counting done and archived
            ones. Keep {asking.count === 1 ? 'it' : 'them'} without a folder, or delete {asking.count === 1 ? 'it' : 'them'}{' '}
            too? Deleting can't be undone.
          </p>
          {/* Cancel first: a stray Enter never deletes anything. */}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setAsking(null)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void answer(false)}>
              Keep {tasks}
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void answer(true)}>
              Delete {tasks} too
            </Button>
          </div>
        </>
      )}
    </Modal>
  )
  return [ask, dialog]
}
