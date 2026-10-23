import { LayoutGrid } from 'lucide-react'
import {
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { cn } from '@/design/cn'
import { comboAria, comboText } from '@/design/keyboard'
import { ClockFace } from '../RoomClock'
import { DASHBOARD_TARGET, type ClearPoint } from '../roomConfig'
import { clampPercent, nudge } from './clearLayout'
import { GLOW_REASON } from '../useRoomGlows'
import { GlowDot } from './GlowDot'
import type { ModuleManifest } from '@/core/types'

/** Half a tile, so its centre can't go closer to an edge than that. */
const HALF = { module: { w: 48, h: 42 }, clock: { w: 80, h: 42 }, dashboard: { w: 48, h: 42 } }

function placeStyle(point: ClearPoint, half: { w: number; h: number }): CSSProperties {
  return {
    left: `clamp(${half.w}px, ${point.x}%, calc(100% - ${half.w}px))`,
    top: `clamp(${half.h}px, ${point.y}%, calc(100% - ${half.h}px))`,
    transform: 'translate(-50%, -50%)',
  }
}

/** Half the widest tip (18rem) and a margin: a tile centred closer to a side than this keeps its tip on screen. */
const TIP_REACH_PX = 160

/** A tile's tip, centred under it unless that would run off a side of the screen. */
function tipAlign(xPercent: number): 'start' | 'end' | undefined {
  const reach = (TIP_REACH_PX / Math.max(window.innerWidth, 1)) * 100
  return xPercent > 100 - reach ? 'end' : xPercent < reach ? 'start' : undefined
}

// Glass draws the keyboard focus ring itself, two-tone so it reads on any photo.
const tileClass = cn(
  'glass relative flex h-[84px] flex-col items-center justify-center gap-1.5 rounded-panel',
  'transition duration-150 hover:-translate-y-px hover:bg-glass-hover hover:shadow-lift',
)

// A hovered or focused tile comes forward, so its tip opens over its neighbours, not under them.
const tileSpot = 'absolute hover:z-10 focus-within:z-10'

export interface ClearTilesProps {
  /** The shown modules, in digit order. */
  modules: ModuleManifest[]
  /** Each tile's centre (dashboard clock included), in percent of this box. */
  positions: Record<string, ClearPoint>
  glows: Record<string, string>
  showClock: boolean
  onOpen?: (target: string, element: HTMLElement) => void
  /** The room editor: tiles drag (and nudge with the arrow keys) instead of opening. */
  edit?: { onMove: (target: string, point: ClearPoint) => void }
}

/**
 * Glass tiles: one small tile per module where its hotspot sits on the
 * illustrated room (or wherever the user dragged it), plus the clock tile
 * that opens the dashboard — the monitor of the clear room.
 */
export function ClearTiles({ modules, positions, glows, showClock, onOpen, edit }: ClearTilesProps) {
  const boxRef = useRef<HTMLElement>(null)
  const drag = useRef<{ target: string; dx: number; dy: number; halfW: number; halfH: number } | null>(null)

  function pointerDown(event: ReactPointerEvent<HTMLButtonElement>, target: string) {
    if (!edit || event.button !== 0) return
    const tile = event.currentTarget.getBoundingClientRect()
    drag.current = {
      target,
      dx: event.clientX - (tile.left + tile.width / 2),
      dy: event.clientY - (tile.top + tile.height / 2),
      halfW: tile.width / 2,
      halfH: tile.height / 2,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function pointerMove(event: ReactPointerEvent) {
    const grab = drag.current
    const box = boxRef.current?.getBoundingClientRect()
    if (!edit || !grab || !box || box.width === 0 || box.height === 0) return
    // Kept where the whole tile stays visible, so dragging back never has a dead zone.
    const x = Math.min(Math.max(event.clientX - grab.dx - box.left, grab.halfW), box.width - grab.halfW)
    const y = Math.min(Math.max(event.clientY - grab.dy - box.top, grab.halfH), box.height - grab.halfH)
    edit.onMove(grab.target, { x: clampPercent((x / box.width) * 100), y: clampPercent((y / box.height) * 100) })
  }

  function keyDown(event: KeyboardEvent, target: string) {
    if (!edit) return
    const step = event.shiftKey ? 5 : 1
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    edit.onMove(target, nudge(positions[target] ?? { x: 50, y: 50 }, move[0], move[1]))
  }

  function tileProps(target: string, label: string, digit: string) {
    const point = positions[target] ?? { x: 50, y: 50 }
    // The tip names the module and its key, as the dock's does.
    const name = target === DASHBOARD_TARGET ? 'Dashboard' : label
    // The dot on a lit tile says why in words too.
    const today = glows[target] ? ` — ${GLOW_REASON}` : ''
    return edit
      ? {
          'aria-label': `${label} tile`,
          'aria-roledescription': 'movable tile',
          onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => pointerDown(event, target),
          onPointerMove: pointerMove,
          onPointerUp: () => (drag.current = null),
          onPointerCancel: () => (drag.current = null),
          onKeyDown: (event: KeyboardEvent) => keyDown(event, target),
        }
      : {
          'aria-label': `${target === DASHBOARD_TARGET ? 'Open the dashboard' : `Open ${label}`}${today}`,
          'aria-keyshortcuts': digit ? comboAria(digit) : undefined,
          'data-tip': `${name}${today}${digit ? ` — key ${comboText(digit)}` : ''}`,
          // Near the bottom the tip opens upward, near a side it grows inward: onto the screen.
          'data-tip-side': point.y > 75 ? 'top' : undefined,
          'data-tip-align': tipAlign(point.x),
          onClick: (event: MouseEvent<HTMLButtonElement>) => onOpen?.(target, event.currentTarget),
        }
  }

  const clockHalf = showClock ? HALF.clock : HALF.dashboard
  return (
    <nav
      ref={boxRef}
      aria-label="Modules"
      // In the editor the whole surface is the room's (tiles are dragged there).
      data-desktop={edit ? undefined : ''}
      className={cn('absolute inset-0', edit && 'touch-none select-none')}
    >
      <span className={tileSpot} style={placeStyle(positions[DASHBOARD_TARGET] ?? { x: 50, y: 50 }, clockHalf)}>
        <button
          type="button"
          {...tileProps(DASHBOARD_TARGET, 'Dashboard', '0')}
          className={cn(tileClass, showClock ? 'w-40' : 'w-24', edit && 'cursor-grab active:cursor-grabbing')}
          style={{ borderTopColor: 'var(--color-room-glow)', borderTopWidth: 2 }}
        >
          {showClock ? (
            <ClockFace variant="tile" />
          ) : (
            <>
              <LayoutGrid className="size-6" style={{ color: 'var(--color-ideas)' }} />
              <span className="text-[13px] font-semibold">Dashboard</span>
            </>
          )}
        </button>
      </span>
      {modules.map((module, index) => {
        const accent = glows[module.id] ?? module.accentColor
        return (
          <span
            key={module.id}
            className={tileSpot}
            style={placeStyle(positions[module.id] ?? { x: 50, y: 50 }, HALF.module)}
          >
            <button
              type="button"
              {...tileProps(module.id, module.name, index < 9 ? String(index + 1) : '')}
              className={cn(tileClass, 'w-24', edit && 'cursor-grab active:cursor-grabbing')}
              style={{ borderTopColor: accent, borderTopWidth: 2 }}
            >
              {glows[module.id] && <GlowDot color={glows[module.id]} className="top-2 right-2" />}
              <module.icon className="size-6" style={{ color: module.accentColor }} />
              <span className="max-w-full truncate px-2 text-[13px] font-semibold">{module.name}</span>
            </button>
          </span>
        )
      })}
    </nav>
  )
}
