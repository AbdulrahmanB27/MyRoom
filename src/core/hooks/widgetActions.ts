import { createContext, useContext, useState } from 'react'
import { announceLocalDataChange, useRemoteChanges } from '@/core/storage/changeFeed'
import { showNotice } from '@/design/dialogs'

// Most widgets live inside a button. Only a host with a separate, interactive surface opts in.
const WidgetActions = createContext(false)
export const WidgetActionsProvider = WidgetActions.Provider

export function useWidgetActions(): boolean {
  return useContext(WidgetActions)
}

export function useWidgetWrite() {
  const enabled = useWidgetActions()
  const [busy, setBusy] = useState(false)
  // The active widget responds immediately, including to Undo. Other widgets refresh on their host's schedule.
  const revision = useRemoteChanges((state) => (enabled ? state.data : 0))

  async function run(write: () => Promise<void>) {
    if (!enabled || busy) return
    setBusy(true)
    try {
      await write()
      // Re-read even after a stale click. Another window may have changed the item.
      announceLocalDataChange()
    } catch {
      void showNotice('Couldn’t save that change', 'Check your connection or available storage and try again.')
    } finally {
      setBusy(false)
    }
  }

  return { enabled, busy, revision, run }
}
