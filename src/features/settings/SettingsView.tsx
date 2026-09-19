import { AlertTriangle, Download, KeyRound, Link2, RefreshCw, ShieldCheck, Upload, Wifi } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useCelebrations } from '@/core/settings/celebrations'
import { NO_MARGINS, useWallpaperMargins } from '@/core/settings/wallpaperMargins'
import { effectiveHiddenModules, useModuleVisibility } from '@/core/settings/moduleVisibility'
import { createSettingsService } from '@/core/settings/settingsService'
import { forgetCompanionKey, getCompanionAuth } from '@/core/storage/companionDetect'
import {
  getFollow,
  getSharing,
  SharingError,
  updateFollow,
  updateSharing,
  type FollowState,
  type SharingState,
  type SharingUpdate,
} from '@/core/storage/companionSharing'
import { formatBytes, getStorageStatus } from '@/core/storage/persistence'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { Button, Input, Panel, SectionHeader, Select } from '@/design/components'
import { AppearanceRow } from './AppearanceRow'
import { ModuleSettingsSection } from './ModuleSettingsSection'
import type { AppSettings, ExportBundle, WallpaperMargins } from '@/core/types'
import { DEFAULT_APP_SETTINGS } from '@/core/types'

const CONFIRM_WORD = 'erase'

/**
 * Wi-Fi sharing for the companion: off = localhost only; on = other
 * devices on the same network open the shown address, enter the sync
 * password once, and work against this same dataset. Both persist in
 * the companion (companion.json); only this PC can see or change them.
 */
function LanSharingRow() {
  const [state, setState] = useState<SharingState | undefined>()
  const [draft, setDraft] = useState<string | undefined>()
  const [error, setError] = useState<string | undefined>()

  useEffect(() => {
    let cancelled = false
    void getSharing()
      .then((sharing) => {
        if (!cancelled) setState(sharing)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  async function post(update: SharingUpdate) {
    setError(undefined)
    try {
      setState(await updateSharing(update))
      setDraft(undefined)
    } catch (caught) {
      if (caught instanceof SharingError) {
        setError(caught.message)
        return
      }
      // The server rebinds right after a toggle; refresh the state shortly.
      setTimeout(() => {
        void getSharing().then(setState).catch(() => {})
      }, 600)
    }
  }

  function toggle(next: boolean) {
    setState((prev) => (prev ? { ...prev, lan: next } : prev))
    void post({ lan: next })
  }

  function commitPassword() {
    if (draft === undefined || draft.trim() === state?.password) {
      setDraft(undefined)
      return
    }
    void post({ password: draft })
  }

  if (state === undefined) return null
  return (
    <div className="rounded-control bg-surface-2/50 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <div>
          <span className="flex items-center gap-1.5 text-sm">
            <Wifi className="size-3.5" /> Share on this Wi-Fi
          </span>
          <span className="block text-xs text-ink-soft">
            Other devices on your network use this same data once they enter the sync password.
          </span>
        </div>
        <input
          type="checkbox"
          checked={state.lan}
          onChange={(event) => toggle(event.target.checked)}
          aria-label="Share on this Wi-Fi"
          className="size-4 accent-[var(--color-ink)]"
        />
      </div>
      {state.lan && state.urls.length > 0 && (
        <p className="mt-1.5 text-xs text-ink-soft">
          On your phone or another device, open{' '}
          {state.urls.map((url) => (
            <code key={url} className="mr-2 rounded bg-surface-2 px-1.5 py-0.5 tabular-nums">
              {url}
            </code>
          ))}
        </p>
      )}
      {state.lan && state.password !== undefined && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-ink-soft">
            <KeyRound className="size-3.5" /> Sync password
          </span>
          <Input
            value={draft ?? state.password}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitPassword}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
              if (event.key === 'Escape') setDraft(undefined)
            }}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label="Sync password"
            className="max-w-44 font-mono tabular-nums"
          />
          <Button
            size="sm"
            // Keep focus in the field so a half-typed draft is discarded, not committed on blur.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setDraft(undefined)
              void post({ regenerate: true })
            }}
            data-tip="Generate a new password"
          >
            <RefreshCw className="size-3.5" /> New
          </Button>
          <span className="basis-full text-xs text-ink-soft/80">
            Type it once on each device. 8–64 plain characters; changing it signs every other device out until they
            enter the new one.
          </span>
          {error && (
            <span role="alert" className="basis-full text-xs text-[color:var(--color-quotes)]">
              {error}
            </span>
          )}
        </div>
      )}
      {state.restart && <p className="mt-1.5 text-xs text-ink-soft">Restart the MyRoom desktop app to apply.</p>}
    </div>
  )
}

/**
 * Two PCs, one room: this companion can relay everything to another PC's
 * companion (its address + sync password), so the wallpaper, extension
 * and browser here all show that room. Reloads on change — the data
 * source of every open view just moved.
 */
function FollowRow({ onChange }: { onChange: (following: boolean) => void }) {
  const [state, setState] = useState<FollowState | undefined>()
  const [url, setUrl] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  useEffect(() => {
    let cancelled = false
    void getFollow()
      .then((follow) => {
        if (cancelled) return
        setState(follow)
        onChange(follow.url !== null)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [onChange])

  async function apply(target: { url: string; password: string } | null) {
    setBusy(true)
    setError(undefined)
    try {
      await updateFollow(target)
      window.location.reload()
    } catch (caught) {
      setError(caught instanceof SharingError ? caught.message : 'Could not reach the companion.')
      setBusy(false)
    }
  }

  if (state === undefined) return null
  if (state.url) {
    return (
      <div className="rounded-control bg-surface-2/50 px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <div>
            <span className="flex items-center gap-1.5 text-sm">
              <Link2 className="size-3.5" /> Following{' '}
              <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs tabular-nums">{state.url}</code>
            </span>
            <span className="block text-xs text-ink-soft">
              Everything on this PC shows that PC's room. Its data stays there; this PC's own data waits untouched.
            </span>
          </div>
          <Button size="sm" disabled={busy} onClick={() => void apply(null)}>
            Stop following
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-1.5 text-xs text-[color:var(--color-quotes)]">
            {error}
          </p>
        )}
      </div>
    )
  }
  return (
    <form
      className="rounded-control bg-surface-2/50 px-3 py-2.5"
      onSubmit={(event) => {
        event.preventDefault()
        void apply({ url, password })
      }}
    >
      <span className="flex items-center gap-1.5 text-sm">
        <Link2 className="size-3.5" /> Follow another PC's room
      </span>
      <span className="block text-xs text-ink-soft">
        Two PCs, one room: enter the other PC's address and sync password (both shown under "Share on this Wi-Fi"
        there) and this PC's wallpaper, extension and browser all show that room.
      </span>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="192.168.1.20:13180"
          autoComplete="off"
          spellCheck={false}
          aria-label="Other PC's address"
          className="max-w-52 tabular-nums"
        />
        <Input
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="its sync password"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-label="Other PC's sync password"
          className="max-w-44 font-mono"
        />
        <Button type="submit" size="sm" variant="primary" disabled={busy || !url.trim() || !password.trim()}>
          {busy ? 'Connecting…' : 'Follow'}
        </Button>
        {error && (
          <span role="alert" className="basis-full text-xs text-[color:var(--color-quotes)]">
            {error}
          </span>
        )}
      </div>
    </form>
  )
}

/**
 * This device reached a companion over the Wi-Fi with the sync password.
 * Sharing itself is managed on that PC; here the only control is to
 * forget the password (and boot into the prompt again).
 */
function RemoteCompanionRow() {
  function forget() {
    forgetCompanionKey()
    window.location.reload()
  }
  return (
    <div className="rounded-control bg-surface-2/50 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <div>
          <span className="flex items-center gap-1.5 text-sm">
            <Wifi className="size-3.5" /> Shared room on{' '}
            <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs tabular-nums">{window.location.host}</code>
          </span>
          <span className="block text-xs text-ink-soft">
            Sharing and the sync password are managed in Settings on that PC.
          </span>
        </div>
        <Button size="sm" onClick={forget}>
          <KeyRound className="size-3.5" /> Forget password
        </Button>
      </div>
    </div>
  )
}

/**
 * Edge space kept clear when the app is a wallpaper, beyond the bars the
 * host already knows about. Lives in app settings so every surface shares
 * it; the store applies it live.
 */
function WallpaperMarginsRow({
  value,
  disabled,
  onChange,
}: {
  value: WallpaperMargins
  disabled: boolean
  onChange: (margins: WallpaperMargins) => void
}) {
  const sides: Array<keyof WallpaperMargins> = ['top', 'right', 'bottom', 'left']
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2.5">
      <div>
        <span className="block text-sm">Wallpaper margins</span>
        <span className="block text-xs text-ink-soft">
          Pixels kept clear at each edge when MyRoom is your wallpaper — for docks and info bars that cover the
          screen. The taskbar is handled on its own.
        </span>
      </div>
      <div className="flex items-center gap-2">
        {sides.map((side) => (
          <label key={side} className="flex flex-col items-center gap-0.5 text-[10px] uppercase tracking-wide text-ink-soft">
            {side}
            <Input
              type="number"
              min={0}
              max={600}
              step={1}
              value={value[side]}
              disabled={disabled}
              onChange={(event) => {
                const next = Math.max(0, Math.min(600, Math.round(Number(event.target.value) || 0)))
                onChange({ ...value, [side]: next })
              }}
              aria-label={`${side} margin`}
              className="w-16 px-2 py-1 text-center tabular-nums"
            />
          </label>
        ))}
      </div>
    </div>
  )
}

/** The hub settings surface: app-level settings plus every module's. */
export function SettingsView() {
  const storage = useStorage()
  const fileInput = useRef<HTMLInputElement>(null)
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  // While following another PC there is nothing of this PC's to share.
  const [following, setFollowing] = useState(false)
  const margins = useWallpaperMargins((state) => state.margins)
  const appSettings = useAsyncValue(
    () => createSettingsService(storage).getAppSettings(),
    [storage, version],
  )
  const modules = registry.getAll()
  const storageStatus = useAsyncValue(() => getStorageStatus(), [])

  async function updateApp(values: Partial<AppSettings>) {
    await createSettingsService(storage).updateAppSettings(values)
    setVersion((v) => v + 1)
  }

  async function toggleModule(moduleId: string, hide: boolean) {
    const currentHidden = appSettings?.hiddenModules ?? []
    const currentShown = appSettings?.shownModules ?? []
    // Both lists move together: hiding always lands in hiddenModules,
    // showing always records an opt-in — so default-off modules stay
    // shown once the user has chosen them.
    const hiddenModules = hide
      ? [...new Set([...currentHidden, moduleId])]
      : currentHidden.filter((id) => id !== moduleId)
    const shownModules = hide
      ? currentShown.filter((id) => id !== moduleId)
      : [...new Set([...currentShown, moduleId])]
    useModuleVisibility.getState().setHiddenModules(
      effectiveHiddenModules({ hiddenModules, shownModules }, registry.getAll()),
    )
    await updateApp({ hiddenModules, shownModules })
  }

  async function exportEverything() {
    setBusy(true)
    try {
      const bundle = await storage.exportData()
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `myroom-backup-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
      URL.revokeObjectURL(url)
      await updateApp({ lastBackupAt: new Date().toISOString() })
    } finally {
      setBusy(false)
    }
  }

  async function importEverything(file: File) {
    setBusy(true)
    try {
      const bundle = JSON.parse(await file.text()) as ExportBundle
      if (bundle.format !== 'myroom-export') throw new Error('not a MyRoom backup file')
      await storage.importData(bundle, 'merge')
      window.location.reload()
    } catch (error) {
      window.alert(`Import failed: ${error instanceof Error ? error.message : 'unknown error'}`)
      setBusy(false)
    }
  }

  async function clearEverything() {
    await storage.clear()
    window.location.reload()
  }

  return (
    <div className="space-y-6">
      <SectionHeader title="Settings" description="App preferences, module preferences, and your data." />

      <Panel className="space-y-1">
        <h3 className="mb-1 text-sm font-semibold">App</h3>
        <AppearanceRow />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5">
          <div>
            <span className="block text-sm">Hub opens in</span>
            <span className="block text-xs text-ink-soft">On desktop; mobile always opens Simple mode.</span>
          </div>
          <Select
            value={appSettings?.defaultShell ?? DEFAULT_APP_SETTINGS.defaultShell}
            onChange={(event) => updateApp({ defaultShell: event.target.value as AppSettings['defaultShell'] })}
            aria-label="Default shell"
            disabled={appSettings === undefined}
          >
            <option value="room">Room</option>
            <option value="simple">Simple</option>
          </Select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5">
          <div>
            <span className="block text-sm">Celebrations</span>
            <span className="block text-xs text-ink-soft">
              A burst of confetti when you complete a task or check off a habit.
            </span>
          </div>
          <input
            type="checkbox"
            checked={appSettings?.celebrations !== false}
            disabled={appSettings === undefined}
            onChange={(event) => {
              useCelebrations.getState().setEnabled(event.target.checked)
              void updateApp({ celebrations: event.target.checked })
            }}
            aria-label="Celebrations"
            className="size-4 accent-[var(--color-ink)]"
          />
        </div>
        <WallpaperMarginsRow
          // The store is the live value (it applies instantly and follows other windows);
          // the fields stay enabled while a save is in flight.
          value={{ ...NO_MARGINS, ...margins }}
          disabled={false}
          onChange={(wallpaperMargins) => {
            useWallpaperMargins.getState().setMargins(wallpaperMargins)
            void updateApp({ wallpaperMargins })
          }}
        />
      </Panel>

      <Panel className="space-y-1">
        <h3 className="mb-1 text-sm font-semibold">Modules</h3>
        <p className="text-xs text-ink-soft">
          Hidden modules disappear from the hub — nav, room hotspots, widgets, search, quick add. Their data and
          standalone pages stay untouched.
        </p>
        {modules
          .filter((module) => module.supportsHub)
          .map((module) => {
            const hidden = appSettings
              ? effectiveHiddenModules(appSettings, [module]).includes(module.id)
              : false
            return (
              <div key={module.id} className="flex items-center justify-between gap-6 py-2">
                <span className="flex items-center gap-2 text-sm">
                  <module.icon className="size-4" style={{ color: module.accentColor }} />
                  {module.name}
                </span>
                <input
                  type="checkbox"
                  checked={!hidden}
                  disabled={appSettings === undefined}
                  onChange={(event) => void toggleModule(module.id, !event.target.checked)}
                  aria-label={`Show ${module.name} in the hub`}
                  className="size-4 accent-[var(--color-ink)]"
                />
              </div>
            )
          })}
      </Panel>

      <Panel className="space-y-3">
        <h3 className="text-sm font-semibold">Your data</h3>
        {storage.kind === 'companion' ? (
          <>
            <p className="flex items-center gap-1.5 text-xs text-ink-soft">
              <ShieldCheck className="size-3.5 shrink-0" style={{ color: 'var(--color-habits)' }} />
              {getCompanionAuth() === 'remote'
                ? 'Connected over the Wi-Fi — data lives in files on the PC that shares this room.'
                : following
                  ? "Connected to the companion — relaying another PC's room."
                  : 'Connected to the companion — data lives in files on this PC, shared by every MyRoom surface.'}
            </p>
            {getCompanionAuth() === 'remote' ? (
              <RemoteCompanionRow />
            ) : (
              <>
                {!following && <LanSharingRow />}
                <FollowRow onChange={setFollowing} />
              </>
            )}
          </>
        ) : (
          <p className="text-xs text-ink-soft">
            Everything lives locally in this browser (or wallpaper). Backups carry all modules, links, and settings in
            one file — the way to move data between the browser and the wallpaper, and your insurance if browsing data
            ever gets cleared.
          </p>
        )}
        {storageStatus?.supported && (
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-soft">
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: storageStatus.persisted ? 'var(--color-habits)' : undefined }}
            />
            {storageStatus.persisted
              ? 'Protected from automatic browser cleanup.'
              : 'The browser may reclaim this space if disk runs low — installing the app or regular backups protect against that.'}
            {storageStatus.usageBytes !== undefined && (
              <span className="text-ink-soft/70 tabular-nums">Using {formatBytes(storageStatus.usageBytes)}.</span>
            )}
            <span className="text-ink-soft/70">
              Last backup:{' '}
              {appSettings?.lastBackupAt ? new Date(appSettings.lastBackupAt).toLocaleDateString() : 'never'}
            </span>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={exportEverything}>
            <Download className="size-4" /> Export everything
          </Button>
          <Button disabled={busy} onClick={() => fileInput.current?.click()}>
            <Upload className="size-4" /> Import backup
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void importEverything(file)
              event.target.value = ''
            }}
          />
        </div>
        <div className="mt-2 border-t border-line pt-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[color:var(--color-quotes)]">
            <AlertTriangle className="size-3.5" /> Danger zone
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              placeholder={`Type "${CONFIRM_WORD}" to enable`}
              aria-label="Confirm clearing all data"
              className="max-w-52"
            />
            <Button
              variant="subtle"
              disabled={confirmText.trim().toLowerCase() !== CONFIRM_WORD || busy}
              onClick={clearEverything}
              className="text-[color:var(--color-quotes)]"
            >
              Clear all data
            </Button>
          </div>
        </div>
      </Panel>

      {modules
        .filter((module) => (module.settings.fields ?? []).length > 0)
        .map((module) => (
          <Panel key={module.id}>
            <ModuleSettingsSection manifest={module} />
          </Panel>
        ))}
    </div>
  )
}
