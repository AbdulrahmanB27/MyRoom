import { AlertTriangle, Download, Keyboard, KeyRound, ShieldCheck, Upload, Wifi } from 'lucide-react'
import { useRef, useState } from 'react'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useCelebrations } from '@/core/settings/celebrations'
import { NO_MARGINS, useWallpaperMargins } from '@/core/settings/wallpaperMargins'
import { effectiveHiddenModules, useModuleVisibility } from '@/core/settings/moduleVisibility'
import { createSettingsService } from '@/core/settings/settingsService'
import { forgetCompanionKey, getCompanionAuth } from '@/core/storage/companionDetect'
import { formatBytes, getStorageStatus } from '@/core/storage/persistence'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { Button, Input, Kbd, Panel, SectionHeader, Select } from '@/design/components'
import { useShortcutSheet } from '@/features/keyboard/shortcutSheetStore'
import { AppearanceRow } from './AppearanceRow'
import { ModuleSettingsSection } from './ModuleSettingsSection'
import { RoomSection } from './RoomSection'
import { SyncCard } from './SyncCard'
import type { AppSettings, ExportBundle, WallpaperMargins } from '@/core/types'
import { DEFAULT_APP_SETTINGS } from '@/core/types'
import { showNotice } from '@/design/dialogs'

const CONFIRM_WORD = 'erase'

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

/**
 * The hub settings surface: app-level settings plus every module's.
 * `embedded`: drawn inside a frame that already says "Settings" (the room's
 * overlay header), so it skips its own page title.
 */
export function SettingsView({ embedded = false }: { embedded?: boolean }) {
  const storage = useStorage()
  const fileInput = useRef<HTMLInputElement>(null)
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  // Whether this PC shows another PC's room (SyncCard finds out).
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
      await showNotice('Import failed', error instanceof Error ? error.message : 'Something went wrong reading that file.')
      setBusy(false)
    }
  }

  async function clearEverything() {
    await storage.clear()
    window.location.reload()
  }

  return (
    <div className="space-y-6">
      {!embedded && (
        <SectionHeader level="page" title="Settings" description="App preferences, module preferences, and your data." />
      )}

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
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5">
          <div>
            <span className="block text-sm">Keyboard shortcuts</span>
            <span className="block text-xs text-ink-soft">
              Every key MyRoom answers to right now — or press <Kbd>?</Kbd> anywhere.
            </span>
          </div>
          {/* By mouse too: Wallpaper Engine gives the room no keyboard. */}
          <Button size="sm" onClick={() => useShortcutSheet.getState().show()}>
            <Keyboard className="size-3.5" /> Show
          </Button>
        </div>
      </Panel>

      <RoomSection />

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

      {storage.kind === 'companion' && getCompanionAuth() !== 'remote' && <SyncCard onFollowingChange={setFollowing} />}

      <Panel className="space-y-3">
        <h3 className="text-sm font-semibold">Your data</h3>
        {storage.kind === 'companion' ? (
          <>
            <p className="flex items-center gap-1.5 text-xs text-ink-soft">
              <ShieldCheck className="size-3.5 shrink-0" style={{ color: 'var(--color-habits)' }} />
              {getCompanionAuth() === 'remote'
                ? 'Connected over the Wi-Fi — data lives in files on the PC that shares this room.'
                : following
                  ? "Showing another PC's room — its data lives in files on that PC (see Sync)."
                  : 'Connected to the companion — data lives in files on this PC, shared by every MyRoom surface.'}
            </p>
            {getCompanionAuth() === 'remote' && <RemoteCompanionRow />}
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
