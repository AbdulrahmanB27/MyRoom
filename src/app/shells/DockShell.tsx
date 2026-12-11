import { useCallback, useEffect, useRef, useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { putDockAway, useDockShown } from '@/core/desktop/dockWindow'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { useEscapeLayer } from '@/design/keyboard'
import { ShortcutSheetHost } from '@/features/keyboard/ShortcutSheet'
import { useHubShortcuts } from '@/features/keyboard/useHubShortcuts'
import { QuickAddForm } from '@/features/quickadd/QuickAddDialog'
import { QuickAddHost } from '@/features/quickadd/QuickAddHost'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { ClearDock } from '@/features/room/clear/ClearDock'
import { readClearSettings } from '@/features/room/clear/clearLayout'
import { DASHBOARD_TARGET } from '@/features/room/roomConfig'
import { useRoomConfig, useRoomConfigLoad } from '@/features/room/roomConfigStore'
import { overlayOriginFrom, RoomDashboardOverlay, RoomModuleOverlay, RoomSettingsOverlay } from '@/features/room/RoomOverlay'
import { useRoomGlows } from '@/features/room/useRoomGlows'
import { useShownModules } from '@/features/room/useShownModules'

/** Added: long enough to read "Added to Ideas", and the dock is gone. */
const AWAY_AFTER_MS = 900

/**
 * The dock over your windows (core/desktop/dockWindow): the dock, along
 * the edge clear mode keeps it on, and a line to jot something down in —
 * the keyboard is already in it. Enter adds the line and puts the dock
 * away; Esc or a click beside it puts it away as it is (the line is kept).
 * A module opens over your windows the way it does over the room, at the
 * same addresses, so this is mounted in the room's place.
 */
export function DockShell() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const storage = useStorage()
  const config = useRoomConfig((state) => state.config)
  useRoomConfigLoad(storage, useRemoteChanges((state) => state.settings))
  const glows = useRoomGlows(storage)
  const shownModules = useShownModules()
  const modules = registry.getAll().filter((module) => module.supportsHub)
  const markAdded = useQuickAdd((state) => state.markAdded)
  // How often it has come up: the line is fresh each time, with the keyboard in it.
  const [shown, setShown] = useState(0)
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)

  const section = pathname.split('/')[2] ?? ''
  const module = modules.find((candidate) => candidate.basePath === section)
  const overlayOpen = section === 'dashboard' || section === 'settings' || module !== undefined

  const stay = useCallback(() => clearTimeout(leaving.current), [])
  const away = useCallback(() => {
    stay()
    // Back at its start before it goes, so it never comes up on what was open last time.
    navigate('/room', { replace: true })
    useQuickAdd.getState().hide()
    requestAnimationFrame(() => requestAnimationFrame(putDockAway))
  }, [navigate, stay])
  useDockShown(useCallback(() => setShown((times) => times + 1), []))
  useEscapeLayer(!overlayOpen, away, { level: 'shell' })
  useHubShortcuts({
    prefix: '/room',
    modules: shownModules,
    home: { path: '/room/dashboard', label: 'Dashboard' },
  })

  // Typing on after an add, or reaching for something else: it stays.
  useEffect(() => {
    window.addEventListener('keydown', stay)
    window.addEventListener('pointerdown', stay)
    return () => {
      window.removeEventListener('keydown', stay)
      window.removeEventListener('pointerdown', stay)
      stay()
    }
  }, [stay])

  return (
    <div className="relative h-full overflow-hidden">
      <div aria-hidden className="absolute inset-0 bg-black/40" onClick={away} />
      <div key={shown} inert={overlayOpen} className="dock-window-in pointer-events-none absolute inset-0">
        {config && (
          <ClearDock
            edge={readClearSettings(config).dockEdge}
            modules={shownModules}
            glows={glows}
            showClock
            active={section === 'dashboard' ? DASHBOARD_TARGET : module?.id}
            onOpen={(target, element) => {
              const chosen = modules.find((candidate) => candidate.id === target)
              navigate(`/room/${chosen?.basePath ?? 'dashboard'}`, { state: { origin: overlayOriginFrom(element) } })
            }}
          />
        )}
        {!overlayOpen && (
          <section
            aria-label="Quick add"
            // Esc in the line is done at once, rather than leaving the field first.
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
              event.stopPropagation()
              away()
            }}
            className="pointer-events-auto absolute top-[24%] left-1/2 w-[min(41rem,calc(100%-12rem))] -translate-x-1/2 rounded-2xl border border-line bg-surface p-5 text-ink shadow-lift"
          >
            <QuickAddForm
              onClose={stay}
              onAdded={() => {
                markAdded()
                leaving.current = setTimeout(away, AWAY_AFTER_MS)
              }}
            />
          </section>
        )}
      </div>

      <Routes>
        <Route path="dashboard" element={<RoomDashboardOverlay />} />
        <Route path="settings" element={<RoomSettingsOverlay />} />
        {modules.map((each) => (
          <Route key={each.id} path={`${each.basePath}/*`} element={<RoomModuleOverlay module={each} />} />
        ))}
        <Route path="*" element={null} />
      </Routes>
      <QuickAddHost />
      <ShortcutSheetHost />
    </div>
  )
}
