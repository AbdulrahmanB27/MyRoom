import { describe, expect, it } from 'vitest'
import { DASHBOARD_TARGET, type RoomConfig, type RoomHotspot } from '../roomConfig'
import { boxOfStage, nudge, readClearSettings, stageToBox, tilePositions, tileTargets } from './clearLayout'
import type { StageBox } from '../useRoomStage'

/** The stage useRoomStage measures: the artwork covering the box, centred, overflow cropped. */
function cover(aspect: number, box: { width: number; height: number }): StageBox {
  const width = Math.max(box.width, box.height * aspect)
  const height = width / aspect
  return { width, height, left: (box.width - width) / 2, top: (box.height - height) / 2 }
}

const spot = (target: string, x: number, y: number, w: number, h: number): RoomHotspot => ({
  id: `spot-${target}`,
  target,
  x,
  y,
  w,
  h,
})

const room: Pick<RoomConfig, 'hotspots' | 'clearTiles'> = {
  hotspots: [
    spot(DASHBOARD_TARGET, 50, 40, 10, 20), // centre 55, 50
    spot('tasks', 30, 60, 10, 10), // centre 35, 65
    spot('tasks', 80, 10, 4, 4), // a second tasks spot never wins
    spot('ideas', 0, 0, 4, 4), // centre 2, 2 — near the corner
  ],
}

describe('readClearSettings', () => {
  it('reads an old config (no clear fields) as the illustrated room with every default', () => {
    expect(readClearSettings({ hotspots: [], wallpaperId: 'midnight-study' })).toEqual({
      background: 'room',
      layout: 'tiles',
      dockEdge: 'left',
      cardsSide: 'right',
      tiles: {},
    })
    expect(readClearSettings(null)).toMatchObject({ background: 'room', tiles: {} })
  })

  it('keeps known values and falls back on unknown ones', () => {
    expect(
      readClearSettings({ background: 'clear', clearLayout: 'dock', clearDockEdge: 'top', clearCardsSide: 'left' }),
    ).toMatchObject({ background: 'clear', layout: 'dock', dockEdge: 'top', cardsSide: 'left' })
    const odd = {
      background: 'glass',
      clearLayout: 'grid',
      clearDockEdge: 'middle',
      clearCardsSide: 7,
    } as unknown as Partial<RoomConfig>
    expect(readClearSettings(odd)).toMatchObject({ background: 'room', layout: 'tiles', dockEdge: 'left', cardsSide: 'right' })
  })

  it('drops tiles that are not finite numbers and clamps the rest onto the screen', () => {
    const tiles = {
      tasks: { x: -5, y: 140 },
      ideas: { x: Number.NaN, y: 20 },
      goals: { x: '10', y: 20 },
      habits: null,
      quotes: { x: 12.5, y: 88 },
      schedule: { x: Number.POSITIVE_INFINITY, y: 1 },
    } as unknown as RoomConfig['clearTiles']
    expect(readClearSettings({ clearTiles: tiles }).tiles).toEqual({
      tasks: { x: 0, y: 100 },
      quotes: { x: 12.5, y: 88 },
    })
    expect(readClearSettings({ clearTiles: [] as unknown as RoomConfig['clearTiles'] }).tiles).toEqual({})
  })
})

describe('stage to box mapping', () => {
  it('maps a 16:9 artwork cropped at the sides of a 1440×852 room', () => {
    const stage = cover(16 / 9, { width: 1440, height: 852 })
    expect(stage.top).toBe(0)
    expect(stage.left).toBeLessThan(0) // the artwork is wider than the room
    expect(boxOfStage(stage).width).toBeCloseTo(1440)
    expect(boxOfStage(stage).height).toBeCloseTo(852)
    // The middle stays the middle; the sides move inward by the crop.
    expect(stageToBox({ x: 50, y: 50 }, stage).x).toBeCloseTo(50)
    const left = stageToBox({ x: 10, y: 25 }, stage)
    expect(left.x).toBeCloseTo(((stage.left + 0.1 * stage.width) / 1440) * 100)
    expect(left.x).toBeCloseTo(7.93, 1)
    expect(left.y).toBeCloseTo(25)
  })

  it('maps a 4:3 artwork cropped at the top and bottom of a wide room', () => {
    const stage = cover(4 / 3, { width: 1440, height: 852 })
    expect(stage.left).toBe(0)
    expect(stage.top).toBeLessThan(0)
    const point = stageToBox({ x: 20, y: 10 }, stage)
    expect(point.x).toBeCloseTo(20)
    expect(point.y).toBeCloseTo(((stage.top + 0.1 * stage.height) / 852) * 100)
    expect(point.y).toBeLessThan(10)
  })

  it('takes the stage and the box to coincide before anything was measured', () => {
    expect(stageToBox({ x: 33, y: 44 }, null)).toEqual({ x: 33, y: 44 })
  })
})

describe('tilePositions', () => {
  const stage = cover(16 / 9, { width: 1440, height: 852 })

  it('puts each tile where its first hotspot is, kept off the screen edges', () => {
    const positions = tilePositions(tileTargets(['tasks', 'ideas']), room, stage)
    expect(positions[DASHBOARD_TARGET].x).toBeCloseTo(stageToBox({ x: 55, y: 50 }, stage).x)
    expect(positions[DASHBOARD_TARGET].y).toBeCloseTo(50)
    expect(positions.tasks.x).toBeCloseTo(stageToBox({ x: 35, y: 65 }, stage).x)
    expect(positions.tasks.y).toBeCloseTo(65)
    expect(positions.ideas).toEqual({ x: 6, y: 8 })
  })

  it('prefers a dragged tile, then the hotspot, then a slot along the bottom', () => {
    const dragged = { ...room, clearTiles: { tasks: { x: 70, y: 20 } } }
    const positions = tilePositions(tileTargets(['tasks', 'schedule', 'habits']), dragged, stage)
    expect(positions.tasks).toEqual({ x: 70, y: 20 })
    // Nothing maps Schedule or Habits: the first two bottom slots, in order.
    expect(positions.schedule).toEqual({ x: 8, y: 90 })
    expect(positions.habits).toEqual({ x: 18, y: 90 })
  })

  it('ignores a stored tile with a broken coordinate and falls back to its hotspot', () => {
    const broken = { ...room, clearTiles: { tasks: { x: Number.NaN, y: 1 } } }
    expect(tilePositions(['tasks'], broken, null).tasks).toEqual({ x: 35, y: 65 })
  })
})

describe('nudge', () => {
  it('moves by the step and stays on screen', () => {
    expect(nudge({ x: 50, y: 50 }, 1, -5)).toEqual({ x: 51, y: 45 })
    expect(nudge({ x: 99.5, y: 2 }, 5, -5)).toEqual({ x: 100, y: 0 })
  })
})
