import { useEffect, useState } from 'react'
import { Button, SettingRow, Switch } from '@/design/components'
import { askUpdates, getUpdates, type UpdateState } from '@/core/storage/companionUpdates'

/** How often to look again while something is happening. */
const BUSY_MS = 1500

const busy = ({ phase }: UpdateState) => phase === 'checking' || phase === 'downloading' || phase === 'installing'

/**
 * The desktop app's updates: which version this is, whether a newer one is
 * waiting, and whether it may install it by itself. Only there where a
 * desktop app does that.
 */
export function UpdatesRow() {
  const [updates, setUpdates] = useState<UpdateState>()

  useEffect(() => {
    let gone = false
    getUpdates()
      .then((found) => !gone && setUpdates(found))
      .catch(() => undefined)
    return () => {
      gone = true
    }
  }, [])

  // While it looks, fetches or installs (the app is gone for a moment then), see how it goes.
  useEffect(() => {
    if (!updates || !busy(updates)) return
    const again = setTimeout(() => {
      getUpdates()
        .then((found) => found && setUpdates(found))
        .catch(() => setUpdates({ ...updates }))
    }, BUSY_MS)
    return () => clearTimeout(again)
  }, [updates])

  if (!updates) return null
  const ask = (wanted: Parameters<typeof askUpdates>[0]) =>
    askUpdates(wanted)
      .then(setUpdates)
      .catch(() => setUpdates({ ...updates, problem: 'the desktop app didn’t answer' }))

  return (
    <>
      <SettingRow label="Updates" description={<span role="status">{said(updates)}</span>}>
        {updates.ready ? (
          <Button size="sm" disabled={busy(updates)} onClick={() => ask({ install: true })}>
            Install now
          </Button>
        ) : (
          <Button size="sm" disabled={busy(updates)} onClick={() => ask({ check: true })}>
            Check now
          </Button>
        )}
      </SettingRow>
      <SettingRow
        as="label"
        label="Install updates by itself"
        description="When you’ve stepped away from the PC. The room is gone for a few seconds and comes back as it was."
      >
        <Switch checked={updates.auto} onChange={(auto) => ask({ auto })} />
      </SettingRow>
    </>
  )
}

/** Where it stands, in a line. */
function said({ phase, version, ready, auto, failed, checkedAt, problem }: UpdateState): string {
  if (phase === 'checking') return 'Looking for a newer version…'
  if (phase === 'downloading') return 'Fetching the new version…'
  if (phase === 'installing') return `Installing ${ready ?? 'it'} — MyRoom will be back in a few seconds.`
  if (ready && failed) return `MyRoom ${ready} is here, but didn’t install last time. This is ${version}.`
  if (ready && auto) return `MyRoom ${ready} is here. It installs when you step away — or now.`
  if (ready) return `MyRoom ${ready} is here. This is ${version}.`
  if (problem === 'private')
    return `This is MyRoom ${version}. Its releases are private: to fetch newer ones, install GitHub CLI on this PC and sign in to it.`
  if (problem === 'signed-out')
    return `This is MyRoom ${version}. Its releases are private, and GitHub CLI is signed out on this PC: run “gh auth login” in a terminal.`
  if (problem === 'no-access')
    return `This is MyRoom ${version}. Its releases are private, and the GitHub account signed in on this PC can’t see them.`
  if (problem === 'offline') return `This is MyRoom ${version}. Couldn’t reach GitHub — it tries again later.`
  if (problem) return `This is MyRoom ${version}. Looking for a newer one didn’t work: ${problem}.`
  if (checkedAt) return `MyRoom ${version} is the newest, as of ${new Date(checkedAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.`
  return `This is MyRoom ${version}. It looks for a newer one every few hours.`
}
