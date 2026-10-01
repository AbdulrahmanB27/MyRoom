import { ArrowUpDown, Check, Clock3, HelpCircle, ImagePlus, RotateCcw, Scan, SunMoon, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { dayPhase, type DayPhase } from '@/core/theme/daylight'
import { Button, Select, UnsavedNotice } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria, comboText, useUnsavedEscape } from '@/design/keyboard'
import { getPreset, phaseScrims, resolveWallpaper, wallpaperPresets } from './presets'
import { FULL_SCENE_KINDS, type WeatherKind } from './WeatherLayer'
import { quadBounds, quadClipPath, quadSvgPoints, quadWithinBounds, rectQuad } from './quad'
import { newHotspotId, type Quad, type RoomConfig, type RoomHotspot } from './roomConfig'
import { getRoomTarget, getRoomTargets } from './targets'
import { useRoomStage, type StageBox } from './useRoomStage'

const PHASES: DayPhase[] = ['day', 'dusk', 'night']

const WEATHER_LABELS: Record<WeatherKind, string> = {
  rain: 'Rain',
  snow: 'Snow',
  thunder: 'Thunderstorm',
  cloudy: 'Cloudy',
  sunny: 'Sunny',
}

type Drag =
  | { kind: 'draw'; startX: number; startY: number; x: number; y: number; w: number; h: number }
  | { kind: 'move'; id: string; grabX: number; grabY: number }
  | { kind: 'resize'; id: string }
  | { kind: 'corner'; id: string; corner: number }

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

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

/** Roughly the widest chip row (target select + two icon buttons). */
const CHIP_ROW_WIDTH = 200
const CHIP_ROW_HEIGHT = 28
const CHIP_GAP = 8
const EDGE = 6

/**
 * Places a hotspot's chip row so it stays reachable: above the region by
 * default, flipped below when the top would leave the screen, and shifted
 * along the edges so it never runs off. Clamped against the VISIBLE room,
 * not the stage — the wallpaper is sized to cover, so its left/top are
 * negative whenever the artwork is cropped by the window.
 */
function chipRowStyle(hotspot: RoomHotspot, stage: StageBox | null): CSSProperties {
  if (!stage) return { left: `${hotspot.x}%`, top: `calc(${hotspot.y}% - ${CHIP_ROW_HEIGHT + CHIP_GAP}px)` }
  const viewLeft = -stage.left
  const viewTop = -stage.top
  const viewRight = stage.width + stage.left
  const viewBottom = stage.height + stage.top
  const x = (hotspot.x / 100) * stage.width
  const top = (hotspot.y / 100) * stage.height
  const bottom = ((hotspot.y + hotspot.h) / 100) * stage.height
  const above = top - CHIP_ROW_HEIGHT - CHIP_GAP
  const y = above >= viewTop + EDGE ? above : bottom + CHIP_GAP
  return {
    left: clamp(x, viewLeft + EDGE, Math.max(viewLeft + EDGE, viewRight - CHIP_ROW_WIDTH - EDGE)),
    top: clamp(y, viewTop + EDGE, Math.max(viewTop + EDGE, viewBottom - CHIP_ROW_HEIGHT - EDGE)),
  }
}

/**
 * Edit mode for the room: pick a wallpaper (preset or your own image),
 * then drag directly on it to draw hotspot regions; drag to move, corner
 * handle to resize, dropdown to choose what each one opens.
 */
export function RoomEditor({ config, onSave, onCancel }: {
  config: RoomConfig
  onSave: (config: RoomConfig) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<RoomConfig>({ ...config, hotspots: config.hotspots.map((h) => ({ ...h })) })
  const [drag, setDrag] = useState<Drag | null>(null)
  // Which hour the editor previews; phase uploads land in this slot.
  const [previewPhase, setPreviewPhase] = useState<DayPhase>(() => dayPhase())
  const stageRef = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const uploadTarget = useRef<'base' | DayPhase>('base')

  // Escape cancels — but unsaved work takes a second press; the first only
  // says so. Ctrl+S saves (and closes, like the button) from anywhere.
  const confirmDiscard = useUnsavedEscape({
    dirty: !sameValue(draft, config),
    onLeave: onCancel,
    onSave: () => onSave(draft),
    level: 'editor',
    saveLabel: 'Save room',
    group: 'Room editor',
  })

  const wallpaper = resolveWallpaper(draft, draft.followDaylight ? previewPhase : undefined)
  const scrim = draft.followDaylight && !wallpaper.phaseArt ? phaseScrims[previewPhase] : undefined
  // Only conditions this artwork can host (customs: the particle kinds).
  const weatherSupported = wallpaper.weather?.supported ?? FULL_SCENE_KINDS
  const weatherDefault = wallpaper.weather?.default
  const { containerRef, stage, stageStyle } = useRoomStage(wallpaper.aspect)
  // Hidden modules can't be picked for new hotspots (existing ones keep
  // resolving through getRoomTarget so nothing breaks on re-edit).
  const hiddenModules = useModuleVisibility((state) => state.hiddenModules)
  const targets = getRoomTargets().filter((target) => !hiddenModules.includes(target.id))

  function toPercent(event: ReactPointerEvent): { px: number; py: number } {
    const rect = stageRef.current!.getBoundingClientRect()
    return {
      px: clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100),
      py: clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100),
    }
  }

  function updateHotspot(id: string, patch: Partial<RoomHotspot>) {
    setDraft((prev) => ({
      ...prev,
      hotspots: prev.hotspots.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }))
  }

  function handleStageDown(event: ReactPointerEvent) {
    if (event.target !== event.currentTarget) return
    stageRef.current?.setPointerCapture(event.pointerId)
    const { px, py } = toPercent(event)
    setDrag({ kind: 'draw', startX: px, startY: py, x: px, y: py, w: 0, h: 0 })
  }

  function handleHotspotDown(event: ReactPointerEvent, hotspot: RoomHotspot) {
    event.stopPropagation()
    stageRef.current?.setPointerCapture(event.pointerId)
    const { px, py } = toPercent(event)
    setDrag({ kind: 'move', id: hotspot.id, grabX: px - hotspot.x, grabY: py - hotspot.y })
  }

  function handleResizeDown(event: ReactPointerEvent, hotspot: RoomHotspot) {
    event.stopPropagation()
    stageRef.current?.setPointerCapture(event.pointerId)
    setDrag({ kind: 'resize', id: hotspot.id })
  }

  function handleCornerDown(event: ReactPointerEvent, hotspot: RoomHotspot, corner: number) {
    event.stopPropagation()
    stageRef.current?.setPointerCapture(event.pointerId)
    setDrag({ kind: 'corner', id: hotspot.id, corner })
  }

  /** Rect ↔ freeform: corners start on the rectangle; leaving freeform keeps the bounding box. */
  function toggleFreeform(hotspot: RoomHotspot) {
    updateHotspot(hotspot.id, { quad: hotspot.quad ? undefined : rectQuad(hotspot) })
  }

  function handleMove(event: ReactPointerEvent) {
    if (!drag) return
    const { px, py } = toPercent(event)
    if (drag.kind === 'draw') {
      setDrag({
        ...drag,
        x: Math.min(drag.startX, px),
        y: Math.min(drag.startY, py),
        w: Math.abs(px - drag.startX),
        h: Math.abs(py - drag.startY),
      })
    } else if (drag.kind === 'move') {
      const hotspot = draft.hotspots.find((h) => h.id === drag.id)
      if (!hotspot) return
      const x = clamp(px - drag.grabX, 0, 100 - hotspot.w)
      const y = clamp(py - drag.grabY, 0, 100 - hotspot.h)
      if (hotspot.quad) {
        const dx = x - hotspot.x
        const dy = y - hotspot.y
        updateHotspot(drag.id, {
          x,
          y,
          quad: hotspot.quad.map((point) => ({ x: point.x + dx, y: point.y + dy })) as Quad,
        })
      } else {
        updateHotspot(drag.id, { x, y })
      }
    } else if (drag.kind === 'corner') {
      const hotspot = draft.hotspots.find((h) => h.id === drag.id)
      if (!hotspot?.quad) return
      const quad = hotspot.quad.map((point, index) =>
        index === drag.corner ? { x: clamp(px, 0, 100), y: clamp(py, 0, 100) } : point,
      ) as Quad
      updateHotspot(drag.id, { quad, ...quadBounds(quad) })
    } else {
      const hotspot = draft.hotspots.find((h) => h.id === drag.id)
      if (!hotspot) return
      updateHotspot(drag.id, {
        w: clamp(px - hotspot.x, 2, 100 - hotspot.x),
        h: clamp(py - hotspot.y, 2, 100 - hotspot.y),
      })
    }
  }

  function handleUp() {
    if (drag?.kind === 'draw' && drag.w > 1.5 && drag.h > 1.5) {
      setDraft((prev) => ({
        ...prev,
        hotspots: [
          ...prev.hotspots,
          { id: newHotspotId(), target: targets[0].id, x: drag.x, y: drag.y, w: drag.w, h: drag.h },
        ],
      }))
    }
    setDrag(null)
  }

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
      window.alert('Video wallpapers up to ~80 MB are supported — try a shorter or more compressed loop.')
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
        video.onerror = () => window.alert('Could not read that video file.')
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
      if (!file) return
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
    <div ref={containerRef} className="relative h-full touch-none overflow-hidden bg-room-bg text-room-ink select-none">
      <div style={stageStyle}>
        {wallpaper.kind === 'video' ? (
          <video
            src={wallpaper.src}
            autoPlay
            muted
            loop
            playsInline
            className="absolute inset-0 h-full w-full object-fill select-none"
          />
        ) : (
          <img src={wallpaper.src} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none" />
        )}
        {scrim && <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: scrim }} />}
        {/* Interaction surface */}
        <div
          ref={stageRef}
          className="absolute inset-0 cursor-crosshair"
          onPointerDown={handleStageDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
        >
          {draft.hotspots.map((hotspot) => {
            const target = getRoomTarget(hotspot.target)
            const accent = target?.accent ?? '#fff'
            if (hotspot.quad) {
              // Freeform: shaped fill moves the quad, SVG draws it, one
              // handle per corner. Empty bounding-box corners stay
              // click-through so the stage underneath can still draw.
              return (
                <div
                  key={hotspot.id}
                  className="pointer-events-none absolute"
                  style={{
                    left: `${hotspot.x}%`,
                    top: `${hotspot.y}%`,
                    width: `${hotspot.w}%`,
                    height: `${hotspot.h}%`,
                  }}
                >
                  <div
                    className="pointer-events-auto absolute inset-0 cursor-move bg-black/10"
                    style={{ clipPath: quadClipPath(hotspot) }}
                    onPointerDown={(event) => handleHotspotDown(event, hotspot)}
                  />
                  <svg
                    aria-hidden
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                  >
                    <polygon
                      points={quadSvgPoints(hotspot)}
                      fill="none"
                      stroke={accent}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                      style={{ filter: `drop-shadow(0 0 9px color-mix(in srgb, ${accent} 40%, transparent))` }}
                    />
                  </svg>
                  {quadWithinBounds(hotspot).map((point, index) => (
                    <span
                      key={index}
                      className="pointer-events-auto absolute size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border border-black/40"
                      style={{ left: `${point.x}%`, top: `${point.y}%`, backgroundColor: accent }}
                      onPointerDown={(event) => handleCornerDown(event, hotspot, index)}
                    />
                  ))}
                </div>
              )
            }
            return (
              <div
                key={hotspot.id}
                className="absolute cursor-move rounded-xl border-2 bg-black/10"
                style={{
                  left: `${hotspot.x}%`,
                  top: `${hotspot.y}%`,
                  width: `${hotspot.w}%`,
                  height: `${hotspot.h}%`,
                  borderColor: accent,
                  boxShadow: `0 0 18px color-mix(in srgb, ${accent} 40%, transparent)`,
                }}
                onPointerDown={(event) => handleHotspotDown(event, hotspot)}
              >
                <span
                  className="absolute right-0 bottom-0 size-3.5 translate-x-1/2 translate-y-1/2 cursor-nwse-resize rounded-sm border border-black/40"
                  style={{ backgroundColor: accent }}
                  onPointerDown={(event) => handleResizeDown(event, hotspot)}
                />
              </div>
            )
          })}
          {/* Chip rows live at stage level: their placement is clamped to
              the visible room, which a hotspot's own box can't express. */}
          {draft.hotspots.map((hotspot) => (
            <div
              key={`${hotspot.id}-controls`}
              className="absolute z-10 flex items-center gap-1"
              style={chipRowStyle(hotspot, stage)}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <Select
                value={hotspot.target}
                onChange={(event) => updateHotspot(hotspot.id, { target: event.target.value })}
                tone="dark"
                className="h-7 px-1.5 py-0 text-xs"
                aria-label="Hotspot opens"
              >
                {targets.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                aria-label="Free corners"
                title={
                  hotspot.quad ? 'Back to a simple rectangle' : 'Free corners - drag each corner onto an angled surface'
                }
                onClick={() => toggleFreeform(hotspot)}
                className={cn(
                  'flex size-7 items-center justify-center rounded-md bg-black/60 hover:text-room-ink',
                  hotspot.quad ? 'text-room-glow' : 'text-room-ink/80',
                )}
              >
                <Scan className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="Delete hotspot"
                data-tip="Delete hotspot"
                onClick={() =>
                  setDraft((prev) => ({ ...prev, hotspots: prev.hotspots.filter((h) => h.id !== hotspot.id) }))
                }
                className="flex size-7 items-center justify-center rounded-md bg-black/60 text-room-ink/80 hover:text-room-ink"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
          {drag?.kind === 'draw' && drag.w > 0.5 && (
            <div
              className="pointer-events-none absolute rounded-xl border-2 border-dashed border-white/80 bg-white/10"
              style={{ left: `${drag.x}%`, top: `${drag.y}%`, width: `${drag.w}%`, height: `${drag.h}%` }}
            />
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div
        onPointerDown={handleBarDown}
        className={cn(
          'absolute left-1/2 z-10 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-panel border border-white/15 bg-black/60 px-3 py-2 backdrop-blur-sm',
          barAtBottom ? 'bottom-3' : 'top-3',
        )}
      >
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
          className="text-room-ink hover:bg-white/10 hover:text-room-ink"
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
          className={cn(
            'text-room-ink hover:bg-white/10 hover:text-room-ink',
            draft.followDaylight && 'bg-white/15',
          )}
          onClick={() => setDraft((prev) => ({ ...prev, followDaylight: !prev.followDaylight }))}
        >
          <SunMoon className="size-4" /> Time of day
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-tip="Live clock on the monitor hotspot"
          className={cn(
            'text-room-ink hover:bg-white/10 hover:text-room-ink',
            (draft.showClock ?? true) && 'bg-white/15',
          )}
          onClick={() => setDraft((prev) => ({ ...prev, showClock: !(prev.showClock ?? true) }))}
        >
          <Clock3 className="size-4" /> Clock
        </Button>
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
              className="w-20 rounded-control border border-white/15 bg-black/35 px-2 py-1.5 text-xs text-room-ink placeholder:text-room-ink/40 focus:border-white/40 focus:outline-none"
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
              className="w-20 rounded-control border border-white/15 bg-black/35 px-2 py-1.5 text-xs text-room-ink placeholder:text-room-ink/40 focus:border-white/40 focus:outline-none"
            />
          </span>
        )}
        {draft.followDaylight && (
          <div className="flex items-center gap-1">
            {PHASES.map((phaseOption) => (
              <button
                key={phaseOption}
                type="button"
                onClick={() => setPreviewPhase(phaseOption)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs capitalize transition-colors duration-150',
                  previewPhase === phaseOption
                    ? 'bg-room-glow text-room-bg'
                    : 'text-room-ink/70 hover:bg-white/10 hover:text-room-ink',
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
              title={`Upload art for the ${previewPhase} hours; without it the base image gets an ambient tint`}
              className="text-room-ink hover:bg-white/10 hover:text-room-ink"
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
                title={`Remove ${previewPhase} art`}
                onClick={() =>
                  setDraft((prev) => ({ ...prev, customByPhase: { ...prev.customByPhase, [previewPhase]: undefined } }))
                }
                className="flex size-7 items-center justify-center rounded-md text-room-ink/70 hover:bg-white/10 hover:text-room-ink"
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
            className="text-room-ink hover:bg-white/10 hover:text-room-ink"
            data-tip="Restore this preset's default hotspots"
            onClick={() =>
              setDraft((prev) => ({ ...prev, hotspots: activePreset.defaultHotspots.map((h) => ({ ...h })) }))
            }
          >
            <RotateCcw className="size-4" /> Reset spots
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          data-tip={comboText('escape')}
          data-tip-side={barAtBottom ? 'top' : undefined}
          aria-keyshortcuts={comboAria('escape')}
          className="text-room-ink hover:bg-white/10 hover:text-room-ink"
          onClick={onCancel}
        >
          <X className="size-4" /> Cancel
        </Button>
        <Button
          size="sm"
          variant="primary"
          data-tip={comboText('mod+s')}
          data-tip-side={barAtBottom ? 'top' : undefined}
          aria-keyshortcuts={comboAria('mod+s')}
          className="bg-room-glow text-room-bg hover:opacity-90"
          onClick={() => onSave(draft)}
        >
          <Check className="size-4" /> Save room
        </Button>
        <span className="group relative flex">
          <span
            tabIndex={0}
            aria-label="Editor tips"
            className="flex size-7 cursor-help items-center justify-center rounded-md text-room-ink/50 hover:bg-white/10 hover:text-room-ink focus:outline-none"
          >
            <HelpCircle className="size-3.5" />
          </span>
          <span
            className={cn(
              'pointer-events-none absolute right-0 z-20 hidden w-64 rounded-md border border-white/15 bg-black/85 px-2.5 py-2 text-xs leading-relaxed text-room-ink/90 backdrop-blur-sm group-hover:block group-focus-within:block',
              barAtBottom ? 'bottom-full mb-2' : 'top-full mt-2',
            )}
          >
            Drag on the wallpaper to add a hotspot. Paste (Ctrl+V) an image or video to make it the
            wallpaper. Drag this bar up or down (or click the arrows) to move it to the other edge.
          </span>
        </span>
        <button
          type="button"
          aria-label="Move this bar to the other edge"
          data-tip="Move this bar to the other edge"
          onClick={() => setBarAtBottom((value) => !value)}
          className="flex size-7 items-center justify-center rounded-md text-room-ink/50 hover:bg-white/10 hover:text-room-ink"
        >
          <ArrowUpDown className="size-3.5" />
        </button>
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
