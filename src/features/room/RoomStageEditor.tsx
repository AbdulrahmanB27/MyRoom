import { Scan, Trash2 } from 'lucide-react'
import {
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
} from 'react'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { Select } from '@/design/components'
import { cn } from '@/design/cn'
import { quadBounds, quadClipPath, quadSvgPoints, quadWithinBounds, rectQuad } from './quad'
import { newHotspotId, type Quad, type RoomConfig, type RoomHotspot } from './roomConfig'
import { getRoomTarget, getRoomTargets } from './targets'
import { useRoomStage, type StageBox } from './useRoomStage'
import type { ResolvedWallpaper } from './presets'

type Drag =
  | { kind: 'draw'; startX: number; startY: number; x: number; y: number; w: number; h: number }
  | { kind: 'move'; id: string; grabX: number; grabY: number }
  | { kind: 'resize'; id: string }
  | { kind: 'corner'; id: string; corner: number }

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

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
 * The illustrated room's editing surface: the wallpaper, then drag on it
 * to draw hotspot regions; drag to move, corner handle to resize,
 * dropdown to choose what each one opens. The editor's toolbar picks the
 * wallpaper; this draws it.
 */
export function RoomStageEditor({
  draft,
  setDraft,
  wallpaper,
  scrim,
}: {
  draft: RoomConfig
  setDraft: Dispatch<SetStateAction<RoomConfig>>
  wallpaper: ResolvedWallpaper
  /** The ambient tint of the hour being previewed, if any. */
  scrim?: string
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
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
                data-tip={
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
    </div>
  )
}
