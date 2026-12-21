import { announceDataChange, announceLocalDataChange } from '@/core/storage/changeFeed'
import { inTurn } from '@/core/storage/writeQueue'
import type { BaseEntity, StorageInterface } from '@/core/types'
import { validReport, type Post } from './insights'

export const collection = 'ext-instagram-insights.entries'
const id = 'latest'
interface Snapshot extends BaseEntity {
  posts: Post[]
}

/** One replaceable snapshot. Never persist the source file, file name or unknown columns. */
export async function readReport(storage: StorageInterface) {
  const saved = await storage.store<Snapshot>(collection).getById(id)
  if (!saved || saved.archived) return { version: saved?.updatedAt, posts: undefined }
  return { version: saved.updatedAt, posts: validReport(saved.posts) ? saved.posts : null }
}

export async function saveReport(storage: StorageInterface, expected: string | undefined, posts?: Post[]) {
  if (posts && !validReport(posts)) throw new Error('Invalid report. Preview a valid CSV first.')
  return inTurn(storage, collection, async () => {
    const store = storage.store<Snapshot>(collection)
    const previous = await store.getById(id)
    if (previous?.updatedAt !== expected) throw new Error('The saved report changed in another window. Reopen it before replacing it.')
    if (posts) await store.create({ posts }, { id })
    else if (previous) await store.delete(id)
    announceDataChange(collection)
    announceLocalDataChange()
  })
}
