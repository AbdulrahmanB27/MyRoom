import { ArrowUpDown, Check, Clock3, HelpCircle, ImagePlus, Monitor, RotateCcw, SunMoon, Trash2, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { dayPhase, type DayPhase } from '@/core/theme/daylight'
import { useWeOverrides } from '@/core/we/weOverrides'
import { Button, Select, UnsavedNotice } from '@/design/components'
import { cn } from '@/design/cn'
import { showNotice } from '@/design/dialogs'
import { comboAria, comboText, useUnsavedEscape } from '@/design/keyboard'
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
import { getPreset, phaseScrims, resolveWallpaper, wallpaperPresets } from './presets'
import { DASHBOARD_TARGET, type ClearScreens, type RoomBackground, type RoomConfig } from './roomConfig'
import { RoomStageEditor, type EditorBox } from './RoomStageEditor'
import { RoomStyleFields } from './RoomStyleFields'
import { useShownModules } from './useShownModules'
import { FULL_SCENE_KINDS, type WeatherKind } from './WeatherLayer'

const PHASES: DayPhase[] = ['day', 'dusk', 'night']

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
 * Edit mode for the room. The illustrated room: pick a wallpaper (preset
 * or your own image), then drag directly on it to draw hotspot regions
 * (RoomStageEditor). Clear mode: pick the layout and its side, and drag
 * the glass tiles where you want them, or the widget cards into your
 * order (anywhere, in Free) — on a desktop-app wallpaper, this screen's
 * own cards if each screen has its own (ClearEditorSurface). Switching
 * between the two looks keeps the other's settings, so switching back
 * restores it exactly.
 */
export function RoomEditor({ config, forcedBackground, onSave, onCancel }: {
  config: RoomConfig
  /**
   * Wallpaper Engine's Room style, which decides the look on this surface
   * (as in RoomShell): the editor edits that look and leaves the stored
   * Background — the setting for everywhere else — as it is.
   */
  forcedBackground?: RoomBackground
  onSave: (config: RoomConfig) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<RoomConfig>({ ...config, hotspots: config.hotspots.map((h) => ({ ...h })) })
  // Which hour the editor previews; phase uploads land in this slot.
  const [previewPhase, setPreviewPhase] = useState<DayPhase>(() => dayPhase())
  const fileInput = useRef<HTMLInputElement>(null)
  const uploadTarget = useRef<'base' | DayPhase>('base')
  const tipsId = useId()

  // The desktop app's wallpaper says which monitor this is: with each
  // screen its own cards, the editor arranges this screen's.
  const monitorKey = useWeOverrides((state) => state.monitorKey)
  const monitorName = useWeOverrides((state) => state.monitorName)
  // What Save writes: the draft, but every other screen's own cards as
  // they are stored now — that screen's editor may have saved since this
  // one opened (`config` follows the store).
  const ownCards = screenCardsToSave(draft, config, monitorKey)
  const toSave: RoomConfig = Object.keys(ownCards).length > 0 ? { ...draft, clearScreenCards: ownCards } : draft

  // Escape cancels — but unsaved work takes a second press; the first only
  // says so. Ctrl+S saves (and closes, like the button) from anywhere.
  const confirmDiscard = useUnsavedEscape({
    dirty: !sameRoom(toSave, config),
    onLeave: onCancel,
    onSave: () => onSave(toSave),
    level: 'editor',
    saveLabel: 'Save room',
    group: 'Room editor',
  })

  const wallpaper = resolveWallpaper(draft, draft.followDaylight ? previewPhase : undefined)
  const scrim = draft.followDaylight && !wallpaper.phaseArt ? phaseScrims[previewPhase] : undefined
  // Only conditions this artwork can host (customs: the particle kinds).
  const weatherSupported = wallpaper.weather?.supported ?? FULL_SCENE_KINDS
  const weatherDefault = wallpaper.weather?.default
  const clearSettings = readClearSettings(draft)
  const background = forcedBackground ?? clearSettings.background
  const clear = background === 'clear'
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
  // The paste listener outlives renders: it reads the mode from here.
  const clearRef = useRef(clear)
  clearRef.current = clear

  function selectWallpaper(id: string) {
    if (id === 'custom') {
      uploadTarget.current = 'base'
      fileInput.current?.click()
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

  function handleUpload(file: File) {
    const isVideo = file.type.startsWith('video/')
    if (isVideo && file.size > 80 * 1024 * 1024) {
      void showNotice('That video is too big', 'Video wallpapers up to about 80 MB work — try a shorter or more compressed loop.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      const slot = uploadTarget.current
      if (slot !== 'base') {
        // A phase variant: same room, different hour — geometry unchanged.
        setDraft((prev) => ({ ...prev, customByPhase: { ...prev.customByPhase, [slot]: dataUrl } }))
        return
      }
      const apply = (aspect: number, kind: 'image' | 'video') =>
        setDraft((prev) => ({
          ...prev,
          wallpaperId: 'custom',
          customWallpaper: dataUrl,
          customAspect: aspect,
          customKind: kind,
        }))
      if (isVideo) {
        const video = document.createElement('video')
        video.onloadedmetadata = () =>
          apply(video.videoWidth > 0 ? video.videoWidth / video.videoHeight : 16 / 9, 'video')
        video.onerror = () => void showNotice('Could not read that video file')
        video.src = dataUrl
      } else {
        const image = new Image()
        image.onload = () => apply(image.naturalWidth > 0 ? image.naturalWidth / image.naturalHeight : 16 / 9, 'image')
        image.src = dataUrl
      }
    }
    reader.readAsDataURL(file)
  }

  // Ctrl+V anywhere in the editor: a pasted image (or video) becomes
  // the wallpaper — no file dialog needed.
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const item = Array.from(event.clipboardData?.items ?? []).find(
        (entry) => entry.type.startsWith('image/') || entry.type.startsWith('video/'),
      )
      const file = item?.getAsFile()
      // Clear mode has no wallpaper of its own to replace.
      if (!file || clearRef.current) return
      event.preventDefault()
      uploadTarget.current = 'base'
      handleUpload(file)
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
      className={cn(
        'relative h-full touch-none overflow-hidden text-room-ink select-none',
        // Clear mode paints no room: its backdrop (or the desktop) shows.
        !clear && 'bg-room-bg',
      )}
    >
      {clear ? (
        <ClearEditorSurface draft={draft} setDraft={setDraft} cards={cards} changeCards={changeCards} />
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
          value={{ ...clearSettings, background, cards }}
          backgroundNote={
            forcedBackground &&
            `${forcedBackground === 'clear' ? 'Clear' : 'Illustrated room'} (Wallpaper Engine's Room style)`
          }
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
              {wallpaperPresets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
              <option value="custom">{draft.customWallpaper ? 'Custom image' : 'Custom image…'}</option>
            </Select>
            <Button
              size="sm"
              variant="ghost"
              className={quiet}
              onClick={() => {
                uploadTarget.current = 'base'
                fileInput.current?.click()
              }}
            >
              <ImagePlus className="size-4" /> Upload
            </Button>
            <Button
              size="sm"
              variant="ghost"
              data-tip="Wallpaper follows the time of day"
              data-tip-side={barAtBottom ? 'top' : undefined}
              aria-pressed={!!draft.followDaylight}
              className={cn(quiet, draft.followDaylight && pressed)}
              onClick={() => setDraft((prev) => ({ ...prev, followDaylight: !prev.followDaylight }))}
            >
              <SunMoon className="size-4" /> Time of day
            </Button>
          </>
        )}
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
            {draft.weatherMode === 'auto' && (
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
            {draft.followDaylight && (
              <div role="group" aria-label="Preview the hour" className="flex items-center gap-1">
                {PHASES.map((phaseOption) => (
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
            {draft.followDaylight && draft.wallpaperId === 'custom' && draft.customWallpaper && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  data-tip={`Upload art for the ${previewPhase} hours; without it the base image gets an ambient tint`}
                  data-tip-side={barAtBottom ? 'top' : undefined}
                  className={quiet}
                  onClick={() => {
                    uploadTarget.current = previewPhase
                    fileInput.current?.click()
                  }}
                >
                  <ImagePlus className="size-4" /> Set {previewPhase} art
                </Button>
                {draft.customByPhase?.[previewPhase] && (
                  <button
                    type="button"
                    aria-label={`Remove ${previewPhase} art`}
                    data-tip={`Remove ${previewPhase} art`}
                    data-tip-side={barAtBottom ? 'top' : undefined}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, customByPhase: { ...prev.customByPhase, [previewPhase]: undefined } }))
                    }
                    className="flex size-7 items-center justify-center rounded-md text-room-ink-soft hover:bg-white/10 hover:text-room-ink pointer-coarse:size-10"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </>
            )}
            {activePreset && (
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
                ? 'Drag on the wallpaper to add a hotspot; click one to choose what it opens. A focused hotspot moves with the arrow keys (Shift for bigger steps) and resizes with Alt. Paste (Ctrl+V) an image or video to make it the wallpaper.'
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
            data-tip={comboText('escape')}
            data-tip-side={barAtBottom ? 'top' : undefined}
            aria-keyshortcuts={comboAria('escape')}
            className={quiet}
            onClick={onCancel}
          >
            <X className="size-4" /> Cancel
          </Button>
          <Button
            size="sm"
            variant="primary"
            data-tip={comboText('mod+s')}
            data-tip-side={barAtBottom ? 'top' : undefined}
            data-tip-align="end"
            aria-keyshortcuts={comboAria('mod+s')}
            className="bg-room-glow text-room-bg hover:opacity-90"
            onClick={() => onSave(toSave)}
          >
            <Check className="size-4" /> Save room
          </Button>
        </div>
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

      <input
        ref={fileInput}
        type="file"
        accept="image/*,video/mp4,video/webm"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) handleUpload(file)
          event.target.value = ''
        }}
      />
    </div>
  )
}
