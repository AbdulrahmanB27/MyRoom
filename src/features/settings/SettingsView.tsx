import { Download, Keyboard, KeyRound, ScanSearch, ShieldCheck, Upload } from 'lucide-react'
import { useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useModules } from '@/core/registry/useModules'
import { ExtensionStore } from '@/features/extensions/ExtensionStore'
import { OnlineSection } from '@/features/online/OnlineSection'
import { useOnline } from '@/features/online/useOnline'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useCelebrations } from '@/core/settings/celebrations'
import { askEdgeCovers, hasHost } from '@/core/desktop/host'
import { useHostProperties } from '@/core/desktop/hostProperties'
import {
  clampMargin,
  MAX_MARGIN,
  screenMargins,
  setMargins,
  setUnderBars,
  useWallpaperMargins,
} from '@/core/settings/wallpaperMargins'
import { inModuleOrder, useModuleVisibility } from '@/core/settings/moduleVisibility'
import { createSettingsService } from '@/core/settings/settingsService'
import { forgetCompanionKey, getCompanionAuth } from '@/core/storage/companionDetect'
import { formatBytes, getStorageStatus } from '@/core/storage/persistence'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { Button, Input, Kbd, ReorderGrip, SectionHeader, Select, SettingRow, Switch } from '@/design/components'
import { useDragReorder } from '@/design/useDragReorder'
import { cn } from '@/design/cn'
import { useShortcutSheet } from '@/features/keyboard/shortcutSheetStore'
import { RemindersSection } from '@/features/reminders/RemindersSection'
import { AppearanceRow } from './AppearanceRow'
import { DockShortcutRow } from './DockShortcutRow'
import { ModuleSettingsSection } from './ModuleSettingsSection'
import { RoomSection } from './RoomSection'
import { SettingsIndex, SettingsSection, type SettingsIndexEntry } from './SettingsSection'
import { SyncCard } from './SyncCard'
import { UpdatesRow } from './UpdatesRow'
import type { AppSettings, ExportBundle, ModuleManifest, WallpaperMargins } from '@/core/types'
import { DEFAULT_APP_SETTINGS } from '@/core/types'
import { showNotice } from '@/design/dialogs'

const CONFIRM_WORD = 'erase'

/** A line of status with its icon: the icon keeps to the first line however the text wraps. */
function StatusLine({ icon: Icon, iconClassName, children }: {
  icon: ComponentType<{ className?: string }>
  iconClassName?: string
  children: ReactNode
}) {
  return (
    <p className="flex items-start gap-1.5 text-xs text-ink-soft">
      <Icon className={cn('mt-px size-3.5 shrink-0', iconClassName)} />
      <span className="min-w-0">{children}</span>
    </p>
  )
}

/**
 * This device reached a companion over the Wi-Fi with the sync code.
 * Sharing itself is managed on that PC; here the only control is to
 * forget the code (and boot into the prompt again).
 */
function RemoteCompanionRow() {
  function forget() {
    forgetCompanionKey()
    window.location.reload()
  }
  return (
    <SettingRow label="Sync code" description="Sharing and its code are managed in Settings on that PC.">
      <Button size="sm" onClick={forget}>
        <KeyRound className="size-4" /> Forget the code
      </Button>
    </SettingRow>
  )
}

/**
 * Edge space kept clear when the app is a wallpaper, beyond the bars the
 * host already knows about — this screen's own on a wallpaper (what covers
 * a screen's edges is that screen's), the ones for every other screen of
 * this device anywhere else (core/settings/wallpaperMargins). Kept on the
 * device: another PC showing the same room has its own.
 */
function WallpaperMarginsRow() {
  const hosted = useHostProperties((state) => state.hosted)
  const monitor = useHostProperties((state) => state.monitorKey)
  const monitorName = useHostProperties((state) => state.monitorName)
  const value = useWallpaperMargins((state) => screenMargins(state.stored, monitor))
  const [detecting, setDetecting] = useState(false)
  const [found, setFound] = useState<string>()
  const sides: Array<keyof WallpaperMargins> = ['top', 'right', 'bottom', 'left']
  // The desktop app's wallpaper is the only place that can look at the screen's edges.
  const canDetect = hosted && hasHost()

  const change = (margins: WallpaperMargins) => setMargins(monitor, margins)

  async function detect() {
    setDetecting(true)
    setFound(undefined)
    const covers = await askEdgeCovers()
    setDetecting(false)
    if (!covers) {
      setFound('The desktop app didn’t answer — update it to auto-detect.')
      return
    }
    const covered = sides.filter((side) => covers[side] > 0)
    if (covered.length === 0) {
      setFound('Nothing else covers the edges — the taskbar is already handled.')
      return
    }
    change(covers)
    setFound(`Found something along the ${covered.join(', ')} — the margins now keep clear of it.`)
  }

  return (
    <SettingRow
      label="Wallpaper margins"
      description={
        <>
          {monitor
            ? `Pixels kept clear at each edge of this screen${monitorName ? ` (${monitorName})` : ''} when MyRoom is your wallpaper, for docks and info bars.`
            : 'Pixels kept clear at each edge when MyRoom is your wallpaper, for docks and info bars — on every screen of this PC without margins of its own (set those from Settings on that screen’s wallpaper).'}{' '}
          The taskbar is handled on its own. Margins stay on this PC: another one showing the same room keeps its own.
          {found && (
            <span role="status" className="mt-0.5 block text-ink-faint">
              {found}
            </span>
          )}
        </>
      }
    >
      {/* The button under the fields: beside them, the row's text would have no room in the room's overlay. */}
      <span className="flex flex-col items-start gap-2 sm:items-end">
        <span className="flex items-center gap-2">
          {sides.map((side) => (
            <label key={side} className="flex flex-col items-center gap-0.5 text-2xs text-ink-faint capitalize">
              {side}
              <Input
                type="number"
                min={0}
                max={MAX_MARGIN}
                step={1}
                value={value[side]}
                onChange={(event) => change({ ...value, [side]: clampMargin(event.target.value) })}
                aria-label={`${side} margin`}
                className="w-16 px-2 py-1 text-center tabular-nums"
              />
            </label>
          ))}
        </span>
        <span
          data-tip={canDetect ? undefined : 'Works on the wallpaper: open Settings from the room on your desktop'}
          data-tip-align="end"
        >
          <Button size="sm" disabled={!canDetect || detecting} onClick={() => void detect()}>
            <ScanSearch className="size-4" /> {detecting ? 'Looking…' : 'Auto-detect'}
          </Button>
        </span>
      </span>
    </SettingRow>
  )
}

/**
 * Other apps' bars along this screen's edges — PowerToys' dock, say — that
 * Windows keeps windows clear of. The room stops at them too, unless this
 * screen is told not to. Shown while there is one to see, or once told.
 */
function OtherBarsRow() {
  const monitor = useHostProperties((state) => state.monitorKey)
  const bars = useHostProperties((state) => state.bars)
  const under = useWallpaperMargins((state) => state.underBars)
  const taken = (['top', 'right', 'bottom', 'left'] as const).filter((side) => bars[side] > 0)
  if (!monitor || (taken.length === 0 && !under)) return null
  const where = taken.map((side) => `${bars[side]} px at the ${side}`).join(' and ')
  return (
    <SettingRow
      as="label"
      label="Stop at other apps’ bars"
      description={
        taken.length > 0
          ? `Another app’s bar takes ${where} of this screen. Off, the room runs to the edge underneath it.`
          : 'Off: the room runs to the edge of this screen, underneath any bar of another app.'
      }
    >
      <Switch checked={!under} onChange={(stop) => setUnderBars(monitor, !stop)} />
    </SettingRow>
  )
}

/** A module's name with its icon in its accent: the head of its group under Modules. */
function ModuleName({ module }: { module: ModuleManifest }) {
  return (
    <span className="flex items-center gap-2 font-medium">
      <module.icon className="size-4 shrink-0" style={{ color: module.accentColor }} />
      {module.name}
    </span>
  )
}

/**
 * The hub settings surface: app-level settings, the room, every module's
 * own (each under its show-in-the-hub switch), sync and your data — with
 * an index beside the cards where the column is wide enough.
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
  const celebrations = useCelebrations((state) => state.enabled)
  const hiddenModules = useModuleVisibility((state) => state.hiddenModules)
  // Kept while it re-reads after a change, so the switches never blink to disabled.
  const appSettings = useAsyncValue(
    () => createSettingsService(storage).getAppSettings(),
    [storage, version],
    { keepPrevious: true },
  )
  // In the user's module order, which this list sets (drag a grip, or its arrow keys).
  const moduleOrder = useModuleVisibility((state) => state.moduleOrder)
  const online = useOnline()
  const modules = inModuleOrder(
    useModules().filter((module) => module.supportsHub || (module.settings.fields ?? []).length > 0),
    moduleOrder,
    (module) => module.id,
  )
  const moduleById = new Map(modules.map((module) => [module.id, module]))
  const reorder = useDragReorder({
    ids: modules.map((module) => module.id),
    disabled: appSettings === undefined,
    onReorder: (ids) => {
      // Every list of modules follows at once: the dock, the sidebar, Home, 1–9.
      useModuleVisibility.getState().setModuleOrder(ids)
      void updateApp({ moduleOrder: ids })
    },
  })
  const storageStatus = useAsyncValue(() => getStorageStatus(), [])
  const companion = storage.kind === 'companion'
  const remote = companion && getCompanionAuth() === 'remote'
  const showSync = companion && !remote

  const sections: SettingsIndexEntry[] = [
    { id: 'settings-app', label: 'App' },
    { id: 'settings-room', label: 'Room' },
    { id: 'settings-extensions', label: 'Extensions' },
    { id: 'settings-online', label: 'Online services' },
    { id: 'settings-modules', label: 'Modules' },
    { id: 'settings-reminders', label: 'Reminders' },
    ...(showSync ? [{ id: 'settings-sync', label: 'Sync' }] : []),
    { id: 'settings-data', label: 'Your data' },
  ]

  async function updateApp(values: Partial<AppSettings>) {
    await createSettingsService(storage).updateAppSettings(values)
    setVersion((v) => v + 1)
  }

  async function toggleModule(moduleId: string, hide: boolean) {
    // The hub follows at once: a switch moves just this module in or out of the hidden list.
    const { hiddenModules: hiddenNow, setHiddenModules } = useModuleVisibility.getState()
    setHiddenModules(hide ? [...new Set([...hiddenNow, moduleId])] : hiddenNow.filter((id) => id !== moduleId))
    // The lists are read and written in one turn, so a second switch flipped
    // before the first has landed builds on it instead of writing it away.
    await createSettingsService(storage).changeAppSettings((current) => {
      const currentHidden = current.hiddenModules ?? []
      const currentShown = current.shownModules ?? []
      // Both lists move together: hiding always lands in hiddenModules,
      // showing always records an opt-in — so default-off modules stay
      // shown once the user has chosen them.
      return {
        hiddenModules: hide
          ? [...new Set([...currentHidden, moduleId])]
          : currentHidden.filter((id) => id !== moduleId),
        shownModules: hide
          ? currentShown.filter((id) => id !== moduleId)
          : [...new Set([...currentShown, moduleId])],
      }
    })
    setVersion((v) => v + 1)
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

  const lastBackup = appSettings?.lastBackupAt ? new Date(appSettings.lastBackupAt).toLocaleDateString() : 'never'

  return (
    <div className="space-y-6">
      {!embedded && <SectionHeader level="page" title="Settings" />}

      {/* The index needs a wide column — a phone, or the room's narrow overlay, has none. */}
      <div className="@container">
        <div className="@3xl:grid @3xl:grid-cols-[8rem_minmax(0,1fr)] @3xl:gap-8">
          <div className="hidden @3xl:block">
            <SettingsIndex sections={sections} />
          </div>

          <div className="space-y-6">
            <SettingsSection id="settings-app" title="App">
              <AppearanceRow />
              <SettingRow label="Hub opens in" description="On desktop; a phone always opens Simple mode.">
                <Select
                  value={appSettings?.defaultShell ?? DEFAULT_APP_SETTINGS.defaultShell}
                  onChange={(event) => updateApp({ defaultShell: event.target.value as AppSettings['defaultShell'] })}
                  aria-label="Hub opens in"
                  disabled={appSettings === undefined}
                >
                  <option value="room">Room</option>
                  <option value="simple">Simple</option>
                </Select>
              </SettingRow>
              <SettingRow
                as="label"
                label="Celebrations"
                description="A burst of confetti when you complete a task or check off a habit."
              >
                <Switch
                  checked={celebrations}
                  disabled={appSettings === undefined}
                  onChange={(enabled) => {
                    useCelebrations.getState().setEnabled(enabled)
                    void updateApp({ celebrations: enabled })
                  }}
                />
              </SettingRow>
              <WallpaperMarginsRow />
              <OtherBarsRow />
              <DockShortcutRow />
              <SettingRow
                label="Keyboard shortcuts"
                description={
                  <>
                    Every key MyRoom answers to right now — or press <Kbd>?</Kbd> anywhere.
                  </>
                }
              >
                {/* By mouse too, for a pointer-only moment (a touch screen, the room before a click). */}
                <Button size="sm" onClick={() => useShortcutSheet.getState().show()}>
                  <Keyboard className="size-4" /> Show
                </Button>
              </SettingRow>
              <UpdatesRow />
            </SettingsSection>

            <RoomSection id="settings-room" />

            <SettingsSection id="settings-extensions" title="Extension store">
              <ExtensionStore online={online.status?.enabled} />
            </SettingsSection>

            <OnlineSection />

            <SettingsSection
              id="settings-modules"
              title="Modules"
              description="Switch a module off to take it out of the hub — the nav, the room, Home, search and Quick add. Its data and its own page stay. Drag a module by its grip to change the order the dock, the sidebar, Home and the 1–9 keys show them in."
            >
              {reorder.order.map((id) => {
                const module = moduleById.get(id)
                if (!module) return null
                return (
                  <div key={id} {...reorder.itemProps(id)} className="flex items-start gap-2 data-dragging:bg-surface">
                    <ReorderGrip name={module.name} className="mt-3 h-6 w-4" {...reorder.handleProps(id)} />
                    <div className="min-w-0 flex-1">
                      {module.supportsHub ? (
                        <SettingRow as="label" label={<ModuleName module={module} />}>
                          <Switch
                            label={`Show ${module.name} in the hub`}
                            checked={!hiddenModules.includes(module.id)}
                            disabled={appSettings === undefined}
                            onChange={(show) => void toggleModule(module.id, !show)}
                          />
                        </SettingRow>
                      ) : (
                        <div className="py-2.5 text-sm">
                          <ModuleName module={module} />
                        </div>
                      )}
                      {/* Its own settings, under its name. */}
                      <ModuleSettingsSection manifest={module} className="pb-1 pl-6" />
                    </div>
                  </div>
                )
              })}
            </SettingsSection>

            <RemindersSection id="settings-reminders" />

            {showSync && <SyncCard id="settings-sync" onFollowingChange={setFollowing} />}

            <SettingsSection id="settings-data" title="Your data">
              <div className="space-y-1.5 py-2.5">
                {companion ? (
                  <StatusLine icon={ShieldCheck} iconClassName="text-success">
                    {remote
                      ? 'Connected over the Wi-Fi — your data lives in files on the PC that shares this room.'
                      : following
                        ? "Showing another PC's room — its data lives in files on that PC (see Sync)."
                        : 'Connected to the companion — your data lives in files on this PC, shared by every MyRoom surface.'}
                  </StatusLine>
                ) : (
                  <>
                    <p className="text-xs text-ink-soft">Everything lives in this browser (or wallpaper), on this device.</p>
                    {storageStatus?.supported && (
                      <StatusLine icon={ShieldCheck} iconClassName={storageStatus.persisted ? 'text-success' : undefined}>
                        {storageStatus.persisted
                          ? 'Protected from automatic browser cleanup.'
                          : 'The browser may reclaim this space if the disk runs low — installing the app or regular backups protect against that.'}
                        {storageStatus.usageBytes !== undefined && (
                          <span className="text-ink-faint tabular-nums"> Using {formatBytes(storageStatus.usageBytes)}.</span>
                        )}
                      </StatusLine>
                    )}
                  </>
                )}
              </div>
              {remote && <RemoteCompanionRow />}
              <SettingRow
                label="Backup"
                description={
                  <>
                    Every module, link and setting in one file — to move between the browser and the wallpaper, and
                    in case browsing data is ever cleared.
                    <span className="mt-0.5 block text-ink-faint">Last backup: {lastBackup}</span>
                  </>
                }
              >
                <span className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onClick={exportEverything}>
                    <Download className="size-4" /> Export
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => fileInput.current?.click()}>
                    <Upload className="size-4" /> Import
                  </Button>
                </span>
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
              </SettingRow>
              <SettingRow
                label={<span className="text-danger">Clear all data</span>}
                description={`Erases every module's data here, for good. Type “${CONFIRM_WORD}” to enable it.`}
              >
                <span className="flex items-center gap-2">
                  <Input
                    value={confirmText}
                    onChange={(event) => setConfirmText(event.target.value)}
                    placeholder={CONFIRM_WORD}
                    aria-label={`Type ${CONFIRM_WORD} to enable clearing all data`}
                    className="w-28"
                  />
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={confirmText.trim().toLowerCase() !== CONFIRM_WORD || busy}
                    onClick={clearEverything}
                  >
                    Clear
                  </Button>
                </span>
              </SettingRow>
            </SettingsSection>
          </div>
        </div>
      </div>
    </div>
  )
}
