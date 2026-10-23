import { Scan, Trash2 } from 'lucide-react'
import {
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
} from 'react'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { Select } from '@/design/components'
import { cn } from '@/design/cn'
import { quadBounds, quadClipPath, quadSvgPoints, quadWithinBounds, rectQuad } from './quad'
import { newHotspotId, type Quad, type RoomConfig, type RoomHotspot } from './roomConfig'
import { getRoomTarget, getRoomTargets, type RoomTarget } from './targets'
import { useRoomStage, type StageBox } from './useRoomStage'
import type { ResolvedWallpaper } from './presets'

type Drag =
  | { kind: 'draw'; startX: number; startY: number; x: number; y: number; w: number; h: number }
  | { kind: 'move'; id: string; grabX: number; grabY: number }
  | { kind: 'resize'; id: string }
  | { kind: 'corner'; id: string; corner: number }

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/** Roughly the widest chip row (target select + two icon buttons). */
const CHIP_ROW_WIDTH = 210
// A touch screen's chips are 40px, a mouse's 28.
const CHIP_ROW_HEIGHT = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 40 : 28
const CHIP_GAP = 8
const EDGE = 6

/** A box in the editor's own coordinates (the room's container), e.g. the toolbar. */
export interface EditorBox {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Places a hotspot's chip row so it stays reachable: above the region by
 * default, flipped below when the top would leave the screen or run under
 * the editor's toolbar, and shifted along the edges so it never runs off.
 * Clamped against the VISIBLE room, not the stage — the wallpaper is sized
 * to cover, so its left/top are negative whenever the artwork is cropped
 * by the window.
 */
function chipRowStyle(hotspot: RoomHotspot, stage: StageBox | null, toolbar: EditorBox | null): CSSProperties {
  if (!stage) return { left: `${hotspot.x}%`, top: `calc(${hotspot.y}% - ${CHIP_ROW_HEIGHT + CHIP_GAP}px)` }
  const viewLeft = -stage.left
  const viewTop = -stage.top
  const viewRight = stage.width + stage.left
  const viewBottom = stage.height + stage.top
  const x = (hotspot.x / 100) * stage.width
  const top = (hotspot.y / 100) * stage.height
  const bottom = ((hotspot.y + hotspot.h) / 100) * stage.height
  const left = clamp(x, viewLeft + EDGE, Math.max(viewLeft + EDGE, viewRight - CHIP_ROW_WIDTH - EDGE))
  // The toolbar, in the stage's coordinates.
  const bar = toolbar && {
    left: toolbar.left - stage.left,
    top: toolbar.top - stage.top,
    right: toolbar.left + toolbar.width - stage.left,
    bottom: toolbar.top + toolbar.height - stage.top,
  }
  const underBar = (y: number) =>
    !!bar &&
    left < bar.right &&
    left + CHIP_ROW_WIDTH > bar.left &&
    y < bar.bottom + CHIP_GAP &&
    y + CHIP_ROW_HEIGHT > bar.top - CHIP_GAP
  const fits = (y: number) => y >= viewTop + EDGE && y + CHIP_ROW_HEIGHT <= viewBottom - EDGE && !underBar(y)
  const above = top - CHIP_ROW_HEIGHT - CHIP_GAP
  const below = bottom + CHIP_GAP
  let y = fits(above) ? above : fits(below) ? below : clamp(above, viewTop + EDGE, viewBottom - CHIP_ROW_HEIGHT - EDGE)
  // A hotspot taller than the screen, hemmed in by the bar: the row goes on the open side of the bar.
  if (bar && underBar(y)) {
    const barNearTop = bar.top + bar.bottom < viewTop + viewBottom
    y = barNearTop ? bar.bottom + CHIP_GAP : bar.top - CHIP_GAP - CHIP_ROW_HEIGHT
  }
  return { left, top: y }
}

/** Arrow keys move a hotspot 0.5% (Shift: 2%); with Alt they resize it. */
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** The hotspot moved so its box starts at (x, y), a freeform one's corners with it. */
function movedTo(hotspot: RoomHotspot, x: number, y: number): Partial<RoomHotspot> {
  if (!hotspot.quad) return { x, y }
  const dx = x - hotspot.x
  const dy = y - hotspot.y
  return { x, y, quad: hotspot.quad.map((point) => ({ x: point.x + dx, y: point.y + dy })) as Quad }
}

/** The hotspot resized to w × h from its top-left corner, a freeform one's corners scaled with it. */
function resizedTo(hotspot: RoomHotspot, w: number, h: number): Partial<RoomHotspot> {
  if (!hotspot.quad) return { w, h }
  const sx = w / (hotspot.w || 1)
  const sy = h / (hotspot.h || 1)
  const quad = hotspot.quad.map((point) => ({
    x: hotspot.x + (point.x - hotspot.x) * sx,
    y: hotspot.y + (point.y - hotspot.y) * sy,
  })) as Quad
  return { quad, ...quadBounds(quad) }
}

/**
 * The illustrated room's editing surface: the wallpaper, then drag on it
 * to draw hotspot regions; drag to move, corner handle to resize,
 * dropdown to choose what each one opens. One hotspot at a time is
 * selected (clicked, focused or just drawn) and shows its chips; a hovered
 * one shows them too, so seven chip rows never pile up on the picture.
 * A focused hotspot moves with the arrow keys and resizes with Alt. The
 * editor's toolbar picks the wallpaper; this draws it.
 */
export function RoomStageEditor({
  draft,
  setDraft,
  wallpaper,
  scrim,
  toolbar,
}: {
  draft: RoomConfig
  setDraft: Dispatch<SetStateAction<RoomConfig>>
  wallpaper: ResolvedWallpaper
  /** The ambient tint of the hour being previewed, if any. */
  scrim?: string
  /** Where the editor's toolbar sits, so no chip row goes under it. */
  toolbar: EditorBox | null
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  // Leaving a hotspot for its own chip row (a gap away) mustn't drop the row on the way.
  const unhover = useRef<number | undefined>(undefined)
  const stageRef = useRef<HTMLDivElement>(null)
  const { containerRef, stage, stageStyle } = useRoomStage(wallpaper.aspect)
  // Hidden modules can't be picked for new hotspots; one already on the
  // wall keeps its module, listed as hidden (hotspotOptions).
  const hiddenModules = useModuleVisibility((state) => state.hiddenModules)
  const allTargets = getRoomTargets()
  const targets = allTargets.filter((target) => !hiddenModules.includes(target.id))

  function hoverIn(id: string) {
    window.clearTimeout(unhover.current)
    setHoveredId(id)
  }

  function hoverOut() {
    window.clearTimeout(unhover.current)
    unhover.current = window.setTimeout(() => setHoveredId(null), 200)
  }

  /**
   * What a hotspot's select offers: the shown modules, plus its own module
   * when that is hidden — named so, never silently shown as the first
   * option (which touching the select would then make true).
   */
  function hotspotOptions(hotspot: RoomHotspot): Pick<RoomTarget, 'id' | 'name'>[] {
    if (targets.some((target) => target.id === hotspot.target)) return targets
    const own = allTargets.find((target) => target.id === hotspot.target)
    return [...targets, { id: hotspot.target, name: `${own?.name ?? 'A removed module'} (hidden)` }]
  }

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

  function deleteHotspot(id: string) {
    setDraft((prev) => ({ ...prev, hotspots: prev.hotspots.filter((h) => h.id !== id) }))
    if (selectedId === id) setSelectedId(null)
  }

  function handleStageDown(event: ReactPointerEvent) {
    if (event.target !== event.currentTarget) return
    // A click on the bare picture lets go of the selection (or starts drawing the next one).
    setSelectedId(null)
    stageRef.current?.setPointerCapture(event.pointerId)
    const { px, py } = toPercent(event)
    setDrag({ kind: 'draw', startX: px, startY: py, x: px, y: py, w: 0, h: 0 })
  }

  function handleHotspotDown(event: ReactPointerEvent, hotspot: RoomHotspot) {
    event.stopPropagation()
    setSelectedId(hotspot.id)
    stageRef.current?.setPointerCapture(event.pointerId)
    const { px, py } = toPercent(event)
    setDrag({ kind: 'move', id: hotspot.id, grabX: px - hotspot.x, grabY: py - hotspot.y })
  }

  function handleResizeDown(event: ReactPointerEvent, hotspot: RoomHotspot) {
    event.stopPropagation()
    setSelectedId(hotspot.id)
    stageRef.current?.setPointerCapture(event.pointerId)
    setDrag({ kind: 'resize', id: hotspot.id })
  }

  function handleCornerDown(event: ReactPointerEvent, hotspot: RoomHotspot, corner: number) {
    event.stopPropagation()
    setSelectedId(hotspot.id)
    stageRef.current?.setPointerCapture(event.pointerId)
    setDrag({ kind: 'corner', id: hotspot.id, corner })
  }

  function handleHotspotKey(event: KeyboardEvent, hotspot: RoomHotspot) {
    const arrow = ARROWS[event.key]
    if (!arrow) return
    event.preventDefault()
    const step = event.shiftKey ? 2 : 0.5
    const [dx, dy] = arrow
    if (event.altKey) {
      const w = clamp(hotspot.w + dx * step, 2, 100 - hotspot.x)
      const h = clamp(hotspot.h + dy * step, 2, 100 - hotspot.y)
      updateHotspot(hotspot.id, resizedTo(hotspot, w, h))
    } else {
      const x = clamp(hotspot.x + dx * step, 0, 100 - hotspot.w)
      const y = clamp(hotspot.y + dy * step, 0, 100 - hotspot.h)
      updateHotspot(hotspot.id, movedTo(hotspot, x, y))
    }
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
      updateHotspot(drag.id, movedTo(hotspot, x, y))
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
      // A new region opens the first module not on the wall yet, and comes
      // selected, so its target is right there to change.
      const unmapped = targets.find((target) => !draft.hotspots.some((h) => h.target === target.id)) ?? targets[0]
      const hotspot: RoomHotspot = { id: newHotspotId(), target: unmapped.id, x: drag.x, y: drag.y, w: drag.w, h: drag.h }
      setDraft((prev) => ({ ...prev, hotspots: [...prev.hotspots, hotspot] }))
      setSelectedId(hotspot.id)
    }
    setDrag(null)
  }

  /** The keyboard face of a hotspot: focusable, named, movable. */
  function hotspotA11y(hotspot: RoomHotspot, target: RoomTarget | undefined, hidden: boolean) {
    return {
      tabIndex: 0,
      role: 'button',
      'aria-roledescription': 'movable hotspot',
      'aria-label': `${target?.name ?? 'Missing module'}${hidden ? ' (hidden)' : ''} hotspot`,
      'aria-description': 'Arrow keys move it, Shift for bigger steps; Alt with the arrows resizes it.',
      onFocus: () => setSelectedId(hotspot.id),
      onKeyDown: (event: KeyboardEvent) => handleHotspotKey(event, hotspot),
    } as const
  }

  // The chip rows on show: the selected hotspot's, and the hovered one's.
  const chipped = draft.hotspots.filter((hotspot) => hotspot.id === selectedId || hotspot.id === hoveredId)

  return (
    <div ref={containerRef} className="absolute inset-0">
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
            const hidden = !targets.some((shown) => shown.id === hotspot.target)
            const selected = hotspot.id === selectedId
            // The keyboard's focus ring, and the selection: white, the same for every module.
            // (No outline-none here: it zeroes the outline style these rings draw with.)
            const ring = cn(
              'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white',
              selected && 'outline-2 outline-offset-2 outline-white/90',
            )
            if (hotspot.quad) {
              // Freeform: shaped fill moves the quad, SVG draws it, one
              // handle per corner. Empty bounding-box corners stay
              // click-through so the stage underneath can still draw. The
              // box takes the focus: a clip-path would clip its ring.
              return (
                <div
                  key={hotspot.id}
                  {...hotspotA11y(hotspot, target, hidden)}
                  className={cn('pointer-events-none absolute rounded-sm', ring, selected && 'outline-dashed')}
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
                    onPointerEnter={() => hoverIn(hotspot.id)}
                    onPointerLeave={hoverOut}
                  />
                  <svg
                    aria-hidden
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className={cn(
                      'pointer-events-none absolute inset-0 h-full w-full overflow-visible',
                      hidden && 'opacity-60',
                    )}
                  >
                    <polygon
                      points={quadSvgPoints(hotspot)}
                      fill="none"
                      stroke={accent}
                      strokeWidth={2}
                      strokeDasharray={hidden ? '6 5' : undefined}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                      style={{ filter: `drop-shadow(0 0 9px color-mix(in srgb, ${accent} 40%, transparent))` }}
                    />
                  </svg>
                  {quadWithinBounds(hotspot).map((point, index) => (
                    <span
                      key={index}
                      className={cn(
                        'pointer-events-auto absolute size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border border-black/40',
                        // A bigger invisible grip round the small dot.
                        'before:absolute before:-inset-1.5 pointer-coarse:before:-inset-3.5',
                      )}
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
                {...hotspotA11y(hotspot, target, hidden)}
                className={cn(
                  'absolute cursor-move rounded-xl border-2 bg-black/10',
                  // A hotspot whose module is hidden: dashed and dimmed, it opens nothing in the room.
                  hidden && 'border-dashed opacity-60',
                  ring,
                )}
                style={{
                  left: `${hotspot.x}%`,
                  top: `${hotspot.y}%`,
                  width: `${hotspot.w}%`,
                  height: `${hotspot.h}%`,
                  borderColor: accent,
                  boxShadow: `0 0 18px color-mix(in srgb, ${accent} 40%, transparent)`,
                }}
                onPointerDown={(event) => handleHotspotDown(event, hotspot)}
                onPointerEnter={() => hoverIn(hotspot.id)}
                onPointerLeave={hoverOut}
              >
                <span
                  className={cn(
                    'absolute right-0 bottom-0 size-3.5 translate-x-1/2 translate-y-1/2 cursor-nwse-resize rounded-sm border border-black/40',
                    'before:absolute before:-inset-1.5 pointer-coarse:before:-inset-3.5',
                  )}
                  style={{ backgroundColor: accent }}
                  onPointerDown={(event) => handleResizeDown(event, hotspot)}
                />
              </div>
            )
          })}
          {/* Chip rows live at stage level: their placement is clamped to
              the visible room and kept off the toolbar, which a hotspot's
              own box can't express. */}
          {chipped.map((hotspot) => (
            <div
              key={`${hotspot.id}-controls`}
              className="room-smoke absolute z-10 flex items-center gap-1"
              style={chipRowStyle(hotspot, stage, toolbar)}
              onPointerDown={(event) => {
                event.stopPropagation()
                setSelectedId(hotspot.id)
              }}
              onPointerEnter={() => hoverIn(hotspot.id)}
              onPointerLeave={hoverOut}
              onFocus={() => setSelectedId(hotspot.id)}
            >
              <Select
                value={hotspot.target}
                onChange={(event) => updateHotspot(hotspot.id, { target: event.target.value })}
                tone="dark"
                className="h-7 px-1.5 py-0 text-xs pointer-coarse:h-10"
                aria-label="Hotspot opens"
              >
                {hotspotOptions(hotspot).map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                aria-label="Free corners"
                aria-pressed={!!hotspot.quad}
                data-tip={
                  hotspot.quad ? 'Back to a simple rectangle' : 'Free corners — drag each corner onto an angled surface'
                }
                onClick={() => toggleFreeform(hotspot)}
                className={cn(
                  'flex size-7 items-center justify-center rounded-md bg-black/60 transition-colors duration-150 hover:text-room-ink pointer-coarse:size-10',
                  hotspot.quad ? 'text-room-glow' : 'text-room-ink-soft',
                )}
              >
                <Scan className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="Delete hotspot"
                data-tip="Delete hotspot"
                onClick={() => deleteHotspot(hotspot.id)}
                className="flex size-7 items-center justify-center rounded-md bg-black/60 text-room-ink-soft transition-colors duration-150 hover:text-room-ink pointer-coarse:size-10"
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
    </div>
  )
}
