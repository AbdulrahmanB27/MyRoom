import { describe, expect, it } from 'vitest'
import { byManualOrder, reorderPlan, type Ordered } from './manualOrder'

interface Row extends Ordered {
  created: number
}

const row = (id: string, created: number, orderIndex?: number): Row => ({ id, created, orderIndex })
const oldest = (a: Row, b: Row) => a.created - b.created
const ids = (rows: Row[]) => rows.map((record) => record.id)

describe('byManualOrder', () => {
  it('puts placed records first by orderIndex, the rest after them in the old order', () => {
    const rows = [row('new', 5), row('b', 1, 1), row('old', 0), row('a', 2, 0)]
    expect(ids(rows.sort(byManualOrder(oldest)))).toEqual(['a', 'b', 'old', 'new'])
  })

  it('breaks ties with the fallback, and reads a broken orderIndex as none', () => {
    const rows = [row('later', 2, 0), row('earlier', 1, 0), row('broken', 0, Number.NaN)]
    expect(ids(rows.sort(byManualOrder(oldest)))).toEqual(['earlier', 'later', 'broken'])
  })
})

describe('reorderPlan', () => {
  it('numbers the whole list in the new order, writing only what changed', () => {
    const list = [row('a', 0, 0), row('b', 1, 1), row('c', 2, 2), row('d', 3, 3)]
    expect(reorderPlan(list, ['a', 'c', 'b', 'd'])).toEqual([
      { id: 'c', orderIndex: 1 },
      { id: 'b', orderIndex: 2 },
    ])
  })

  it('places records that never had an orderIndex', () => {
    const list = [row('a', 0), row('b', 1), row('c', 2)]
    expect(reorderPlan(list, ['c', 'a', 'b'])).toEqual([
      { id: 'c', orderIndex: 0 },
      { id: 'a', orderIndex: 1 },
      { id: 'b', orderIndex: 2 },
    ])
  })

  it('a part of the list trades its own places; the rest keep theirs', () => {
    // Today shows a and c; b and d are on Later.
    const list = [row('a', 0, 0), row('b', 1, 1), row('c', 2, 2), row('d', 3, 3)]
    expect(reorderPlan(list, ['c', 'a'])).toEqual([
      { id: 'c', orderIndex: 0 },
      { id: 'a', orderIndex: 2 },
    ])
  })

  it('never loses or doubles a record: unknown ids are skipped, repeats count once, unnamed ones stay', () => {
    const list = [row('a', 0, 0), row('b', 1, 1), row('added-elsewhere', 2)]
    const plan = reorderPlan(list, ['gone', 'b', 'b', 'a'])
    expect(plan).toEqual([
      { id: 'b', orderIndex: 0 },
      { id: 'a', orderIndex: 1 },
      { id: 'added-elsewhere', orderIndex: 2 },
    ])
    expect(new Set(plan.map((write) => write.id)).size).toBe(plan.length)
  })

  it('closes gaps and repeats left by deletes and concurrent writes', () => {
    const list = [row('a', 0, 0), row('b', 1, 4), row('c', 2, 4)]
    expect(reorderPlan(list, ['a', 'b', 'c'])).toEqual([
      { id: 'b', orderIndex: 1 },
      { id: 'c', orderIndex: 2 },
    ])
  })

  it('writes nothing when the order is unchanged', () => {
    expect(reorderPlan([row('a', 0, 0), row('b', 1, 1)], ['a', 'b'])).toEqual([])
  })
})
