import { useCallback, useEffect, useRef, useState } from 'react'
import { AutoSync } from '@/features/syncProviders/AutoSync'
import { isDesktopOrigin, syncJob } from './client'

/** A native tray job gets one claim, even when StrictMode remounts effects. */
export function SyncJob() {
  const job = new URLSearchParams(window.location.search).get('sync')
  const [claimed, setClaimed] = useState(false)
  const request = useRef<Promise<boolean> | undefined>(undefined)
  const finished = useRef(false)

  useEffect(() => {
    if (!job || !/^[a-f0-9]{32}$/.test(job) || !isDesktopOrigin()) return
    let mounted = true
    request.current ??= syncJob.claim(job).catch(() => false)
    void request.current.then(value => { if (mounted) setClaimed(value) })
    return () => { mounted = false }
  }, [job])

  const complete = useCallback((ok: boolean) => {
    if (finished.current || !job) return
    finished.current = true
    setClaimed(false)
    // A timed out job is also closed by the native scheduler.
    void syncJob.finish(job, ok).catch(() => {})
  }, [job])

  return claimed ? <AutoSync once onComplete={complete} /> : null
}
