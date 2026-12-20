import { ArrowUpDown, Box, Check, Clock3, HelpCircle, ImagePlus, Monitor, RotateCcw, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useHostProperties } from '@/core/desktop/hostProperties'
import { dayPhase, type DayPhase } from '@/core/theme/daylight'
import { Button, Select, UnsavedNotice } from '@/design/components'
import { cn } from '@/design/cn'
import { showNotice } from '@/design/dialogs'
import { comboAria, useUnsavedEscape } from '@/design/keyboard'
import {
  cardsPatch,
  readClearSettings,
  screenCards,
  screenCardsToSave,
  tileTargets,
  withCardsSide,
  type CardLayout,
} from './clear/clearLayout'
import { ClearEditorSurface } from './clear/ClearEditorSurface'
import { PhaseArtSlots, TimeOfDaySelect } from './DaylightFields'
import { useOfferedPresets } from './installedRooms'
import {
  artKind,
  assignArt,
  DAY_PHASES,
  getPreset,
  MAX_ROOM_ART_BYTES,
  phaseScrims,
  resolveWallpaper,
  roomArtBytes,
  roomPhase,
  sameShape,
  type ResolvedWallpaper,
} from './presets'
import { CUSTOM_3D, DASHBOARD_TARGET, type ClearScreens, type RoomConfig, type RoomModel } from './roomConfig'
import { RoomModelUpload } from './RoomModelUpload'
import { RoomStageEditor, type EditorBox } from './RoomStageEditor'
import { RoomStyleFields } from './RoomStyleFields'
import { getRoomTarget } from './targets'
import { useRoomStage } from './useRoomStage'
import { useShownModules } from './useShownModules'
import { FULL_SCENE_KINDS, type WeatherKind } from './WeatherLayer'

/** Video wallpapers up to about this size work (each one lives in the room's record as a data URL). */
const MAX_VIDEO_BYTES = 80 * 1024 * 1024

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

/** A picture's or a video's width over its height (16:9 if it won't say). */
function measureAspect(dataUrl: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const ratio = (width: number, height: number) => resolve(width > 0 && height > 0 ? width / height : 16 / 9)
    if (artKind(dataUrl) === 'video') {
      const video = document.createElement('video')
      video.onloadedmetadata = () => ratio(video.videoWidth, video.videoHeight)
      video.onerror = () => reject(new Error('unreadable video'))
      video.src = dataUrl
    } else {
      const image = new Image()
      image.onload = () => ratio(image.naturalWidth, image.naturalHeight)
      image.onerror = () => reject(new Error('unreadable image'))
      image.src = dataUrl
    }
  })
}

/** A file read as the room will show it: refused (rejects) when the browser can't decode it. */
async function readArt(file: File): Promise<{ dataUrl: string; aspect: number }> {
  const dataUrl = await readDataUrl(file)
  return { dataUrl, aspect: await measureAspect(dataUrl) }
}

/** "dusk", "dusk and night". */
function listPhases(phases: DayPhase[]): string {
  return phases.length > 1 ? `${phases.slice(0, -1).join(', ')} and ${phases[phases.length - 1]}` : phases[0]
}

/** Versions kept although their shape is not the main picture's. */
function misshapen(phases: DayPhase[]): Promise<void> {
  return showNotice(
    `The ${listPhases(phases)} picture is a different shape`,
    'It is stretched to the main picture’s shape, so hotspots may not sit on their objects at that time of day. Use the same framing as the main picture, or remove it under Times of day.',
  )
}

// The toolbar's quiet controls: cream ink, a smoke well on hover. A toggle
// that is on, or the hour being previewed, is a neutral pressed chip —
// orange is Save's alone.
const quiet = 'text-room-ink hover:bg-white/10 hover:text-room-ink'
const pressed = 'bg-white/20 ring-1 ring-white/30'

const WEATHER_LABELS: Record<WeatherKind, string> = {
  rain: 'Rain',
  snow: 'Snow',
  thunder: 'Thunderstorm',
  cloudy: 'Cloudy',
  sunny: 'Sunny',
}

/**
 * Structural equality that returns early on identity — the draft shares
 * the opened config's (possibly huge) wallpaper data URLs, so those
 * compare by reference. A missing key equals an undefined one.
 */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = new Set([...Object.keys(left), ...Object.keys(right)])
  for (const key of keys) if (!sameValue(left[key], right[key])) return false
  return true
}

/**
 * The same room, as the room would show it: clear mode's fields compared
 * as readClearSettings reads them, so a round trip back to the same look
 * (an unset Background switched to Clear and back) isn't an unsaved change.
 */
function sameRoom(a: RoomConfig, b: RoomConfig): boolean {
  const rest = (config: RoomConfig): RoomConfig => ({
    ...config,
    background: undefined,
    clearLayout: undefined,
    clearDockEdge: undefined,
    clearTiles: undefined,
    clearCardsSide: undefined,
    clearCardsStack: undefined,
    clearCardOrder: undefined,
    clearCardPoints: undefined,
    clearScreens: undefined,
    clearScreenCards: undefined,
  })
  return sameValue(readClearSettings(a), readClearSettings(b)) && sameValue(rest(a), rest(b))
}

/**
 * A 3D room in the editor: its picture, and what each object opens. There
 * is nothing to map — the objects themselves are what is clicked, a
 * preset's as it was built and an uploaded model's as its check found
 * them — so there is nothing to drag here either.
 */
function ScenePicture({ draft, wallpaper, scrim, noteAtTop }: {
  draft: RoomConfig
  wallpaper: ResolvedWallpaper
  scrim?: string
  /** The toolbar is at the bottom: the note goes to the top. */
  noteAtTop: boolean
}) {
  const { containerRef, stageStyle } = useRoomStage(wallpaper.aspect, wallpaper.scene?.kind === 'baked')
  return (
    <div ref={containerRef} className="absolute inset-0 overflow-hidden bg-room-bg">
      <div style={stageStyle}>
        <img src={wallpaper.src} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none" />
        {scrim && <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: scrim }} />}
        {draft.hotspots.map((hotspot) => {
          const target = getRoomTarget(hotspot.target)
          if (!target) return null
          return (
            <span
              key={hotspot.id}
              className="room-smoke absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-white/20 bg-black/60 px-2 py-0.5 text-xs whitespace-nowrap text-room-ink"
              style={{ left: `${hotspot.x + hotspot.w / 2}%`, top: `${hotspot.y + hotspot.h / 2}%` }}
            >
              <target.icon aria-hidden className="size-3" style={{ color: target.accent }} />
              {target.name}
            </span>
          )
        })}
      </div>
      <p
        className={cn(
          'room-smoke absolute left-3 max-w-[min(24rem,calc(100%-1.5rem))] rounded-panel border border-white/15 bg-black/60 px-3 py-2 text-xs leading-relaxed text-room-ink-soft backdrop-blur-sm',
          noteAtTop ? 'top-3' : 'bottom-3',
        )}
      >
        Click an object for a closer look. Choose Open to use the full planner. The objects in a 3D room are already mapped.
      </p>
    </div>
  )
}

/**
 * Edit mode for the room. The illustrated room: pick a wallpaper (preset
 * or your own image), then drag directly on it to draw hotspot regions
 * (RoomStageEditor) — or, a 3D room, your own model, which is checked
 * before it can be used (RoomModelUpload). Clear mode: pick the layout and its side, and drag
 * the glass tiles where you want them, or the widget cards into your
 * order (anywhere, in Free) — on a desktop-app wallpaper, this screen's
 * own cards if each screen has its own (ClearEditorSurface). Switching
 * between the two looks keeps the other's settings, so switching back
 * restores it exactly.
 */
export function RoomEditor({ config, onSave, onCancel }: {
  config: RoomConfig
  onSave: (config: RoomConfig) => Promise<void>
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<RoomConfig>({ ...config, hotspots: config.hotspots.map((h) => ({ ...h })) })
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'failed'>('idle')
  const saving = saveState === 'saving'
  // Which hour the editor previews while the room follows the clock.
  const [previewPhase, setPreviewPhase] = useState<DayPhase>(() => dayPhase())
  // The drawn presets, and the 3D ones whose files are here (the desktop installer can leave them out).
  const presets = useOfferedPresets()
  const fileInput = useRef<HTMLInputElement>(null)
  const uploadTarget = useRef<'base' | DayPhase>('base')
  const [modelUpload, setModelUpload] = useState(false)
  const tipsId = useId()

  // The desktop app's wallpaper says which monitor this is: with each
  // screen its own cards, the editor arranges this screen's.
  const monitorKey = useHostProperties((state) => state.monitorKey)
  const monitorName = useHostProperties((state) => state.monitorName)
  // What Save writes: the draft, but every other screen's own cards as
  // they are stored now — that screen's editor may have saved since this
  // one opened (`config` follows the store).
  const ownCards = screenCardsToSave(draft, config, monitorKey)
  const toSave: RoomConfig = Object.keys(ownCards).length > 0 ? { ...draft, clearScreenCards: ownCards } : draft

  async function save() {
    if (saving) return
    setSaveState('saving')
    try {
      await onSave(toSave)
    } catch {
      setSaveState('failed')
    }
  }

  // Escape cancels — but unsaved work takes a second press; the first only
  // says so. Ctrl+S saves (and closes, like the button) from anywhere.
  const confirmDiscard = useUnsavedEscape({
    dirty: !saving && !sameRoom(toSave, config),
    onLeave: () => {
      if (!saving) onCancel()
    },
    onSave: () => void save(),
    level: 'editor',
    saveLabel: 'Save room',
    group: 'Room editor',
  })

  // Following the clock, the hour previewed; set to one hour, that one.
  const phase = roomPhase(draft, previewPhase)
  const wallpaper = resolveWallpaper(draft, phase)
  const scrim = phase && !wallpaper.phaseArt ? phaseScrims[phase] : undefined
  // Only conditions this artwork can host (customs: the particle kinds).
  const weatherSupported = wallpaper.weather?.supported ?? FULL_SCENE_KINDS
  const weatherDefault = wallpaper.weather?.default
  // A 3D room: its objects are its hotspots, and its own upload is a model's.
  const scene = Boolean(wallpaper.scene)
  const clearSettings = readClearSettings(draft)
  const clear = clearSettings.background === 'clear'
  const cardsLayout = clear && clearSettings.layout === 'cards'
  // This screen's cards, and every change to them (side, order, places, which show) through cardsPatch.
  const cards = screenCards(clearSettings, monitorKey)
  function changeCards(change: (current: CardLayout) => CardLayout) {
    setDraft((prev) => ({ ...prev, ...cardsPatch(prev, monitorKey, change) }))
  }
  const modules = useShownModules()
  const cardNames: Record<string, string> = {
    [DASHBOARD_TARGET]: (draft.showClock ?? true) ? 'Clock' : 'Dashboard',
    ...Object.fromEntries(modules.map((module) => [module.id, module.name])),
  }

  /** A model that passed its check becomes the room: its objects come with it, as the check found them. */
  function showModel(room: RoomModel) {
    setDraft((prev) => ({
      ...prev,
      wallpaperId: CUSTOM_3D,
      customRoom: room,
      hotspots: room.hotspots.map((h) => ({ ...h })),
    }))
  }

  function selectWallpaper(id: string) {
    if (id === 'custom') {
      pickFiles('base')
      return
    }
    if (id === CUSTOM_3D) {
      // The one already uploaded, or the way to upload one.
      if (draft.customRoom) showModel(draft.customRoom)
      else setModelUpload(true)
      return
    }
    const preset = getPreset(id)
    if (preset) {
      setDraft((prev) => ({
        ...prev,
        wallpaperId: preset.id,
        hotspots: preset.defaultHotspots.map((h) => ({ ...h })),
      }))
    }
  }

  /** The file picker, for the main picture (several files at once allowed) or one hour's version. */
  function pickFiles(target: 'base' | DayPhase) {
    const input = fileInput.current
    if (!input) return
    uploadTarget.current = target
    input.multiple = target === 'base'
    input.click()
  }

  /**
   * Pictures or videos in. An hour's slot takes the first file: the same
   * room at another hour, so its geometry is the main picture's — one of
   * another shape is kept but said to be stretched. A new main picture is
   * a new room: the old room's hours go with it (each slot has its own
   * Replace). Several files chosen at once are one room at its hours —
   * assigned by their names (assignArt), the day one the main picture.
   * Every file is read as the room will show it, so one the browser can't
   * show is refused here rather than leaving the room blank at its hour,
   * and all of the room's art together stays under MAX_ROOM_ART_BYTES.
   */
  async function upload(files: File[], target: 'base' | DayPhase) {
    const usable = files.filter((file) => !(file.type.startsWith('video/') && file.size > MAX_VIDEO_BYTES))
    if (usable.length < files.length) {
      void showNotice(
        usable.length === 0 ? 'That video is too big' : 'A video was too big to use',
        'Video wallpapers up to about 80 MB work — try a shorter or more compressed loop.',
      )
    }
    if (usable.length === 0) return
    const tooBig = () =>
      showNotice(
        'That is too much for one room',
        `A room's pictures and videos can weigh about ${MAX_ROOM_ART_BYTES / (1024 * 1024)} MB together — try smaller pictures or a shorter, more compressed video.`,
      )
    try {
      if (target !== 'base') {
        const others = roomArtBytes({ ...draft, customByPhase: { ...draft.customByPhase, [target]: undefined } })
        if (others + usable[0].size > MAX_ROOM_ART_BYTES) {
          void tooBig()
          return
        }
        const version = await readArt(usable[0])
        setDraft((prev) => ({ ...prev, customByPhase: { ...prev.customByPhase, [target]: version.dataUrl } }))
        if (draft.customAspect && !sameShape(version.aspect, draft.customAspect)) void misshapen([target])
        return
      }
      const art = usable.length === 1 ? undefined : assignArt(usable.map((file) => file.name))
      // A version that is the main picture again (no day one) is stored again.
      const used = art ? [art.main, ...Object.values(art.phases)] : [0]
      if (used.reduce((sum, index) => sum + usable[index].size, 0) > MAX_ROOM_ART_BYTES) {
        void tooBig()
        return
      }
      const main = await readArt(usable[art?.main ?? 0])
      const phases: NonNullable<RoomConfig['customByPhase']> = {}
      const unreadable: DayPhase[] = []
      const stretched: DayPhase[] = []
      for (const phase of DAY_PHASES) {
        const index = art?.phases[phase]
        if (index === undefined) continue
        if (index === art?.main) {
          phases[phase] = main.dataUrl
          continue
        }
        try {
          const version = await readArt(usable[index])
          phases[phase] = version.dataUrl
          if (!sameShape(version.aspect, main.aspect)) stretched.push(phase)
        } catch {
          unreadable.push(phase)
        }
      }
      setDraft((prev) => ({
        ...prev,
        wallpaperId: 'custom',
        customWallpaper: main.dataUrl,
        customAspect: main.aspect,
        customKind: artKind(main.dataUrl),
        customByPhase: art ? phases : undefined,
      }))
      if (unreadable.length > 0) {
        void showNotice(
          `The ${listPhases(unreadable)} picture could not be read`,
          'The rest of the room is in. Try a JPEG, PNG or WebP picture, or an MP4 or WebM video, for that time of day.',
        )
      } else if (stretched.length > 0) {
        void misshapen(stretched)
      } else if (art && art.unused.length > 0) {
        void showNotice(
          art.unused.length === 1 ? 'One file was left out' : `${art.unused.length} files were left out`,
          'A room takes one picture for each time of day. Name them day, dusk and night (or morning, sunset, night) to say which is which.',
        )
      }
    } catch {
      void showNotice('Could not read that file', 'Try a JPEG, PNG or WebP picture, or an MP4 or WebM video.')
    }
  }

  // Ctrl+V anywhere in the editor: a pasted image (or video) becomes
  // the wallpaper. The window listener also fires while the editor is inert.
  const pasteFile = useRef<((file: File) => Promise<void>) | null>(null)
  pasteFile.current = clear || saving ? null : (file) => upload([file], 'base')
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const item = Array.from(event.clipboardData?.items ?? []).find(
        (entry) => entry.type.startsWith('image/') || entry.type.startsWith('video/'),
      )
      const file = item?.getAsFile()
      if (!file || !pasteFile.current) return
      event.preventDefault()
      void pasteFile.current(file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  // The floating bar can cover hotspots near an edge — the corner arrows
  // or a short vertical drag on the bar snap it to the other edge.
  const [barAtBottom, setBarAtBottom] = useState(false)
  // Where it sits, so the hotspots' chip rows keep out from under it.
  const barRef = useRef<HTMLDivElement>(null)
  const [barBox, setBarBox] = useState<EditorBox | null>(null)
  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const measure = () =>
      setBarBox({ left: bar.offsetLeft, top: bar.offsetTop, width: bar.offsetWidth, height: bar.offsetHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [barAtBottom])

  function handleBarDown(event: ReactPointerEvent) {
    // Drags that start inside a dropdown list or an input are scrolling
    // or text-editing, not moving the bar.
    if ((event.target as HTMLElement).closest('[role="listbox"], input')) return
    const startY = event.clientY
    const fromBottom = barAtBottom
    function onMove(pointer: PointerEvent) {
      const dy = pointer.clientY - startY
      if (fromBottom ? dy < -48 : dy > 48) {
        setBarAtBottom(!fromBottom)
        stop()
      }
    }
    function stop() {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
  }

  const activePreset = getPreset(draft.wallpaperId)

  return (
    <div
      inert={saving}
      className={cn(
        'relative h-full touch-none overflow-hidden text-room-ink select-none',
        // Clear mode paints no room: its backdrop (or the desktop) shows.
        !clear && 'bg-room-bg',
      )}
    >
      {clear ? (
        <ClearEditorSurface draft={draft} setDraft={setDraft} cards={cards} changeCards={changeCards} />
      ) : scene ? (
        <ScenePicture draft={draft} wallpaper={wallpaper} scrim={scrim} noteAtTop={barAtBottom} />
      ) : (
        <RoomStageEditor draft={draft} setDraft={setDraft} wallpaper={wallpaper} scrim={scrim} toolbar={barBox} />
      )}

      {/* Toolbar: as wide as its controls, centred, wrapping only at the
          window's width — the look first, the actions together at the end.
          Over cards it centres left of where the room's controls float
          (drawn there in the editor), so the two never overlap. */}
      <div
        ref={barRef}
        onPointerDown={handleBarDown}
        className={cn(
          'room-smoke absolute inset-x-0 z-10 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2',
          'rounded-panel border border-white/15 bg-black/60 px-3 py-2 backdrop-blur-sm',
          barAtBottom ? 'bottom-3' : 'top-3',
          cardsLayout && !barAtBottom && 'right-48 pointer-coarse:right-56',
        )}
      >
        {/* Illustrated room or clear — and clear mode's layout and side. */}
        <RoomStyleFields
          tone="dark"
          value={{ ...clearSettings, cards }}
          onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onCardsSide={(side) => changeCards((current) => withCardsSide(current, side))}
        />
        {!clear && (
          <>
            <Select
              value={draft.wallpaperId}
              onChange={(event) => selectWallpaper(event.target.value)}
              aria-label="Wallpaper"
              tone="dark"
            >
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
              <option value="custom">{draft.customWallpaper ? 'Custom image' : 'Custom image…'}</option>
              <option value={CUSTOM_3D}>{draft.customRoom ? 'Custom 3D room' : 'Custom 3D room…'}</option>
            </Select>
            {scene ? (
              <Button
                size="sm"
                variant="ghost"
                className={quiet}
                data-tip="Your own 3D room: a .glb model with a camera, clickable objects and a readable face on each — checked before it is used"
                data-tip-side={barAtBottom ? 'top' : undefined}
                onClick={() => setModelUpload(true)}
              >
                <Box className="size-4" /> Upload 3D room
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className={quiet}
                data-tip="Your own picture or video — choose several at once (named day, dusk, night) to add a version for each time of day"
                data-tip-side={barAtBottom ? 'top' : undefined}
                onClick={() => pickFiles('base')}
              >
                <ImagePlus className="size-4" /> Upload
              </Button>
            )}
            <TimeOfDaySelect config={draft} onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))} />
          </>
        )}
        {/* A 3D room's monitor tells the time itself, on its screen. */}
        {(clear || !wallpaper.faces) && (
          <Button
            size="sm"
            variant="ghost"
            data-tip={clear ? 'The time on the way to the dashboard' : 'Live clock on the monitor hotspot'}
            data-tip-side={barAtBottom ? 'top' : undefined}
            aria-pressed={draft.showClock ?? true}
            className={cn(quiet, (draft.showClock ?? true) && pressed)}
            onClick={() => setDraft((prev) => ({ ...prev, showClock: !(prev.showClock ?? true) }))}
          >
            <Clock3 className="size-4" /> Clock
          </Button>
        )}
        {clear && clearSettings.layout === 'tiles' && (
          <Button
            size="sm"
            variant="ghost"
            data-tip="Put every tile back where its hotspot is"
            data-tip-side={barAtBottom ? 'top' : undefined}
            disabled={Object.keys(clearSettings.tiles).length === 0}
            className={quiet}
            onClick={() => setDraft((prev) => ({ ...prev, clearTiles: {} }))}
          >
            <RotateCcw className="size-4" /> Reset tiles
          </Button>
        )}
        {cardsLayout && (
          <Button
            size="sm"
            variant="ghost"
            data-tip={
              cards.side === 'free'
                ? 'Put every card back in the stack, in module order'
                : 'Put the cards back in module order'
            }
            data-tip-side={barAtBottom ? 'top' : undefined}
            disabled={cards.order.length === 0 && Object.keys(cards.points).length === 0}
            className={quiet}
            onClick={() => changeCards((current) => ({ ...current, order: [], points: {} }))}
          >
            <RotateCcw className="size-4" /> Reset cards
          </Button>
        )}
        {!clear && (
          <>
            {/* A room that can show no weather (an uploaded model) isn't asked which. */}
            {(weatherSupported.length > 0 || weatherDefault) && (
              <Select
                value={draft.weatherMode ?? 'default'}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    weatherMode:
                      event.target.value === 'default' ? undefined : (event.target.value as RoomConfig['weatherMode']),
                  }))
                }
                aria-label="Weather"
                tone="dark"
              >
                <option value="default">
                  {weatherDefault ? `Default (${WEATHER_LABELS[weatherDefault]})` : 'Default (clear)'}
                </option>
                <option value="off">No weather</option>
                {weatherSupported.map((kind) => (
                  <option key={kind} value={kind}>
                    {WEATHER_LABELS[kind]}
                  </option>
                ))}
                <option value="auto">Real weather</option>
              </Select>
            )}
            {draft.weatherMode === 'auto' && weatherSupported.length > 0 && (
              <span className="flex items-center gap-1">
                <input
                  type="number"
                  step="0.01"
                  placeholder="lat"
                  aria-label="Latitude"
                  value={draft.weatherLat ?? ''}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      weatherLat: event.target.value === '' ? undefined : Number(event.target.value),
                    }))
                  }
                  className="w-20 rounded-control border border-white/15 bg-black/35 px-2 py-1.5 text-xs text-room-ink placeholder:text-room-ink-soft focus:border-white/40"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="lon"
                  aria-label="Longitude"
                  value={draft.weatherLon ?? ''}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      weatherLon: event.target.value === '' ? undefined : Number(event.target.value),
                    }))
                  }
                  className="w-20 rounded-control border border-white/15 bg-black/35 px-2 py-1.5 text-xs text-room-ink placeholder:text-room-ink-soft focus:border-white/40"
                />
              </span>
            )}
            {/* Following the clock, any hour can be looked at here; it is only a look, never saved. */}
            {draft.followDaylight && (
              <div role="group" aria-label="Preview the hour" className="flex items-center gap-1">
                <span aria-hidden className="pr-0.5 text-xs text-room-ink-soft">
                  Preview:
                </span>
                {DAY_PHASES.map((phaseOption) => (
                  <button
                    key={phaseOption}
                    type="button"
                    aria-pressed={previewPhase === phaseOption}
                    onClick={() => setPreviewPhase(phaseOption)}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-xs capitalize transition-colors duration-150 pointer-coarse:py-2.5',
                      previewPhase === phaseOption
                        ? cn('text-room-ink', pressed)
                        : 'text-room-ink-soft hover:bg-white/10 hover:text-room-ink',
                    )}
                  >
                    {phaseOption}
                  </button>
                ))}
              </div>
            )}
            {activePreset && !scene && (
              <Button
                size="sm"
                variant="ghost"
                className={quiet}
                data-tip="Restore this preset's default hotspots"
                data-tip-side={barAtBottom ? 'top' : undefined}
                onClick={() =>
                  setDraft((prev) => ({ ...prev, hotspots: activePreset.defaultHotspots.map((h) => ({ ...h })) }))
                }
              >
                <RotateCcw className="size-4" /> Reset spots
              </Button>
            )}
          </>
        )}
        {/* The actions, together at the end of the bar. */}
        <div className="ml-auto flex items-center gap-2">
          <span className="group relative flex">
            <span
              tabIndex={0}
              aria-label="Editor tips"
              aria-describedby={tipsId}
              className="flex size-7 cursor-help items-center justify-center rounded-md text-room-ink-soft hover:bg-white/10 hover:text-room-ink pointer-coarse:size-10"
            >
              <HelpCircle className="size-4" />
            </span>
            <span
              id={tipsId}
              className={cn(
                'pointer-events-none absolute right-0 z-20 hidden w-64 rounded-md border border-white/15 bg-black/85 px-2.5 py-2 text-xs leading-relaxed text-room-ink backdrop-blur-sm group-focus-within:block group-hover:block',
                barAtBottom ? 'bottom-full mb-2' : 'top-full mt-2',
              )}
            >
              {!clear
                ? scene
                  ? 'Click an object in the room to open its module — nothing to map here. Upload 3D room takes a model of your own (.glb) and checks it has what a room needs: a camera, clickable objects and a face to read on each.'
                  : 'Drag on the wallpaper to add a hotspot; click one to choose what it opens. Point at an edge of the selected one for a + that adds a point there; drag the points, and Delete or a double-click removes one. A focused hotspot moves with the arrow keys (Shift for bigger steps) and resizes with Alt. Paste (Ctrl+V) an image or video to make it the wallpaper.'
                : clearSettings.layout === 'dock'
                  ? 'The dock lines up along the edge you pick.'
                  : clearSettings.layout === 'tiles'
                    ? 'Drag a tile to move it — arrow keys nudge a focused tile (Shift for bigger steps).'
                    : cards.side === 'free'
                      ? 'Drag a card anywhere — arrow keys nudge a focused card (Shift for bigger steps).'
                      : 'Drag a card to put the cards in your order — arrow keys move a focused card.'}{' '}
              Drag this bar up or down (or click the arrows) to move it to the other edge.
            </span>
          </span>
          <button
            type="button"
            aria-label="Move this bar to the other edge"
            data-tip="Move this bar to the other edge"
            data-tip-side={barAtBottom ? 'top' : undefined}
            data-tip-align="end"
            onClick={() => setBarAtBottom((value) => !value)}
            className="flex size-7 items-center justify-center rounded-md text-room-ink-soft hover:bg-white/10 hover:text-room-ink pointer-coarse:size-10"
          >
            <ArrowUpDown className="size-4" />
          </button>
          <Button
            size="sm"
            variant="ghost"
            aria-keyshortcuts={comboAria('escape')}
            className={quiet}
            onClick={onCancel}
          >
            <X className="size-4" /> Cancel
          </Button>
          <Button
            size="sm"
            variant="primary"
            aria-keyshortcuts={comboAria('mod+s')}
            className="bg-room-glow text-room-bg hover:opacity-90"
            onClick={() => void save()}
          >
            <Check className="size-4" /> {saving ? 'Saving…' : 'Save room'}
          </Button>
        </div>
        {saveState === 'failed' && (
          <p role="alert" className="basis-full border-t border-white/15 pt-2 text-center text-sm text-room-ink">
            Couldn’t save your room. Your changes are still here. Try saving again.
          </p>
        )}
        {/* The owner's own wallpaper: a version of it for each hour. */}
        {!clear && draft.wallpaperId === 'custom' && (
          <PhaseArtSlots
            config={draft}
            tipSide={barAtBottom ? 'top' : undefined}
            onUpload={(slot) => pickFiles(slot)}
            onRemove={(slot) => setDraft((prev) => ({ ...prev, customByPhase: { ...prev.customByPhase, [slot]: undefined } }))}
          />
        )}
        {/* Only where the desktop app said which monitor this is; anywhere else there is one layout. */}
        {cardsLayout && monitorKey && (
          <div className="flex basis-full flex-wrap items-center gap-2 border-t border-white/10 pt-2">
            <span className="flex items-center gap-1.5 text-xs text-room-ink-soft">
              <Monitor className="size-3.5" /> This screen — {monitorName ?? 'this monitor'}
            </span>
            <Select
              value={clearSettings.screens}
              onChange={(event) => setDraft((prev) => ({ ...prev, clearScreens: event.target.value as ClearScreens }))}
              aria-label="Cards on each screen"
              tone="dark"
            >
              <option value="same">The same cards on every screen</option>
              <option value="each">Its own cards</option>
            </Select>
            {clearSettings.screens === 'each' && (
              <div role="group" aria-label="Cards on this screen" className="flex flex-wrap items-center gap-1">
                {tileTargets(modules.map((module) => module.id)).map((id) => {
                  const shown = !cards.hidden.includes(id)
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={shown}
                      onClick={() =>
                        changeCards((current) => ({
                          ...current,
                          hidden: shown ? [...current.hidden, id] : current.hidden.filter((other) => other !== id),
                        }))
                      }
                      className={cn(
                        'flex items-center gap-1 rounded-full px-2.5 py-1 text-xs transition-colors duration-150',
                        shown ? cn('text-room-ink', pressed) : 'text-room-ink-soft hover:bg-white/10 hover:text-room-ink',
                      )}
                    >
                      {shown && <Check aria-hidden className="size-3" />}
                      {cardNames[id]}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Opposite the toolbar, so it never covers it. */}
      <UnsavedNotice
        show={confirmDiscard}
        tone="room"
        className={cn('absolute left-1/2 z-20 -translate-x-1/2', barAtBottom ? 'top-3' : 'bottom-3')}
      />

      <RoomModelUpload
        open={modelUpload}
        spare={MAX_ROOM_ART_BYTES - roomArtBytes({ ...draft, customRoom: undefined })}
        onUse={(room) => {
          showModel(room)
          setModelUpload(false)
        }}
        onClose={() => setModelUpload(false)}
      />

      <input
        ref={fileInput}
        type="file"
        accept="image/*,video/mp4,video/webm"
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          if (files.length > 0) void upload(files, uploadTarget.current)
          event.target.value = ''
        }}
      />
    </div>
  )
}
