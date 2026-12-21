import { useRef, useState } from 'react'
import { CalendarDays, CheckSquare, Gamepad2, ListChecks, Radio, Smartphone, Tv } from 'lucide-react'
import { Button, SettingRow, Switch } from '@/design/components'
import { SettingsSection } from '@/features/settings/SettingsSection'
import { SyncPanel } from '@/features/syncProviders/SyncPanel'
import { onlineApi, providerIds, type OnlineStatus, type Provider } from './client'
import { changeOnline, refreshOnline, useOnline } from './useOnline'

const providers = {
  google: {
    name: 'Google Calendar & Tasks', icon: CalendarDays,
    description: 'Link events and tasks to your planner.',
  },
  microsoft: {
    name: 'Microsoft To Do', icon: CheckSquare,
    description: 'Sync tasks, including the list selected in Samsung Reminder.',
  },
  todoist: {
    name: 'Todoist', icon: ListChecks,
    description: 'Link tasks from a project you choose.',
  },
  roblox: {
    name: 'Roblox', icon: Gamepad2,
    description: 'View the public experiences you own in Roblox Creator Stats.',
  },
  play: {
    name: 'Google Play Console', icon: Smartphone,
    description: 'Check crash rates and app responsiveness in Play Console Vitals.',
  },
  twitch: {
    name: 'Twitch', icon: Radio,
    description: 'See channel stats and your broadcaster report in Twitch Analytics.',
  },
  youtube: {
    name: 'YouTube', icon: Tv,
    description: 'See public channels and your creator report in YouTube Stats.',
  },
}

const syncIds = ['google', 'microsoft', 'todoist'] as const

export function OnlineSection() {
  const { status, error } = useOnline()
  const [busy, setBusy] = useState<Provider | 'settings'>()
  const [failure, setFailure] = useState('')
  const generation = useRef(0)
  const enabled = !!status?.enabled
  const connected = syncIds.filter(id => status?.providers[id]?.connected)
  const accounts = Object.fromEntries(connected.map(id => [id, status?.providers[id]?.account]))

  async function change(action: () => Promise<OnlineStatus>, signingIn?: Provider) {
    // Turning Online off cancels native approval and wins over a late browser return.
    const current = ++generation.current
    setBusy(signingIn ?? 'settings')
    setFailure('')
    try {
      const next = await action()
      if (generation.current === current) changeOnline(next)
    } catch (reason) {
      if (generation.current === current) {
        setFailure(reason instanceof Error ? reason.message : 'Could not update the connection. Please try again.')
        void refreshOnline()
      }
    } finally {
      if (generation.current === current) setBusy(undefined)
    }
  }

  const unavailable = status === undefined ? 'Checking this device…'
    : status === null ? 'Open Settings in MyRoom for Windows on the PC where you want to connect.'
    : !status.installed ? 'Run the Windows installer again and include Online connections.'
    : undefined

  return (
    <SettingsSection id="settings-online" title="Online services">
      <SettingRow as="label" label="Allow online connections"
        description={unavailable ?? 'Linked items sync automatically while MyRoom is running. Off by default on each PC. Wi-Fi sharing, updates and weather have separate settings.'}>
        <Switch checked={enabled} disabled={busy === 'settings' || !status?.installed}
          onChange={value => void change(() => onlineApi.enable(value))} />
      </SettingRow>
      {error && <p role="alert" className="py-2 text-sm text-danger">{error} <Button size="sm" onClick={() => void refreshOnline()}>Retry</Button></p>}
      {failure && <p role="alert" className="py-2 text-sm text-danger">{failure}</p>}
      {enabled && (
        <p className="py-3 text-sm leading-relaxed text-ink-soft">
          Sign in through your browser, then choose which items to link. MyRoom checks for changes every five minutes.
          If both copies change, you choose which one to keep. Deletions never sync.
        </p>
      )}
      {Object.keys(status?.providers ?? {}).length > 0 && (
        <p className="pb-2 pt-1 text-xs text-ink-soft">Turning this off pauses access. Disconnect to remove a saved login from this PC.</p>
      )}
      {providerIds.map(id => {
        const account = status?.providers[id]
        if (!enabled && !account?.connected) return null
        const item = providers[id]
        const available = status?.configured.includes(id)
        return (
          <div key={id}>
            <SettingRow label={<span className="flex items-center gap-2 font-medium"><item.icon className="size-4 shrink-0" />{item.name}</span>}
              description={account?.connected ? (account.mode === 'key' ? 'Connected for public lookups' : 'Connected on this PC') : item.description}>
              {account?.connected ? (
                <Button size="sm" disabled={!!busy} aria-label={'Disconnect ' + item.name}
                  onClick={() => void change(() => onlineApi.disconnect(id))}>Disconnect</Button>
              ) : available ? (
                <Button size="sm" disabled={!!busy} aria-label={'Sign in to ' + item.name}
                  onClick={() => void change(() => onlineApi.connect(id), id)}>
                  {busy === id ? 'Signing in…' : 'Sign in'}
                </Button>
              ) : <span className="text-xs text-ink-soft">Unavailable in this build</span>}
            </SettingRow>
            {busy === id && enabled && (
              <p role="status" className="pb-3 text-xs text-ink-soft">Finish signing in to {item.name} in your browser. Keep MyRoom open until you return.</p>
            )}
          </div>
        )
      })}
      {enabled && connected.length > 0 && <SyncPanel connected={connected} accounts={accounts} />}
    </SettingsSection>
  )
}
