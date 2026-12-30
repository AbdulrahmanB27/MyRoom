import { useEffect, useRef, useState } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createSettingsService } from '@/core/settings/settingsService'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { readLayout, type DashboardLayout } from './layout'

const scope = 'dashboard'

/** Simple Home and the room's dashboard share a layout. The sidebar and the room's physical objects keep their own order. */
export function useDashboardLayout() {
  const storage = useStorage()
  const revision = useRemoteChanges((state) => state.settings)
  const [layout, setLayout] = useState(() => readLayout())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [ready, setReady] = useState(false)
  const [retry, setRetry] = useState(0)
  const generation = useRef(0)

  useEffect(() => {
    let cancelled = false
    const request = ++generation.current
    void createSettingsService(storage).getScoped(scope, {}).then((stored) => {
      if (cancelled || request !== generation.current) return
      setLayout(readLayout(stored))
      setError('')
      setReady(true)
    }, () => {
      if (cancelled || request !== generation.current) return
      setReady(false)
      setError('Could not load the dashboard layout.')
    })
    return () => { cancelled = true }
  }, [storage, revision, retry])

  async function save(changes: Partial<DashboardLayout>) {
    if (!ready || saving) return false
    const request = ++generation.current
    setSaving(true)
    try {
      await createSettingsService(storage).changeScoped(scope, {}, () => changes)
      if (request === generation.current) {
        setLayout((current) => ({ ...current, ...changes }))
        setError('')
      } else {
        setRetry((v) => v + 1)
      }
      return true
    } catch {
      setError('Could not save the dashboard layout. Try again.')
      return false
    } finally {
      setSaving(false)
    }
  }

  return { layout, save, error, ready, saving, reload: () => setRetry((v) => v + 1) }
}
