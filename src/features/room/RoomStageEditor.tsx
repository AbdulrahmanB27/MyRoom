import { Pentagon, Plus, Square, Trash2 } from 'lucide-react'
import {
  Fragment,
  useEffect,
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
import {
  asRectangle,
  clipPathOf,
  edgeMidpoint,
  insertPoint,
  MIN_POINTS,
  outlineOf,
  rectPoints,
  removePoint,
  scalePoints,
  shapeOf,
  svgPointsOf,
  translatePoints,
  withinBox,
  withShape,
} from './polygon'
import { newHotspotId, type RoomConfig, type RoomHotspot } from './roomConfig'
import { getRoomTarget, getRoomTargets, type RoomTarget } from './targets'
import { useRoomStage, type StageBox } from './useRoomStage'
import type { ResolvedWallpaper } from './presets'

type Drag =
  | { kind: 'draw'; startX: number; startY: number; x: number; y: number; w: number; h: number }
  | { kind: 'move'; id: string; grabX: number; grabY: number }
  | { kind: 'resize'; id: string }
  | { kind: 'point'; id: string; index: number }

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

/** Arrow keys move a hotspot (or a point) 0.5% (Shift: 2%); with Alt they resize a hotspot. */
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** The hotspot moved so its box starts at (x, y), a shaped one's points with it. */
function movedTo(hotspot: RoomHotspot, x: number, y: number): RoomHotspot {
  const shape = shapeOf(hotspot)
  return shape ? withShape(hotspot, translatePoints(shape, x - hotspot.x, y - hotspot.y)) : { ...hotspot, x, y }
}

/** The hotspot resized to w × h from its top-left corner, a shaped one's points stretched with it. */
function resizedTo(hotspot: RoomHotspot, w: number, h: number): RoomHotspot {
  const shape = shapeOf(hotspot)
  return shape ? withShape(hotspot, scalePoints(shape, hotspot, { x: hotspot.x, y: hotspot.y, w, h })) : { ...hotspot, w, h }
}

/** The handle's key for focus: a point or an edge's plus of one hotspot. */
const handleKey = (kind: 'point' | 'edge', id: string, index: number) => `${kind}:${id}:${index}`

/**
 * The illustrated room's editing surface: the wallpaper, then drag on it
 * to draw hotspot regions; drag to move, corner handle to resize,
 * dropdown to choose what each one opens. One hotspot at a time is
 * selected (clicked, focused or just drawn) and shows its chips; a hovered
 * one shows them too, so seven chip rows never pile up on the picture.
 * A selected hotspot can take any shape: pointing at one of its edges
 * shows a plus in the middle — click or drag it for a new point there —
 * its points drag, and a point goes with Delete, Backspace or a
 * double-click (a shape keeps three); Rectangle takes it back to its box.
 * A focused hotspot moves with the arrow keys and resizes with Alt; Tab
 * goes on to its points and pluses, whose arrows nudge and Enter adds.
 * The editor's toolbar picks the wallpaper; this draws it.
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
  // The selected hotspot's point last taken hold of, and the edge pointed at (its plus shows).
  const [selectedPoint, setSelectedPoint] = useState<number | null>(null)
  const [hoveredEdge, setHoveredEdge] = useState<number | null>(null)
  // Leaving a hotspot for its own chip row (a gap away) mustn't drop the row on the way.
  const unhover = useRef<number | undefined>(undefined)
  const stageRef = useRef<HTMLDivElement>(null)
  // A handle to focus once it is drawn: the point just added, or the one before a removed one.
  const pendingFocus = useRef<string | null>(null)
  const { containerRef, stage, stageStyle } = useRoomStage(wallpaper.aspect)
  // Hidden modules can't be picked for new hotspots; one already on the
  // wall keeps its module, listed as hidden (hotspotOptions).
  const hiddenModules = useModuleVisibility((state) => state.hiddenModules)
  const allTargets = getRoomTargets()
  const targets = allTargets.filter((target) => !hiddenModules.includes(target.id))

  useEffect(() => {
    const key = pendingFocus.current
    if (!key) return
    pendingFocus.current = null
    stageRef.current?.querySelector<HTMLElement>(`[data-handle="${key}"]`)?.focus()
  })

  function select(id: string | null) {
    if (id !== selectedId) {
      setSelectedPoint(null)
      setHoveredEdge(null)
    }
    setSelectedId(id)
  }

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

  /** Change one hotspot, from the draft as it is by then. */
  function changeHotspot(id: string, change: (hotspot: RoomHotspot) => RoomHotspot) {
    setDraft((prev) => ({ ...prev, hotspots: prev.hotspots.map((h) => (h.id === id ? change(h) : h)) }))
  }

  function deleteHotspot(id: string) {
    setDraft((prev) => ({ ...prev, hotspots: prev.hotspots.filter((h) => h.id !== id) }))
    if (selectedId === id) select(null)
  }

  /** A point moved to (x, y), kept on the room. */
  function movePoint(id: string, index: number, x: number, y: number) {
    changeHotspot(id, (hotspot) =>
      withShape(
        hotspot,
        outlineOf(hotspot).map((point, at) => (at === index ? { x: clamp(x, 0, 100), y: clamp(y, 0, 100) } : point)),
      ),
    )
  }

  /** A new point in the middle of an edge; it comes selected, so it can be dragged or nudged at once. */
  function addPoint(hotspot: RoomHotspot, edge: number) {
    changeHotspot(hotspot.id, (current) => withShape(current, insertPoint(outlineOf(current), edge)))
    setSelectedPoint(edge + 1)
    setHoveredEdge(null)
  }

  function deletePoint(hotspot: RoomHotspot, index: number) {
    const outline = outlineOf(hotspot)
    if (outline.length <= MIN_POINTS) return
    changeHotspot(hotspot.id, (current) => withShape(current, removePoint(outlineOf(current), index)))
    setSelectedPoint(null)
    return index > 0 ? index - 1 : 0
  }

  function handleStageDown(event: ReactPointerEvent) {
    if (event.target !== event.currentTarget) return
    // A click on the bare picture lets go of the selection (or starts drawing the next one).
    select(null)
    stageRef.current?.setPointerCapture(event.pointerId)
    const { px, py } = toPercent(event)
    setDrag({ kind: 'draw', startX: px, startY: py, x: px, y: py, w: 0, h: 0 })
  }

  function handleHotspotDown(event: ReactPointerEvent, hotspot: RoomHotspot) {
    event.stopPropagation()
    select(hotspot.id)
    stageRef.current?.setPointerCapture(event.pointerId)
    const { px, py } = toPercent(event)
    setDrag({ kind: 'move', id: hotspot.id, grabX: px - hotspot.x, grabY: py - hotspot.y })
  }

  function handleResizeDown(event: ReactPointerEvent, hotspot: RoomHotspot) {
    event.stopPropagation()
    select(hotspot.id)
    stageRef.current?.setPointerCapture(event.pointerId)
    setDrag({ kind: 'resize', id: hotspot.id })
  }

  function handlePointDown(event: ReactPointerEvent, hotspot: RoomHotspot, index: number) {
    event.stopPropagation()
    select(hotspot.id)
    setSelectedPoint(index)
    // Held by the point itself, not the stage: its moves still bubble up to
    // the stage, and a double-click still lands on the point (one held by
    // the stage would go to the stage).
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({ kind: 'point', id: hotspot.id, index })
  }

  /** Down on an edge's plus: the new point is there, and a drag carries it on. */
  function handlePlusDown(event: ReactPointerEvent, hotspot: RoomHotspot, edge: number) {
    event.stopPropagation()
    event.preventDefault()
    addPoint(hotspot, edge)
    pendingFocus.current = handleKey('point', hotspot.id, edge + 1)
    stageRef.current?.setPointerCapture(event.pointerId)
    setDrag({ kind: 'point', id: hotspot.id, index: edge + 1 })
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
      changeHotspot(hotspot.id, (current) => resizedTo(current, w, h))
    } else {
      const x = clamp(hotspot.x + dx * step, 0, 100 - hotspot.w)
      const y = clamp(hotspot.y + dy * step, 0, 100 - hotspot.h)
      changeHotspot(hotspot.id, (current) => movedTo(current, x, y))
    }
  }

  function handlePointKey(event: KeyboardEvent, hotspot: RoomHotspot, index: number) {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      const next = deletePoint(hotspot, index)
      if (next !== undefined) pendingFocus.current = handleKey('point', hotspot.id, next)
      return
    }
    const arrow = ARROWS[event.key]
    if (!arrow || event.altKey) return
    event.preventDefault()
    const step = event.shiftKey ? 2 : 0.5
    const point = outlineOf(hotspot)[index]
    movePoint(hotspot.id, index, point.x + arrow[0] * step, point.y + arrow[1] * step)
  }

  function handlePlusKey(event: KeyboardEvent, hotspot: RoomHotspot, edge: number) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    addPoint(hotspot, edge)
    pendingFocus.current = handleKey('point', hotspot.id, edge + 1)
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
      changeHotspot(drag.id, (current) => movedTo(current, x, y))
    } else if (drag.kind === 'point') {
      movePoint(drag.id, drag.index, px, py)
    } else {
      changeHotspot(drag.id, (current) => ({
        ...current,
        w: clamp(px - current.x, 2, 100 - current.x),
        h: clamp(py - current.y, 2, 100 - current.y),
      }))
    }
  }

  function handleUp() {
    if (drag?.kind === 'draw' && drag.w > 1.5 && drag.h > 1.5) {
      // A new region opens the first module not on the wall yet, and comes
      // selected, so its target is right there to change.
      const unmapped = targets.find((target) => !draft.hotspots.some((h) => h.target === target.id)) ?? targets[0]
      const hotspot: RoomHotspot = { id: newHotspotId(), target: unmapped.id, x: drag.x, y: drag.y, w: drag.w, h: drag.h }
      setDraft((prev) => ({ ...prev, hotspots: [...prev.hotspots, hotspot] }))
      select(hotspot.id)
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
      'aria-description':
        'Arrow keys move it, Shift for bigger steps; Alt with the arrows resizes it. Tab goes on to its points and the pluses on its edges.',
      onFocus: () => select(hotspot.id),
      onKeyDown: (event: KeyboardEvent) => handleHotspotKey(event, hotspot),
    } as const
  }

  /**
   * The selected hotspot's shape handles, over the stage: a wide invisible
   * line along each edge (pointing at it shows that edge's plus), the
   * pluses, and — once it has a shape — its points, in order round it so
   * Tab walks the outline.
   */
  function shapeHandles(hotspot: RoomHotspot, accent: string) {
    const shape = shapeOf(hotspot)
    const outline = shape ?? rectPoints(hotspot)
    const count = outline.length
    const atMinimum = count <= MIN_POINTS
    // An edge's middle stretch: its ends are the points' (and a rectangle's resize grip's).
    const along = (from: number, to: number, share: number) => from + (to - from) * share
    return (
      <div className="room-smoke pointer-events-none absolute inset-0 z-[5]">
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          {outline.map((point, edge) => {
            const next = outline[(edge + 1) % count]
            return (
              <line
                key={edge}
                x1={along(point.x, next.x, 0.2)}
                y1={along(point.y, next.y, 0.2)}
                x2={along(point.x, next.x, 0.8)}
                y2={along(point.y, next.y, 0.8)}
                stroke="transparent"
                strokeWidth={16}
                vectorEffect="non-scaling-stroke"
                pointerEvents="stroke"
                className="cursor-move"
                onPointerEnter={() => setHoveredEdge(edge)}
                onPointerLeave={() => setHoveredEdge((current) => (current === edge ? null : current))}
                onPointerDown={(event) => handleHotspotDown(event, hotspot)}
              />
            )
          })}
        </svg>
        {outline.map((point, index) => {
          const middle = edgeMidpoint(outline, index)
          const pointSelected = selectedPoint === index
          return (
            <Fragment key={index}>
              {shape && (
                <span
                  role="button"
                  tabIndex={0}
                  data-handle={handleKey('point', hotspot.id, index)}
                  aria-roledescription="point"
                  aria-label={`Point ${index + 1} of ${count}`}
                  aria-description={
                    atMinimum
                      ?'Arrow keys move it, Shift for bigger steps. A shape keeps at least three points.'
                      : 'Arrow keys move it, Shift for bigger steps; Delete removes it.'
                  }
                  className={cn(
                    'pointer-events-auto absolute size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border border-black/50',
                    // A bigger invisible grip round the small dot.
                    'before:absolute before:-inset-1.5 pointer-coarse:before:-inset-3.5',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                    pointSelected && 'ring-2 ring-white ring-offset-1 ring-offset-black/60',
                  )}
                  style={{ left: `${point.x}%`, top: `${point.y}%`, backgroundColor: accent }}
                  onPointerDown={(event) => handlePointDown(event, hotspot, index)}
                  onDoubleClick={() => deletePoint(hotspot, index)}
                  onFocus={() => {
                    select(hotspot.id)
                    setSelectedPoint(index)
                  }}
                  onKeyDown={(event) => handlePointKey(event, hotspot, index)}
                />
              )}
              <span
                role="button"
                tabIndex={0}
                data-handle={handleKey('edge', hotspot.id, index)}
                aria-label={`Add a point after point ${index + 1}`}
                data-tip="Add a point here"
                className={cn(
                  'pointer-events-auto absolute flex size-5 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full',
                  'border border-white/70 bg-black/70 text-room-ink shadow-[0_1px_4px_rgb(0_0_0/0.4)] transition-opacity duration-150',
                  'before:absolute before:-inset-1.5 pointer-coarse:size-7',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                  // Shown on its edge's hover or its own focus; a touch screen has no hover, so there it always shows.
                  hoveredEdge === index ? 'opacity-100' : 'opacity-0 focus-visible:opacity-100 pointer-coarse:opacity-100',
                )}
                style={{ left: `${middle.x}%`, top: `${middle.y}%` }}
                onPointerEnter={() => setHoveredEdge(index)}
                onPointerLeave={() => setHoveredEdge((current) => (current === index ? null : current))}
                onPointerDown={(event) => handlePlusDown(event, hotspot, index)}
                onFocus={() => select(hotspot.id)}
                onKeyDown={(event) => handlePlusKey(event, hotspot, index)}
              >
                <Plus aria-hidden className="size-3" />
              </span>
            </Fragment>
          )
        })}
      </div>
    )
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
            const shape = shapeOf(hotspot)
            const box = {
              left: `${hotspot.x}%`,
              top: `${hotspot.y}%`,
              width: `${hotspot.w}%`,
              height: `${hotspot.h}%`,
            }
            const handles = selected && shapeHandles(hotspot, accent)
            if (shape) {
              // Shaped: the clipped fill moves it, SVG draws it (and its
              // selection and keyboard ring, round the shape itself). The
              // box's empty corners stay click-through so the stage
              // underneath can still draw. The box takes the focus: a
              // clip-path would clip its ring.
              const points = svgPointsOf(withinBox(shape, hotspot))
              return (
                <Fragment key={hotspot.id}>
                  <div
                    {...hotspotA11y(hotspot, target, hidden)}
                    className="group pointer-events-none absolute outline-none"
                    style={box}
                  >
                    <div
                      className="pointer-events-auto absolute inset-0 cursor-move bg-black/10"
                      style={{ clipPath: clipPathOf(withinBox(shape, hotspot)) }}
                      onPointerDown={(event) => handleHotspotDown(event, hotspot)}
                      onPointerEnter={() => hoverIn(hotspot.id)}
                      onPointerLeave={hoverOut}
                    />
                    {/* The glow is the <svg>'s own filter: Chrome draws no CSS filter on a shape inside one. */}
                    <svg
                      aria-hidden
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className={cn(
                        'pointer-events-none absolute inset-0 h-full w-full overflow-visible',
                        hidden && 'opacity-60',
                      )}
                      style={{ filter: `drop-shadow(0 0 8px color-mix(in srgb, ${accent} 45%, transparent))` }}
                    >
                      <polygon
                        points={points}
                        fill="none"
                        stroke={accent}
                        strokeWidth={2}
                        strokeDasharray={hidden ? '6 5' : undefined}
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                    <svg
                      aria-hidden
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                    >
                      {/* The selection, dashed white round the shape; solid when the keyboard is on it. */}
                      <polygon
                        points={points}
                        fill="none"
                        stroke="white"
                        strokeWidth={2}
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                        className={cn(
                          selected ? 'opacity-90 [stroke-dasharray:5_4]' : 'opacity-0',
                          'group-focus-visible:opacity-100 group-focus-visible:[stroke-dasharray:none]',
                        )}
                      />
                    </svg>
                  </div>
                  {handles}
                </Fragment>
              )
            }
            return (
              <Fragment key={hotspot.id}>
                <div
                  {...hotspotA11y(hotspot, target, hidden)}
                  className={cn(
                    'absolute cursor-move rounded-xl border-2 bg-black/10',
                    // A hotspot whose module is hidden: dashed and dimmed, it opens nothing in the room.
                    hidden && 'border-dashed opacity-60',
                    // The keyboard's focus ring, and the selection: white, the same for every module.
                    // (No outline-none here: it zeroes the outline style these rings draw with.)
                    'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white',
                    selected && 'outline-2 outline-offset-2 outline-white/90',
                  )}
                  style={{
                    ...box,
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
                {handles}
              </Fragment>
            )
          })}
          {/* Chip rows live at stage level: their placement is clamped to
              the visible room and kept off the toolbar, which a hotspot's
              own box can't express. */}
          {chipped.map((hotspot) => {
            const shaped = !!shapeOf(hotspot)
            return (
              <div
                key={`${hotspot.id}-controls`}
                className="room-smoke absolute z-10 flex items-center gap-1"
                style={chipRowStyle(hotspot, stage, toolbar)}
                onPointerDown={(event) => {
                  event.stopPropagation()
                  select(hotspot.id)
                }}
                onPointerEnter={() => hoverIn(hotspot.id)}
                onPointerLeave={hoverOut}
                onFocus={() => select(hotspot.id)}
              >
                <Select
                  value={hotspot.target}
                  onChange={(event) => changeHotspot(hotspot.id, (current) => ({ ...current, target: event.target.value }))}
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
                  aria-label={shaped ? 'Rectangle' : 'Free shape'}
                  data-tip={
                    shaped
                      ? 'Rectangle — back to its box'
                      : 'Free shape — drag its corners, and the plus on an edge adds a point'
                  }
                  onClick={() => {
                    changeHotspot(hotspot.id, (current) =>
                      shaped ? asRectangle(current) : withShape(current, rectPoints(current)),
                    )
                    setSelectedPoint(null)
                  }}
                  className="flex size-7 items-center justify-center rounded-md bg-black/60 text-room-ink-soft transition-colors duration-150 hover:text-room-ink pointer-coarse:size-10"
                >
                  {shaped ? <Square className="size-3.5" /> : <Pentagon className="size-3.5" />}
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
            )
          })}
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
