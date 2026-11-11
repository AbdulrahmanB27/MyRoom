import { inTurn } from '../storage/writeQueue'
import type { Link, StorageInterface } from '../types'

export const LINKS_COLLECTION = 'core.links'

export interface EntityRef {
  module: string
  type: string
  id: string
}

/**
 * The only sanctioned way for items in different modules to relate
 * (see docs/DATA_MODEL.md). Placeholder surface for Phase 1; deepens in
 * Phase 7 when cross-module features arrive.
 */
export function createLinkService(storage: StorageInterface) {
  const links = storage.store<Link>(LINKS_COLLECTION)
  return {
    async create(from: EntityRef, to: EntityRef, kind?: string): Promise<Link> {
      return links.create({
        fromModule: from.module,
        fromType: from.type,
        fromId: from.id,
        toModule: to.module,
        toType: to.type,
        toId: to.id,
        kind,
      })
    },
    async listFor(ref: EntityRef): Promise<Link[]> {
      const all = await links.list()
      return all.filter(
        (link) =>
          (link.fromModule === ref.module && link.fromId === ref.id) ||
          (link.toModule === ref.module && link.toId === ref.id),
      )
    },
    async remove(id: string): Promise<void> {
      await links.delete(id)
    },
  }
}

/**
 * Deleting items takes their links with them, from both ends, so a link
 * never outlives what it points at. Every module's delete calls this with
 * its own module id — the links live in shared storage, so it works the
 * same standalone, with no hub mounted and no other module imported.
 */
export async function removeLinksFor(storage: StorageInterface, module: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const gone = new Set(ids)
  const touches = (linkModule: string, linkId: string) => linkModule === module && gone.has(linkId)
  await inTurn(storage, LINKS_COLLECTION, async () => {
    const links = storage.store<Link>(LINKS_COLLECTION)
    const stale = (await links.list()).filter(
      (link) => touches(link.fromModule, link.fromId) || touches(link.toModule, link.toId),
    )
    await Promise.all(stale.map((link) => links.delete(link.id)))
  })
}
