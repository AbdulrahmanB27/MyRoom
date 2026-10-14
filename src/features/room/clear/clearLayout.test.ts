import { describe, expect, it } from 'vitest'
import { DASHBOARD_TARGET, type ClearScreenCards, type RoomConfig, type RoomHotspot } from '../roomConfig'
import {
  boxOfStage,
  cardOrder,
  cardsPatch,
  freePoint,
  nudge,
  readClearSettings,
  screenCards,
  screenCardsToSave,
  stageToBox,
  tilePositions,
  tileTargets,
  withCardsSide,
  type CardLayout,
} from './clearLayout'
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

const stacked = (side: 'left' | 'right'): CardLayout => ({ side, stack: side, order: [], hidden: [], points: {} })

describe('readClearSettings', () => {
  it('reads an old config (no clear fields) as the illustrated room with every default', () => {
    expect(readClearSettings({ hotspots: [], wallpaperId: 'midnight-study' })).toEqual({
      background: 'room',
      layout: 'tiles',
      dockEdge: 'left',
      dockAutoHide: false,
      glass: 'theme',
      tiles: {},
      cards: stacked('right'),
      screens: 'same',
      screenCards: {},
    })
    expect(readClearSettings(null)).toMatchObject({ background: 'room', tiles: {}, cards: stacked('right') })
  })

  it('reads the dock hiding and the glass, anything unknown at the default', () => {
    expect(readClearSettings({ clearDockAutoHide: true, clearGlass: 'neutral' })).toMatchObject({
      dockAutoHide: true,
      glass: 'neutral',
    })
    const odd = { clearDockAutoHide: 'yes', clearGlass: 'frosted' } as unknown as Partial<RoomConfig>
    expect(readClearSettings(odd)).toMatchObject({ dockAutoHide: false, glass: 'theme' })
  })

  it('reads a 0.1.8 cards config unchanged: its side, in module order, the same on every screen', () => {
    const old = { background: 'clear', clearLayout: 'cards', clearCardsSide: 'left' } as const
    expect(readClearSettings(old)).toMatchObject({ layout: 'cards', cards: stacked('left'), screens: 'same' })
  })

  it('keeps known values and falls back on unknown ones', () => {
    expect(
      readClearSettings({ background: 'clear', clearLayout: 'dock', clearDockEdge: 'top', clearCardsSide: 'left' }),
    ).toMatchObject({ background: 'clear', layout: 'dock', dockEdge: 'top', cards: { side: 'left' } })
    expect(readClearSettings({ clearCardsSide: 'free', clearScreens: 'each' })).toMatchObject({
      cards: { side: 'free', stack: 'right' },
      screens: 'each',
    })
    const odd = {
      background: 'glass',
      clearLayout: 'grid',
      clearDockEdge: 'middle',
      clearCardsSide: 7,
      clearCardsStack: 'up',
      clearCardOrder: 'tasks',
      clearCardPoints: [{ x: 1, y: 2 }],
      clearScreens: 'all',
      clearScreenCards: ['DISPLAY1'],
    } as unknown as Partial<RoomConfig>
    expect(readClearSettings(odd)).toEqual({
      background: 'room',
      layout: 'tiles',
      dockEdge: 'left',
      dockAutoHide: false,
      glass: 'theme',
      tiles: {},
      cards: stacked('right'),
      screens: 'same',
      screenCards: {},
    })
  })

  it('stacks free cards where they were, and ignores a stack on a side that is not free', () => {
    expect(readClearSettings({ clearCardsSide: 'free', clearCardsStack: 'left' }).cards.stack).toBe('left')
    expect(readClearSettings({ clearCardsSide: 'right', clearCardsStack: 'left' }).cards.stack).toBe('right')
  })

  it('cleans the card order and points: strings once, finite points clamped', () => {
    const config = {
      clearCardOrder: ['tasks', 7, 'ideas', 'tasks', '', null, 'dashboard'],
      clearCardPoints: { tasks: { x: 120, y: -3 }, ideas: { x: Number.NaN, y: 4 }, goals: 'here' },
    } as unknown as Partial<RoomConfig>
    expect(readClearSettings(config).cards).toMatchObject({
      order: ['tasks', 'ideas', 'dashboard'],
      points: { tasks: { x: 100, y: 0 } },
    })
  })

  it("repairs each screen's own cards, a missing or broken field taking the shared cards'", () => {
    const config = {
      clearCardsSide: 'left',
      clearCardOrder: ['goals', 'tasks'],
      clearCardPoints: { tasks: { x: 10, y: 20 } },
      clearScreenCards: {
        'DISPLAY#A': { side: 'free', stack: 'right', order: ['ideas'], hidden: ['quotes', 3], points: {} },
        'DISPLAY#B': { side: 'sideways', hidden: 'tasks' },
        'DISPLAY#C': { side: 'free', order: 'goals', points: [] },
        'DISPLAY#D': 'broken',
        '': { side: 'right' },
      },
    } as unknown as Partial<RoomConfig>
    const { screenCards } = readClearSettings(config)
    expect(Object.keys(screenCards)).toEqual(['DISPLAY#A', 'DISPLAY#B', 'DISPLAY#C'])
    expect(screenCards['DISPLAY#A']).toEqual({
      side: 'free',
      stack: 'right',
      order: ['ideas'],
      hidden: ['quotes'],
      points: {},
    })
    // Nothing usable of its own: the shared side, order and points — and nothing hidden.
    expect(screenCards['DISPLAY#B']).toEqual({
      side: 'left',
      stack: 'left',
      order: ['goals', 'tasks'],
      hidden: [],
      points: { tasks: { x: 10, y: 20 } },
    })
    // Free with no stack of its own stacks where the shared cards do.
    expect(screenCards['DISPLAY#C']).toMatchObject({ side: 'free', stack: 'left', order: ['goals', 'tasks'] })
  })

  it('never throws, whatever a field holds', () => {
    const junk = [null, 0, 'x', true, [], {}, [1, 'a'], { x: 1 }, { a: null }, Number.NaN]
    const fields = [
      'clearCardsSide',
      'clearCardsStack',
      'clearCardOrder',
      'clearCardPoints',
      'clearScreens',
      'clearScreenCards',
      'clearTiles',
    ]
    for (const value of junk) {
      for (const field of fields) {
        const config = { [field]: value } as Partial<RoomConfig>
        expect(() => screenCards(readClearSettings(config), 'DISPLAY#A')).not.toThrow()
      }
      const entry = { side: value, stack: value, order: value, hidden: value, points: value }
      const config = { clearScreens: 'each', clearScreenCards: { 'DISPLAY#A': entry } } as unknown as Partial<RoomConfig>
      expect(() => cardsPatch(config, 'DISPLAY#A', (cards) => withCardsSide(cards, 'free'))).not.toThrow()
    }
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

describe('cardOrder', () => {
  const cards = tileTargets(['ideas', 'habits', 'tasks', 'goals'])

  it('is module order (the clock first) until something is reordered', () => {
    expect(cardOrder(cards, [])).toEqual(['dashboard', 'ideas', 'habits', 'tasks', 'goals'])
  })

  it('follows the stored order; cards it does not name go last, in module order', () => {
    // Goals and Habits were not shown when the order was stored.
    const order = cardOrder(cards, ['tasks', 'dashboard', 'ideas'])
    expect(order).toEqual(['tasks', 'dashboard', 'ideas', 'habits', 'goals'])
  })

  it('skips stored ids that are no card now (a hidden module), and names given twice', () => {
    const order = cardOrder(cards, ['quotes', 'goals', 'tasks', 'goals'])
    expect(order).toEqual(['goals', 'tasks', 'dashboard', 'ideas', 'habits'])
  })

  it('leaves out the cards hidden on this screen, wherever they would sit', () => {
    expect(cardOrder(cards, ['tasks', 'ideas'], ['ideas', 'dashboard'])).toEqual(['tasks', 'habits', 'goals'])
  })
})

describe('screen cards', () => {
  const own: ClearScreenCards = { side: 'free', stack: 'left', order: ['ideas'], hidden: ['quotes'], points: {} }
  const shared: Partial<RoomConfig> = {
    clearCardsSide: 'left',
    clearCardOrder: ['tasks'],
    clearScreenCards: { 'DISPLAY#A': own },
  }

  it('shows the shared cards on every screen unless each screen has its own', () => {
    const settings = readClearSettings(shared)
    expect(screenCards(settings, 'DISPLAY#A')).toBe(settings.cards)
    expect(screenCards(settings, undefined)).toBe(settings.cards)
  })

  it("with each screen its own: a screen's own cards, else a copy of the shared ones; no monitor, the shared", () => {
    const settings = readClearSettings({ ...shared, clearScreens: 'each' })
    expect(screenCards(settings, 'DISPLAY#A')).toMatchObject({ side: 'free', order: ['ideas'], hidden: ['quotes'] })
    expect(screenCards(settings, 'DISPLAY#B')).toEqual(settings.cards)
    expect(screenCards(settings, undefined)).toEqual(settings.cards)
    // A key that happens to name something every object inherits is still just a key.
    expect(screenCards(settings, 'constructor')).toEqual(settings.cards)
  })

  it('picking Free keeps the side the cards were stacked on; a side replaces it', () => {
    expect(withCardsSide(stacked('left'), 'free')).toMatchObject({ side: 'free', stack: 'left' })
    const free: CardLayout = { ...stacked('left'), side: 'free' }
    expect(withCardsSide(free, 'right')).toMatchObject({ side: 'right', stack: 'right' })
  })

  it('writes the shared cards when every screen is the same, or there is no monitor', () => {
    const reorder = (cards: CardLayout) => ({ ...cards, order: ['goals', 'tasks'] })
    expect(cardsPatch(shared, 'DISPLAY#A', reorder)).toEqual({
      clearCardsSide: 'left',
      clearCardsStack: 'left',
      clearCardOrder: ['goals', 'tasks'],
      clearCardPoints: {},
    })
    expect(cardsPatch({ ...shared, clearScreens: 'each' }, undefined, reorder)).toMatchObject({
      clearCardOrder: ['goals', 'tasks'],
    })
  })

  it("with each screen its own, writes only this screen's — the first change starts it as a copy", () => {
    const config: Partial<RoomConfig> = { ...shared, clearScreens: 'each' }
    const hideTasks = (cards: CardLayout) => ({ ...cards, hidden: [...cards.hidden, 'tasks'] })
    const patch = cardsPatch(config, 'DISPLAY#B', hideTasks)
    expect(Object.keys(patch)).toEqual(['clearScreenCards'])
    expect(patch.clearScreenCards?.['DISPLAY#B']).toEqual({
      side: 'left',
      stack: 'left',
      order: ['tasks'],
      hidden: ['tasks'],
      points: {},
    })
    // The other screen's cards are kept as they were.
    expect(patch.clearScreenCards?.['DISPLAY#A']).toMatchObject({ side: 'free', order: ['ideas'] })
    expect(readClearSettings({ ...config, ...patch }).cards.order).toEqual(['tasks'])
  })

  it("saves this screen's cards from the draft and every other screen's as they are stored now", () => {
    const opened: Partial<RoomConfig> = { clearScreens: 'each', clearScreenCards: {} }
    const draft = { ...opened, ...cardsPatch(opened, 'DISPLAY#A', (cards) => withCardsSide(cards, 'free')) }
    // Meanwhile the editor on the other screen saved its own cards.
    const latest = { ...opened, ...cardsPatch(opened, 'DISPLAY#B', (cards) => ({ ...cards, hidden: ['ideas'] })) }
    const saved = screenCardsToSave(draft, latest, 'DISPLAY#A')
    expect(saved['DISPLAY#A']).toMatchObject({ side: 'free' })
    expect(saved['DISPLAY#B']).toMatchObject({ hidden: ['ideas'] })
    // No monitor (the app's window), or no cards of its own: what is stored stays.
    expect(screenCardsToSave(draft, latest, undefined)).toEqual(readClearSettings(latest).screenCards)
    expect(screenCardsToSave(opened, latest, 'DISPLAY#A')).toEqual(readClearSettings(latest).screenCards)
  })
})

describe('freePoint', () => {
  // The cards' area: a 1000×800 room box less its 16px gutter.
  const area = { left: 16, top: 16, width: 968, height: 768 }

  it('is the share of the spare width and height to the left of and above the card', () => {
    // A 272×200 card in the right-hand stack: flush right, 44px down (under the room's controls).
    expect(freePoint({ left: 712, top: 60, width: 272, height: 200 }, area)).toEqual({ x: 100, y: (44 / 568) * 100 })
    expect(freePoint({ left: 16, top: 16, width: 272, height: 200 }, area)).toEqual({ x: 0, y: 0 })
    expect(freePoint({ left: 364, top: 300, width: 272, height: 200 }, area)).toEqual({ x: 50, y: 50 })
  })

  it('keeps the whole card inside, however far it is dragged', () => {
    expect(freePoint({ left: -400, top: 2000, width: 272, height: 200 }, area)).toEqual({ x: 0, y: 100 })
  })

  it('is 0 along an axis the card fills', () => {
    expect(freePoint({ left: 16, top: 16, width: 968, height: 900 }, area)).toEqual({ x: 0, y: 0 })
  })
})
