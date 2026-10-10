import { describe, expect, it } from 'vitest'
import { moveItem, reorderTarget, type Box } from './useDragReorder'

const row = (index: number, height = 40): Box => ({ left: 0, top: index * 50, width: 300, height })

describe('moveItem', () => {
  it('moves forward and back', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })
})

describe('reorderTarget', () => {
  const column = [row(0), row(1), row(2), row(3)]

  it('passes a neighbour only once the pointer crosses its middle', () => {
    // Dragging the first row down over the second (top 50, middle 70).
    expect(reorderTarget(column, 0, 100, 60)).toBe(0)
    expect(reorderTarget(column, 0, 100, 80)).toBe(1)
    // Upward over the second from the third: before its middle.
    expect(reorderTarget(column, 2, 100, 80)).toBe(2)
    expect(reorderTarget(column, 2, 100, 60)).toBe(1)
  })

  it('jumps straight to a row further away', () => {
    expect(reorderTarget(column, 0, 100, 175)).toBe(3)
  })

  it('stays put over its own slot, a gap, or nothing', () => {
    expect(reorderTarget(column, 1, 100, 60)).toBe(1)
    expect(reorderTarget(column, 1, 100, 95)).toBe(1) // the gap between rows
    expect(reorderTarget(column, 1, 900, 120)).toBe(1)
  })

  it('moves along a row by x', () => {
    const chips: Box[] = [0, 1, 2].map((index) => ({ left: index * 100, top: 0, width: 90, height: 30 }))
    expect(reorderTarget(chips, 0, 140, 15)).toBe(0)
    expect(reorderTarget(chips, 0, 160, 15)).toBe(1)
    expect(reorderTarget(chips, 2, 40, 15)).toBe(0)
  })

  it('a taller neighbour does not bounce the item back', () => {
    const mixed = [row(0), { left: 0, top: 50, width: 300, height: 200 }, { left: 0, top: 260, width: 300, height: 40 }]
    // Past the tall row's middle (150): it moves there…
    expect(reorderTarget(mixed, 0, 100, 160)).toBe(1)
    // …and laid out again (the tall one first now), the same point keeps it.
    const after = [{ left: 0, top: 0, width: 300, height: 200 }, { left: 0, top: 210, width: 300, height: 40 }, mixed[2]]
    expect(reorderTarget(after, 1, 100, 160)).toBe(1)
  })
})
