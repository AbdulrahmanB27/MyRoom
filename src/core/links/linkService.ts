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
