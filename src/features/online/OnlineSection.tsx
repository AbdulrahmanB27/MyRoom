import { useState, type FormEvent } from 'react'
import { CalendarDays, CheckSquare, ListChecks, Radio, Tv } from 'lucide-react'
import { Button, Input, Select, SettingRow, Switch } from '@/design/components'
import { SettingsSection } from '@/features/settings/SettingsSection'
import { SyncPanel } from '@/features/syncProviders/SyncPanel'
import { onlineApi, providerIds, type Login, type LoginMode, type OnlineStatus, type Provider } from './client'
import { changeOnline, refreshOnline, useOnline } from './useOnline'

const providers = {
  google: {
    name: 'Google Calendar & Tasks', icon: CalendarDays,
    description: 'Link a calendar or task list and review changes in both directions.',
    setup: 'Use a Google Desktop app client with Calendar and Tasks APIs enabled. Sign in through your browser.',
  },
  microsoft: {
    name: 'Microsoft To Do', icon: CheckSquare,
    description: 'Sync tasks, including the list selected in Samsung Reminder.',
    setup: 'Register a Microsoft mobile and desktop application with the http://localhost redirect and delegated Tasks.ReadWrite and User.Read permissions.',
  },
  todoist: {
    name: 'Todoist', icon: ListChecks,
    description: 'Link tasks from a project you choose.',
    setup: 'Use a personal Todoist API token or an OAuth app with the http://localhost:13181 redirect.',
  },
  twitch: {
    name: 'Twitch', icon: Radio,
    description: 'Public channels and your broadcaster stats in Twitch Analytics.',
    setup: 'Use a Twitch public client ID. Approve the device sign-in in your browser.',
  },
  youtube: {
    name: 'YouTube', icon: Tv,
    description: 'Public channels and your YouTube Stats creator report.',
    setup: 'Use a Google Desktop app client with YouTube Data API v3 and YouTube Analytics enabled. A YouTube API key allows public lookups only.',
  },
}

function SignIn({ provider, onConnect, busy }: { provider: Provider; onConnect: (login: Login) => void; busy: boolean }) {
  const [mode, setMode] = useState<LoginMode>(provider === 'todoist' ? 'token' : 'oauth')
  const needsId = mode === 'oauth' || provider === 'twitch'
  const needsSecret = mode === 'oauth' && (provider === 'google' || provider === 'youtube' || provider === 'todoist')

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '').trim() || undefined
    const login = { provider, mode, clientId: field('clientId'), clientSecret: field('clientSecret'), token: field('token') }
    // Never leave credentials in a draft, URL, React state or a saved settings record.
    event.currentTarget.reset()
    onConnect(login)
  }

  return (
    <div className="mb-4 space-y-3 rounded-panel bg-surface-2 p-4">
      <p className="text-xs leading-relaxed text-ink-soft">{providers[provider].setup}</p>
      <label className="block space-y-1 text-xs">
        <span>Connection method</span>
        <Select value={mode} onChange={event => setMode(event.target.value as LoginMode)} disabled={busy}>
          <option value="oauth">Browser sign-in</option>
          {provider === 'youtube' && <option value="key">API key for public stats</option>}
          <option value="token">{provider === 'todoist' ? 'Personal API token' : 'Access token'}</option>
        </Select>
      </label>
      <form key={mode} onSubmit={connect} autoComplete="off" className="space-y-3">
        {needsId && <label className="block text-xs">Client ID<Input name="clientId" required autoComplete="off" className="mt-1 w-full" /></label>}
        {needsSecret && <label className="block text-xs">Client secret<Input name="clientSecret" type="password" required autoComplete="off" className="mt-1 w-full" /></label>}
        {mode !== 'oauth' && (
          <label className="block text-xs">
            {mode === 'key' ? 'API key' : 'Access token'}
            <Input name="token" type="password" required autoComplete="off" className="mt-1 w-full" />
          </label>
        )}
        {mode === 'token' && <p className="text-xs text-ink-soft">Manual tokens must be replaced when they expire.</p>}
        <Button type="submit" disabled={busy} variant="primary" size="sm">
          {busy ? 'Connecting…' : mode === 'oauth' ? 'Sign in with browser' : 'Verify and connect'}
        </Button>
      </form>
    </div>
  )
}

const syncIds = ['google', 'microsoft', 'todoist'] as const

export function OnlineSection() {
  const { status, error } = useOnline()
  const [open, setOpen] = useState<Provider>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const enabled = !!status?.enabled
  const connected = syncIds.filter(id => status?.providers[id]?.connected)
  const accounts = Object.fromEntries(connected.map(id => [id, status?.providers[id]?.account]))

  async function change(action: () => Promise<OnlineStatus>) {
    if (busy) return
    setBusy(true)
    setFailure('')
    try {
      const next = await action()
      changeOnline(next)
      setOpen(undefined)
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : 'Could not update the connection. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const unavailable = status === undefined ? 'Checking this device…'
    : status === null ? 'Open Settings in MyRoom for Windows on the PC where you want to connect.'
    : !status.installed ? 'Run the Windows installer again and include Online connections.'
    : undefined

  return (
    <SettingsSection id="settings-online" title="Online services">
      <SettingRow as="label" label="Allow online connections"
        description={unavailable ?? 'Off by default on each PC. Controls linked services and creator reports. Wi-Fi sharing, updates and weather have separate settings.'}>
        <Switch checked={enabled} disabled={busy || !status?.installed} onChange={value => void change(() => onlineApi.enable(value))} />
      </SettingRow>
      {error && <p role="alert" className="py-2 text-sm text-danger">{error} <Button size="sm" onClick={() => void refreshOnline()}>Retry</Button></p>}
      {failure && <p role="alert" className="py-2 text-sm text-danger">{failure}</p>}
      {(enabled || Object.keys(status?.providers ?? {}).length > 0) && (
        <p className="py-3 text-xs leading-relaxed text-ink-soft">
          Turning this off pauses access. Disconnect to remove a saved login from this PC.
          Creator reports require their extension in the extension store.
        </p>
      )}
      {providerIds.map(id => {
        const account = status?.providers[id]
        if (!enabled && !account?.connected) return null
        const item = providers[id]
        return (
          <div key={id}>
            <SettingRow label={<span className="flex items-center gap-2 font-medium"><item.icon className="size-4" />{item.name}</span>}
              description={account?.connected ? (account.mode === 'key' ? 'Connected for public lookups' : 'Connected on this PC') : item.description}>
              {account?.connected ? (
                <Button size="sm" disabled={busy} onClick={() => void change(() => onlineApi.disconnect(id))}>Disconnect</Button>
              ) : (
                <Button size="sm" aria-expanded={open === id} disabled={busy} onClick={() => { setFailure(''); setOpen(open === id ? undefined : id) }}>
                  {open === id ? 'Cancel' : 'Connect'}
                </Button>
              )}
            </SettingRow>
            {enabled && open === id && !account?.connected && (
              <SignIn provider={id} busy={busy} onConnect={input => void change(() => onlineApi.connect(input))} />
            )}
          </div>
        )
      })}
      {enabled && connected.length > 0 && <SyncPanel connected={connected} accounts={accounts} />}
    </SettingsSection>
  )
}
