import { ExternalLink, Link2 } from 'lucide-react'
import { useCompanionFollows } from '@/core/storage/companionDetect'
import { Button, Panel } from '@/design/components'

/**
 * Over everything, on a device that paired with a PC which now shows
 * another PC's room (it follows it). That PC won't hand its data to a
 * device that never had the other room's sync code, so every request was
 * turned away and the room never filled in — a phone saw MyRoom "not
 * loading". The way on is that room's own address, and its code, once.
 */
export function CompanionFollows() {
  const follows = useCompanionFollows((state) => state.follows)
  if (!follows) return null
  const where = follows.url?.replace(/^https?:\/\//, '')
  return (
    <main className="fixed inset-0 z-[60] flex items-center justify-center bg-canvas p-4 text-ink">
      <Panel className="w-full max-w-sm space-y-4">
        <div className="flex items-center gap-2">
          <Link2 className="size-5 shrink-0 text-ink-soft" />
          <h1 className="font-display text-lg font-semibold tracking-tight">This room moved</h1>
        </div>
        <p className="text-sm text-ink-soft">
          <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs tabular-nums">{window.location.host}</code> now
          shows the room that lives on another PC, so it can't open it on this device. Open that PC's room instead —
          it asks for that PC's sync code once (Settings → Sync on that PC).
        </p>
        {follows.url ? (
          <Button variant="primary" onClick={() => window.location.assign(follows.url!)}>
            <ExternalLink className="size-4" /> Open the room on {where}
          </Button>
        ) : (
          <p className="text-sm text-ink-soft">Its address is under Settings → Sync on that PC.</p>
        )}
      </Panel>
    </main>
  )
}
