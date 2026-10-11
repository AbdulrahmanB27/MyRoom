import type { StorageInterface } from '../types'

/**
 * Changes that read, decide and write — renumbering a list after a drag,
 * settling a goal's roadmap — run one at a time per storage and key, across
 * every service instance in this window (each view makes its own). Two that
 * overlapped could decide from a read the other had only half written, and
 * a list dragged twice quickly could land in neither order. Other windows
 * are separate realms with their own queue: between them the last writer
 * wins, which only ever moves records, never adds or drops one.
 */
const queues = new WeakMap<StorageInterface, Map<string, Promise<unknown>>>()

export function inTurn<T>(storage: StorageInterface, key: string, change: () => Promise<T>): Promise<T> {
  let byKey = queues.get(storage)
  if (!byKey) queues.set(storage, (byKey = new Map()))
  const previous = byKey.get(key) ?? Promise.resolve()
  const next = previous.catch(() => undefined).then(change)
  byKey.set(key, next)
  void next.catch(() => undefined).then(() => {
    if (byKey.get(key) === next) byKey.delete(key)
  })
  return next
}
