import { KeyRound, Wifi } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  skipLockedCompanion,
  unlockCompanion,
  type LockedCompanion,
  type UnlockResult,
} from '@/core/storage/companionDetect'
import { Button, Input, Panel } from '@/design/components'

interface CompanionUnlockProps {
  locked: LockedCompanion
  /** Called once storage is settled — either unlocked, or skipped for this browser's own data. */
  onDone: () => void
}

/**
 * Shown before the app boots when the page was opened from a companion
 * that is shared over the Wi-Fi: the room behind it is someone's real
 * data, so the sync password (docs/COMPANION.md) comes first. Once it
 * matches, this device remembers it and never asks again.
 */
export function CompanionUnlock({ locked, onDone }: CompanionUnlockProps) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Exclude<UnlockResult, 'ok'> | undefined>(locked.sharingOff ? 'off' : undefined)
  const where = locked.base || window.location.host

  const intro = locked.staleKey
    ? 'Its sync password was changed on the PC that holds the data — enter the new one to keep going.'
    : 'Enter its sync password — it is shown under Settings → Your data on the PC that holds the data.'
  const problem: Record<Exclude<UnlockResult, 'ok'>, string> = {
    wrong: "That isn't the password for this room. Check it on the host PC and try again.",
    unreachable: `Couldn't reach ${where}. Is that PC awake, on this network, and still sharing?`,
    off: 'Sharing is switched off on that PC right now. Turn it on there, then try again.',
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const attempt = password.trim()
    if (!attempt || busy) return
    setBusy(true)
    setOutcome(undefined)
    const result = await unlockCompanion(attempt)
    setBusy(false)
    if (result === 'ok') onDone()
    else setOutcome(result)
  }

  function useOwnData() {
    skipLockedCompanion()
    onDone()
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-4 text-ink">
      <Panel className="w-full max-w-sm space-y-4">
        <div className="flex items-center gap-2">
          <Wifi className="size-5 shrink-0 text-ink-soft" />
          <h1 className="font-display text-lg font-semibold">A shared room</h1>
        </div>
        <p className="text-sm text-ink-soft">
          <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs tabular-nums">{where}</code> is shared over
          the Wi-Fi. {intro}
        </p>
        <form onSubmit={(event) => void submit(event)} className="space-y-3">
          <label className="block space-y-1">
            <span className="flex items-center gap-1.5 text-xs font-medium text-ink-soft">
              <KeyRound className="size-3.5" /> Sync password
            </span>
            <Input
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="k7mq-x2pd"
              className="font-mono"
              aria-invalid={outcome === 'wrong' || undefined}
            />
          </label>
          {outcome && (
            <p role="alert" className="text-xs text-[color:var(--color-quotes)]">
              {problem[outcome]}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="submit" variant="primary" disabled={busy || !password.trim()}>
              {busy ? 'Connecting…' : 'Connect'}
            </Button>
            <Button variant="ghost" size="sm" onClick={useOwnData} disabled={busy}>
              Use this browser's own data instead
            </Button>
          </div>
        </form>
      </Panel>
    </main>
  )
}
