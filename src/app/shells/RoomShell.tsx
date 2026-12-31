import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useHosted } from '@/core/desktop/hostProperties'
import { useLiveWallpaper } from '@/core/desktop/liveWallpaper'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useDayPhase } from '@/core/theme/useDayPhase'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { cn } from '@/design/cn'
import { ShortcutSheetHost } from '@/features/keyboard/ShortcutSheet'
import { useHubShortcuts } from '@/features/keyboard/useHubShortcuts'
import { QuickAddHost } from '@/features/quickadd/QuickAddHost'
import { RemindersHost } from '@/features/reminders/RemindersHost'
import { ClearBackdrop } from '@/features/room/clear/ClearBackdrop'
import { readClearSettings } from '@/features/room/clear/clearLayout'
import { ClearRoom } from '@/features/room/clear/ClearRoom'
import { backdropPending, rememberRoomBackground, unmarkBackdrop } from '@/features/room/clear/useClearBackdrop'
import { overlayOriginFrom, RoomDashboardOverlay, RoomModuleOverlay, RoomSettingsOverlay, type OverlayOrigin } from '@/features/room/RoomOverlay'
import { LiveWallpaperLayer } from '@/features/room/LiveWallpaperLayer'
import { RoomClock } from '@/features/room/RoomClock'
import { RoomControls } from '@/features/room/RoomControls'
import { useInstalledRoom } from '@/features/room/installedRooms'
import { RoomEditor } from '@/features/room/RoomEditor'
import { RoomPreview } from '@/features/room/RoomPreview'
import { faceInk, type FaceMaterial } from '@/features/room/faces'
import { RoomSceneLayer } from '@/features/room/RoomSceneLayer'
import { useRoomScene } from '@/features/room/roomScene'
import { defaultRoomConfig, heldPhase, phaseScrims, resolveWallpaper, roomPhase } from '@/features/room/presets'
import { clipPathOf, shapeOf, svgPointsOf, withinBox } from '@/features/room/polygon'
import { anchorOf, DASHBOARD_TARGET, type QuadPoint, type RoomConfig, type RoomHotspot } from '@/features/room/roomConfig'
import { saveRoomConfig, updateRoomConfig, useRoomConfig, useRoomConfigLoad } from '@/features/room/roomConfigStore'
import { getRoomTarget, getRoomTargets, type RoomTarget } from '@/features/room/targets'
import { useAutoWeather } from '@/features/room/useAutoWeather'
import { useRoomCards } from '@/features/room/useRoomCards'
import { GLOW_REASON, useRoomGlows } from '@/features/room/useRoomGlows'
import { useRoomStage } from '@/features/room/useRoomStage'
import { useShownModules } from '@/features/room/useShownModules'
import { useTaskbarLook } from '@/features/room/useTaskbarLook'
import { FULL_SCENE_KINDS, WeatherLayer } from '@/features/room/WeatherLayer'
import type { RoomCardContent } from '@/core/types'

/**
 * Live cards shipped, then were retired by the owner (2026-07-17): text
 * chips never sat right over arbitrary artwork. The chips — HotspotCard,
 * and useRoomCards here — stay dormant behind this flag rather than
 * deleted; flip it to revisit the idea. Where the artwork is known, the
 * idea lives on: a 3D room writes each module's widget on its own object
 * and the modules' roomCard lines on its monitor (RoomFaces).
 */
const LIVE_CARDS = false

/**
 * Live text pinned onto a hotspot (roomCard capability). Deliberately a
 * badged MyRoom chip — module icon + accent — rather than fake artwork:
 * hotspots are user-drawn regions over ANY wallpaper, so the card must
 * read as UI that belongs to the app, not as part of a picture it may
 * not match.
 */
function HotspotCard({ card, target }: { card: RoomCardContent; target: RoomTarget }) {
  const length = card.text.length
  // Font scales with the hotspot itself (cqw); longer quotes step down and clamp.
  const fontSize = length > 240 ? '4.5cqw' : length > 120 ? '5.5cqw' : length > 60 ? '7cqw' : '8.5cqw'
  const clamp = length > 240 ? 'line-clamp-6' : length > 120 ? 'line-clamp-5' : 'line-clamp-4'
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 flex items-center justify-center p-[7%]"
    >
      <span
        className="max-h-full min-w-0 overflow-hidden rounded-lg bg-[rgb(246_239_223/0.94)] px-[5%] py-[4%] text-center shadow-[0_2px_10px_rgb(0_0_0/0.25)]"
        style={{ borderTop: `2px solid ${target.accent}` }}
      >
        <target.icon
          className="mx-auto mb-[2%]"
          style={{ color: target.accent, width: 'clamp(10px, 7cqw, 16px)', height: 'clamp(10px, 7cqw, 16px)' }}
        />
        <span
          className={cn('font-display block leading-snug text-balance text-[#4a3a24]', clamp)}
          style={{ fontSize: `clamp(9px, ${fontSize}, 21px)` }}
        >
          {card.text}
        </span>
        {card.attribution && (
          <span
            className="mt-[2%] block truncate text-[#6e5c42]"
            style={{ fontSize: `clamp(8px, 3.5cqw, 13px)` }}
          >
            {card.attribution}
          </span>
        )}
      </span>
    </span>
  )
}

/**
 * A hint at rest is one quiet warm line round the object, the same for
 * every hotspot, so seven of them don't read as coloured debug boxes over
 * the picture; the module's colour and its glow come only when one is
 * pointed at or focused — or while the module lights it for today
 * (roomGlow), which keeps its accent softly pulsing.
 */
const HINT_STROKE = 'rgb(243 231 211 / 0.4)'

/** The name under a hotspot, shown on hover and focus — and why it glows, when it does. */
function HotspotLabel({ name, lit, within }: { name: string; lit: boolean; within?: boolean }) {
  return (
    <span
      className={cn(
        'pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-2.5 py-1',
        'text-2xs font-medium tracking-wide whitespace-nowrap text-room-ink',
        'opacity-0 transition-opacity duration-150 group-hover:opacity-100',
        within ? 'group-has-[:focus-visible]:opacity-100' : 'group-focus-visible:opacity-100',
      )}
    >
      {name}
      {lit && <span className="text-room-ink-soft"> · {GLOW_REASON}</span>}
    </span>
  )
}

/**
 * A shaped hotspot: the click area is the polygon itself (clip-path on
 * the button clips hit-testing too), and the hover glow — the keyboard's
 * ring too, as on a rectangle — is an SVG polygon that hugs the object,
 * no rectangle in sight.
 */
function ShapedHotspotButton({ hotspot, shape, showHint, glow, bare, onOpen }: {
  hotspot: RoomHotspot
  shape: QuadPoint[]
  showHint: boolean
  glow?: string
  bare?: boolean
  onOpen: (origin: OverlayOrigin) => void
}) {
  const target = getRoomTarget(hotspot.target)
  if (!target) return null
  const accent = glow ?? target.accent
  const within = withinBox(shape, hotspot)
  const points = svgPointsOf(within)
  return (
    <span
      data-room-anchor={anchorOf(hotspot)}
      className="group pointer-events-none absolute"
      style={{
        left: `${hotspot.x}%`,
        top: `${hotspot.y}%`,
        width: `${hotspot.w}%`,
        height: `${hotspot.h}%`,
      }}
    >
      <button
        type="button"
        onClick={(event) => onOpen(overlayOriginFrom(event.currentTarget))}
        aria-label={`${bare ? 'Preview' : 'Open'} ${target.name}${glow ? ` — ${GLOW_REASON}` : ''}`}
        className="pointer-events-auto absolute inset-0 outline-none"
        style={{ clipPath: clipPathOf(within) }}
      />
      {showHint && !glow && (
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible transition-opacity duration-300 group-hover:opacity-0 group-has-[:focus-visible]:opacity-0"
        >
          <polygon
            points={points}
            fill="none"
            stroke={HINT_STROKE}
            strokeWidth={1.5}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {/* The glow is the <svg>'s own filter: Chrome draws no CSS filter on a shape inside one. */}
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className={cn(
          'absolute inset-0 h-full w-full overflow-visible transition-opacity duration-300',
          bare && 'hidden',
          'group-hover:opacity-100 group-has-[:focus-visible]:opacity-100',
          glow ? 'room-glow-pulse opacity-50 group-hover:animate-none group-has-[:focus-visible]:animate-none' : 'opacity-0',
        )}
        style={{
          filter: `drop-shadow(0 0 4px color-mix(in srgb, ${accent} 60%, transparent)) drop-shadow(0 0 12px color-mix(in srgb, ${accent} 45%, transparent))`,
        }}
      >
        <polygon
          points={points}
          fill={accent}
          fillOpacity={0.1}
          stroke={accent}
          strokeWidth={2}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <HotspotLabel name={target.name} lit={!!glow} within />
    </span>
  )
}

function HotspotButton({ hotspot, showHint, glow, card, bare, onOpen }: {
  hotspot: RoomHotspot
  showHint: boolean
  /** Live tint from the module (roomGlow capability); keeps the outline softly visible. */
  glow?: string
  /** Live text from the module (roomCard capability), pinned onto the region. */
  card?: RoomCardContent
  /**
   * No outline, hint or glow drawn: a 3D room's objects are what is
   * pointed at (they brighten themselves), so its hotspots are only where
   * the keyboard lands — and, where the scene can't run, plain places to click.
   */
  bare?: boolean
  onOpen: (origin: OverlayOrigin) => void
}) {
  const target = getRoomTarget(hotspot.target)
  if (!target) return null
  const shape = shapeOf(hotspot)
  if (shape) {
    return <ShapedHotspotButton hotspot={hotspot} shape={shape} showHint={showHint} glow={glow} bare={bare} onOpen={onOpen} />
  }
  const accent = glow ?? target.accent
  return (
    <button
      type="button"
      onClick={(event) => onOpen(overlayOriginFrom(event.currentTarget))}
      aria-label={`${bare ? 'Preview' : 'Open'} ${target.name}${glow ? ` — ${GLOW_REASON}` : ''}`}
      data-room-anchor={anchorOf(hotspot)}
      className="group absolute rounded-xl outline-none focus-visible:opacity-100"
      style={{
        left: `${hotspot.x}%`,
        top: `${hotspot.y}%`,
        width: `${hotspot.w}%`,
        height: `${hotspot.h}%`,
        containerType: 'size',
      }}
    >
      {card && <HotspotCard card={card} target={target} />}
      {showHint && !glow && (
        <span
          aria-hidden
          className="absolute inset-0 rounded-xl border-[1.5px] transition-opacity duration-300 group-hover:opacity-0 group-focus-visible:opacity-0"
          style={{ borderColor: HINT_STROKE }}
        />
      )}
      <span
        aria-hidden
        className={cn(
          'absolute inset-0 rounded-xl border-2 transition-opacity duration-300',
          bare && 'hidden',
          'group-hover:opacity-100 group-focus-visible:opacity-100',
          glow ? 'room-glow-pulse opacity-50 group-hover:animate-none group-focus-visible:animate-none' : 'opacity-0',
        )}
        style={{
          borderColor: accent,
          boxShadow: `0 0 22px 2px color-mix(in srgb, ${accent} 45%, transparent), inset 0 0 18px color-mix(in srgb, ${accent} 18%, transparent)`,
        }}
      />
      <HotspotLabel name={target.name} lit={!!glow} />
    </button>
  )
}

/**
 * Room mode: the wallpaper IS the interface. A full-bleed image (preset
 * or user-supplied) with interactive hotspot regions mapped onto it that
 * open modules as floating overlays. Designed to be the desktop's
 * wallpaper (the desktop app, docs/COMPANION.md). In clear mode the
 * room draws no picture of its own: the desktop's wallpaper shows behind
 * the modules, laid out as glass tiles, a dock or widget cards
 * (src/features/room/clear) — same overlays, same keys.
 */
export function RoomShell() {
  const navigate = useNavigate()
  const { pathname, state } = useLocation()
  const storage = useStorage()
  // Shared with Settings → Room and the editor, so a change there shows here at once.
  const config = useRoomConfig((state) => state.config)
  const hosted = useHosted()
  const liveWallpaper = useLiveWallpaper(hosted !== false)
  const livePackage = hosted && liveWallpaper?.enabled ? liveWallpaper.wallpaper : null
  const checkingWallpaper = liveWallpaper === undefined || (liveWallpaper?.enabled && hosted === undefined)
  const [editing, setEditing] = useState(false)
  const glows = useRoomGlows(storage)
  const cards = useRoomCards(storage, LIVE_CARDS)
  // The boot hint said "clear": hold a see-through blank, not a dark one.
  const [bootClear] = useState(backdropPending)

  // The room's config, reloaded when another window (the desktop app's
  // window, where editing is comfortable) saves it, and tried until it
  // comes: another PC's room can be out of reach for a while.
  const settingsRevision = useRemoteChanges((state) => state.settings)
  const waiting = useRoomConfigLoad(storage, settingsRevision)

  const appHidden = useModuleVisibility((state) => state.hiddenModules)

  // A 3D room whose files the installer left out is shown on the first preset instead.
  const effectiveConfig = useInstalledRoom(config ?? defaultRoomConfig)
  const clearSettings = readClearSettings(effectiveConfig)
  const clear = clearSettings.background === 'clear'
  // Clear mode has no artwork to light: no day phases, no weather, no polling for either.
  // Otherwise the hour is the clock's, or the one the room was set to (Set time of day).
  const clockPhase = useDayPhase(effectiveConfig.followDaylight && !clear && !livePackage)
  const phase = clear ? undefined : roomPhase(effectiveConfig, clockPhase)
  // The taskbar and Start menu in the room's colours (desktop app + Windhawk; nothing elsewhere).
  useTaskbarLook(config === null || livePackage ? null : effectiveConfig, clear, clearSettings.glass)
  const wallpaper = resolveWallpaper(effectiveConfig, phase)
  const scrim = phase && !wallpaper.phaseArt ? phaseScrims[phase] : undefined
  // Clear mode measures the stage too: undragged tiles sit where the hotspots are.
  const { containerRef, stage, stageStyle } = useRoomStage(wallpaper.aspect, !clear && wallpaper.scene?.kind === 'baked')
  const modules = registry.getAll().filter((module) => module.supportsHub)
  // What 1–9 open: the modules this room shows, in the user's module order.
  const shownModules = useShownModules()
  const section = pathname.split('/')[2] ?? ''
  const overlayOpen =
    section === 'dashboard' || section === 'settings' || modules.some((module) => module.basePath === section)
  // A 3D room's camera goes up to the object whose module is open, and it stops drawing under one at full screen.
  const openTarget = section === 'dashboard' ? DASHBOARD_TARGET : modules.find((module) => module.basePath === section)?.id
  const covered = useRoomScene((state) => state.covered)
  // While a 3D room draws, its objects are what the pointer is on: the hotspots stand back.
  const sceneLive = useRoomScene((state) => state.live)
  // A close-up is another view of /room. Keep the widget mounted and let browser Back zoom out.
  const { roomPreview: previewId, fromPanel } = (state ?? {}) as { roomPreview?: string; fromPanel?: boolean }
  const panels = useRoomScene((scene) => scene.panels)
  const preview = !clear && !overlayOpen && sceneLive && wallpaper.scene && previewId && panels[previewId] && !appHidden.includes(previewId)
    ? getRoomTarget(previewId)
    : undefined
  const inspect = (target: string) => navigate('/room', { state: { roomPreview: target, fromPanel }, replace: !!preview })
  const leavePreview = () => fromPanel ? navigate('/room', { replace: true }) : navigate(-1)
  const openTargetOf = (target: string, origin?: OverlayOrigin) =>
    navigate(target === DASHBOARD_TARGET ? '/room/dashboard' : `/room/${registry.get(target)?.basePath ?? target}`, {
      state: { origin },
      replace: !!preview,
    })
  const selectObject = (target: string, origin: OverlayOrigin) =>
    sceneLive && panels[target] ? inspect(target) : openTargetOf(target, origin)
  const showClock = effectiveConfig.showClock ?? true
  // A room with faces tells the time on its monitor's own (RoomFaces).
  const clockHotspot =
    showClock && !wallpaper.faces
      ? effectiveConfig.hotspots.find((hotspot) => hotspot.target === DASHBOARD_TARGET)
      : undefined
  // Weather: explicit mode wins; unset falls to the wallpaper's own
  // default, if it has one. A condition the artwork doesn't support
  // clamps to that default too.
  const weatherMode = effectiveConfig.weatherMode
  const autoKind = useAutoWeather(weatherMode === 'auto' && !clear && !livePackage, effectiveConfig.weatherLat, effectiveConfig.weatherLon)
  const supportedKinds = wallpaper.weather?.supported ?? FULL_SCENE_KINDS
  const requestedKind =
    weatherMode === 'auto' ? autoKind : weatherMode === 'off' ? undefined : (weatherMode ?? wallpaper.weather?.default)
  const weatherKind =
    requestedKind === undefined
      ? undefined
      : supportedKinds.includes(requestedKind)
        ? requestedKind
        : wallpaper.weather?.default

  useHubShortcuts({
    prefix: '/room',
    modules: shownModules,
    home: { path: '/room/dashboard', label: 'Dashboard' },
    switchTo: { path: '/simple', label: 'Switch to simple mode' },
    // The editor is its own place: Esc and Ctrl+S there, nothing that opens overlays behind it.
    enabled: !editing,
  })

  // The next boot's hint (public/boot.js): a clear room starts see-through
  // instead of dark. The illustrated room drops the hint's mark itself; in
  // clear mode the backdrop replaces it with what it found.
  const loaded = config !== null
  useEffect(() => {
    if (!loaded) return
    rememberRoomBackground(clear ? 'clear' : 'room')
    if (!clear) unmarkBackdrop('boot')
  }, [loaded, clear])
  useEffect(() => () => unmarkBackdrop('boot'), [])

  async function saveConfig(next: RoomConfig) {
    await saveRoomConfig(storage, next)
    setEditing(false)
  }

  async function toggleHints() {
    if (!config) return
    await updateRoomConfig(storage, { showHints: !config.showHints })
  }

  // The room is a desktop surface; small screens live in simple mode.
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
    return <Navigate to="/simple" replace />
  }

  if (editing) {
    return (
      <>
        <RoomEditor config={effectiveConfig} onSave={saveConfig} onCancel={() => setEditing(false)} />
        <ShortcutSheetHost wallpaperNote />
      </>
    )
  }

  const sceneHour = phase ?? heldPhase(effectiveConfig)
  const materialFor = (target: string): FaceMaterial | undefined => {
    const face = wallpaper.faces?.[target]
    // The clock has a panel but no widget, so it has no preset face entry.
    if (clear || livePackage || !wallpaper.scene || (!face && !panels[target])) return
    return {
      ink: faceInk(face, sceneHour, target === DASHBOARD_TARGET),
      phase: sceneHour,
      custom: wallpaper.scene.kind === 'model',
    }
  }

  // Overlay routes — /room/dashboard and /room/<module>/* — and the hosts both looks share.
  const overlays = (
    <>
      <Routes>
        <Route index element={null} />
        <Route path="dashboard" element={<RoomDashboardOverlay glass={clear} surface={materialFor(DASHBOARD_TARGET)} />} />
        <Route path="settings" element={<RoomSettingsOverlay glass={clear} />} />
        {modules.map((module) => (
          <Route
            key={module.id}
            path={`${module.basePath}/*`}
            element={<RoomModuleOverlay module={module} glass={clear} surface={materialFor(module.id)} />}
          />
        ))}
        <Route path="*" element={null} />
      </Routes>

      <QuickAddHost preferredTarget={preview?.id} />
      <RemindersHost />
      <ShortcutSheetHost wallpaperNote />
    </>
  )

  if (livePackage && liveWallpaper) {
    return (
      <LiveWallpaperLayer name={livePackage.name} revision={liveWallpaper.revision} covered={overlayOpen}>
        {overlays}
      </LiveWallpaperLayer>
    )
  }

  // Hold a calm blank until the stored room arrives — never flash the
  // default wallpaper (or its clock) before the real one on a new tab.
  if (checkingWallpaper || config === null) {
    return (
      <div
        data-desktop=""
        data-live-wallpaper-checking={checkingWallpaper ? '' : undefined}
        className={cn('flex h-full items-end justify-center p-12', !bootClear && 'bg-room-bg')}
      >
        {waiting && (
          <p role="status" className="glass max-w-md rounded-2xl px-4 py-2.5 text-center text-sm text-ink">
            Can't reach your room yet — trying again. If it's shared from another PC, is that PC awake?
          </p>
        )}
      </div>
    )
  }

  if (clear) {
    return (
      // No room tone: the backdrop (or the desktop itself) is the background.
      <div ref={containerRef} data-desktop="" className="relative h-full overflow-hidden">
        <ClearBackdrop />
        <ClearRoom
          settings={clearSettings}
          config={effectiveConfig}
          stage={stage}
          modules={shownModules}
          glows={glows}
          showClock={showClock}
          onEdit={() => setEditing(true)}
          inert={overlayOpen}
        />
        {overlays}
      </div>
    )
  }

  return (
    // Safe-area strips for desktop bars come from the WallpaperFrame around every shell.
    // `data-desktop`: the artwork around the hotspots is bare desktop to the
    // desktop app when the icons are shown (see WallpaperFrame).
    <div ref={containerRef} data-desktop="" className="relative h-full overflow-hidden bg-room-bg text-room-ink">
      {wallpaper.scene?.kind === 'baked' && !sceneLive && stage && (stage.left > 0 || stage.top > 0) && (
        <img src={wallpaper.src} alt="" className="pointer-events-none absolute inset-0 size-full scale-110 object-cover brightness-50 blur-xl" />
      )}
      {/* Behind an open overlay the room is scenery: no Tab stops, no clicks. */}
      <div style={stageStyle} inert={overlayOpen} data-desktop="">
        {wallpaper.kind === 'video' ? (
          <video
            src={wallpaper.src}
            autoPlay
            muted
            loop
            playsInline
            data-desktop=""
            className="absolute inset-0 h-full w-full object-fill select-none"
          />
        ) : (
          <img
            src={wallpaper.src}
            alt=""
            draggable={false}
            data-desktop=""
            className="absolute inset-0 h-full w-full select-none"
          />
        )}
        {scrim && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 transition-opacity duration-1000"
            style={{ background: scrim }}
          />
        )}
        {wallpaper.scene ? (
          <RoomSceneLayer
            eco={effectiveConfig.ecoMode === true}
            source={wallpaper.scene}
            stage={stage}
            phase={sceneHour}
            weather={weatherKind}
            open={openTarget ?? null}
            preview={preview?.id}
            covered={covered}
            faces={wallpaper.faces}
            modules={shownModules}
            names={Object.fromEntries(
              getRoomTargets()
                .filter((target) => !appHidden.includes(target.id))
                .map((target) => [target.id, glows[target.id] ? `${target.name} · ${GLOW_REASON}` : target.name]),
            )}
            onOpen={selectObject}
          />
        ) : (
          weatherKind && <WeatherLayer kind={weatherKind} regions={wallpaper.weather?.regions} />
        )}
        {/* With a 3D room's camera up at an open module's object the outlines drawn for the room at
            rest fit nothing: away, and back once it has had the time to return. */}
        <div
          inert={!!preview}
          aria-hidden={preview ? true : undefined}
          data-room-picks={sceneLive ? '' : undefined}
          className={cn('transition-opacity duration-300', wallpaper.scene && (overlayOpen ? 'opacity-0' : 'delay-700'))}
        >
          {effectiveConfig.hotspots.filter((hotspot) => !appHidden.includes(hotspot.target)).map((hotspot) => (
            <HotspotButton
              key={hotspot.id}
              hotspot={hotspot}
              showHint={config.showHints && !wallpaper.scene}
              glow={glows[hotspot.target]}
              card={LIVE_CARDS ? cards[hotspot.target] : undefined}
              bare={Boolean(wallpaper.scene)}
              onOpen={(origin) => selectObject(hotspot.target, origin)}
            />
          ))}
        </div>
        {clockHotspot && <RoomClock hotspot={clockHotspot} />}
      </div>

      {/* Global controls: quiet until hovered, outside the fiction of the room */}
      {preview ? (
        <RoomPreview
          target={preview}
          hasWriting={!!wallpaper.faces?.[preview.id]}
          onClose={leavePreview}
          onOpen={() => openTargetOf(preview.id)}
          onSelect={inspect}
        />
      ) : (
        <RoomControls
          tone="room"
          compact={wallpaper.scene?.kind === 'model' && effectiveConfig.customRoom?.controls === 'menu'}
          // A 3D room draws no outlines to show or hide.
          hints={wallpaper.scene ? undefined : { shown: config.showHints, onToggle: () => void toggleHints() }}
          onEdit={() => setEditing(true)}
          inert={overlayOpen}
        />
      )}

      {overlays}
    </div>
  )
}
