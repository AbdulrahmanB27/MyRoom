/**
 * A list a person drags into their own order (useDragReorder) keeps that
 * order as an optional `orderIndex` on each record. Records never placed by
 * hand — all data from before, and records added since — have none: they
 * follow the placed ones in the list's old order, so a new record lands
 * last. Each module's service sorts with `byManualOrder` and writes a
 * reorder with `reorderPlan`.
 */

export interface Ordered {
  id: string
  orderIndex?: number
}

const placed = (record: Ordered) => typeof record.orderIndex === 'number' && Number.isFinite(record.orderIndex)

/** Placed records first, by orderIndex; the rest after them in `fallback` order, which also breaks ties. */
export function byManualOrder<T extends Ordered>(fallback: (a: T, b: T) => number): (a: T, b: T) => number {
  return (a, b) => {
    const aPlaced = placed(a)
    const bPlaced = placed(b)
    if (aPlaced !== bPlaced) return aPlaced ? -1 : 1
    return (aPlaced ? a.orderIndex! - b.orderIndex! : 0) || fallback(a, b)
  }
}

/**
 * The writes that put `ids` in that order. `list` is everything the order
 * covers, sorted as it is now. The named records trade the places they hold
 * between them and the rest keep theirs — a list on screen is often a part
 * of the whole (Today of every open task, the active habits of all), and a
 * record added or deleted on another surface meanwhile must be neither lost
 * nor doubled; ids not in `list` are skipped. Then the whole list is
 * numbered 0, 1, 2… and only the records whose number changes are returned.
 */
export function reorderPlan(list: readonly Ordered[], ids: readonly string[]): { id: string; orderIndex: number }[] {
  const byId = new Map(list.map((record) => [record.id, record]))
  const moving = [...new Set(ids)].filter((id) => byId.has(id))
  const named = new Set(moving)
  let next = 0
  return list
    .map((record) => (named.has(record.id) ? byId.get(moving[next++])! : record))
    .flatMap((record, orderIndex) => (record.orderIndex === orderIndex ? [] : [{ id: record.id, orderIndex }]))
}
