import { announceLocalDataChange } from '@/core/storage/changeFeed'
import { inTurn } from '@/core/storage/writeQueue'
import type { BaseEntity, StorageInterface } from '@/core/types'
import type { PlannerItem, PlannerSync } from '@/core/types/plannerSync'
import { currentRemote, remoteItems, saveRemote, type Request, type Source } from './provider'

const collection = 'core.providerLinks'

interface Link extends BaseEntity {
  scope: string
  localId: string
  remoteId: string
  baseline: string
}

export interface Context {
  storage: StorageInterface
  planner: PlannerSync
  request: Request
  source: Source
  /** An account switch or closing the panel cancels queued actions, including local imports. */
  active?: () => boolean
}

export interface Pair {
  local?: PlannerItem
  remote?: PlannerItem
  link: Link
  state: 'conflict' | 'paused' | 'push' | 'pull' | 'matched' | 'align'
}

export interface Review {
  pairs: Pair[]
  local: PlannerItem[]
  remote: PlannerItem[]
}

/** JSON tuples keep equality independent of key order, omitted optionals and provider-specific metadata. */
function fields({ value }: PlannerItem) {
  return JSON.stringify(value.kind === 'task'
    ? [value.kind, value.title, value.notes, value.date, value.done]
    : [value.kind, value.title, value.notes, value.date, value.endDate, value.startTime, value.endTime])
}

/** Links don't duplicate the notes, account or calendar name in planner backups. */
async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

function scopeOf({ service, account, id }: Source) {
  if (!account || !id) throw new Error('Choose a connected account and list first.')
  return digest(JSON.stringify([service, account, id]))
}

async function stateOf(link: Link, local?: PlannerItem, remote?: PlannerItem): Promise<Pair['state']> {
  if (!local || !remote) return 'paused'
  const [here, there] = await Promise.all([digest(fields(local)), digest(fields(remote))])
  if (here === there) return here === link.baseline ? 'matched' : 'align'
  if (here === link.baseline) return 'pull'
  if (there === link.baseline) return 'push'
  return 'conflict'
}

export async function review({ storage, planner, request, source }: Context): Promise<Review> {
  const scope = await scopeOf(source)
  const [links, items, online] = await Promise.all([
    storage.store<Link>(collection).list({ filter: { scope } }),
    planner.list(storage),
    remoteItems(request, source),
  ])
  const here = new Map(items.map((item) => [item.id, item]))
  const there = new Map(online.map((item) => [item.id, item]))
  const pairs = await Promise.all(links.map(async (link): Promise<Pair> => {
    const local = here.get(link.localId)
    const remote = there.get(link.remoteId)
    here.delete(link.localId)
    there.delete(link.remoteId)
    return { local, remote, link, state: await stateOf(link, local, remote) }
  }))
  return { pairs, local: [...here.values()], remote: [...there.values()] }
}

type Action =
  | { type: 'import'; remote: PlannerItem }
  | { type: 'export'; local: PlannerItem }
  | { type: 'link'; local: PlannerItem; remote: PlannerItem }
  | { type: 'push' | 'pull' | 'align' | 'unlink'; pair: Pair }

function stale(): never {
  throw new Error('An item or link changed after the preview. Check changes again.')
}

function verify(current: PlannerItem | undefined, expected: PlannerItem) {
  if (!current || current.id !== expected.id || current.version !== expected.version || fields(current) !== fields(expected)) stale()
  return current
}

async function apply({ storage, planner, source, request, active }: Context, action: Action) {
  const scope = await scopeOf(source)
  const store = storage.store<Link>(collection)
  const links = await store.list({ filter: { scope } })
  if (active && !active()) stale()
  const link = 'pair' in action ? action.pair.link : undefined
  const expected = 'pair' in action ? action.pair : action
  const local = 'local' in expected ? expected.local : undefined
  const remote = 'remote' in expected ? expected.remote : undefined
  if (link) {
    const fresh = links.find((row) => row.id === link.id)
    if (!fresh || link.updatedAt !== fresh.updatedAt || link.baseline !== fresh.baseline ||
      link.localId !== fresh.localId || link.remoteId !== fresh.remoteId) stale()
    if (action.type === 'unlink') return store.delete(link.id)
    if (link.localId !== local?.id || link.remoteId !== remote?.id) stale()
  }
  if (links.some((row) => row.id !== link?.id && (row.localId === local?.id || row.remoteId === remote?.id))) stale()

  // Read online first so a slow connection doesn't leave us relying on an old local snapshot.
  let there = remote && verify(await currentRemote(request, source, remote), remote)
  let here = local && verify((await planner.list(storage)).find((item) => item.id === local.id), local)
  if ((here && here.value.kind !== planner.kind) || (there && there.value.kind !== planner.kind)) stale()
  if (active && !active()) stale()

  // Persist the known side before creating another item. A timeout can mean
  // "saved but the reply was lost". Leave that link paused until the user
  // checks for the copy. Retrying must never silently make a duplicate.
  let reservation = link
  if (action.type === 'import' || action.type === 'export') {
    reservation = await store.create({
      scope, localId: here?.id ?? '', remoteId: there?.id ?? '', baseline: '',
    })
    if (active && !active()) stale()
  }
  if (action.type === 'pull' || action.type === 'import') {
    if (!there) stale()
    here = await planner.save(storage, there, here)
    announceLocalDataChange()
  }
  if (action.type === 'push' || action.type === 'export') {
    if (!here) stale()
    there = await saveRemote(request, source, here, there)
  }
  if (!here || !there) stale()

  // A new link between different items always starts in review. A provider that
  // normalized/partially applied an edit must also be reviewed before another write.
  const baseline = fields(here) === fields(there) ? await digest(fields(here)) : ''
  if (reservation) await store.update(reservation.id, { localId: here.id, remoteId: there.id, baseline })
  else await store.create({ scope, localId: here.id, remoteId: there.id, baseline })
  if (!baseline && action.type !== 'link') throw new Error('The two copies still differ. Check changes again to compare them.')
}

/** Prevent duplicate import/export from a double click or another MyRoom window. */
export function commit(context: Context, action: Action): Promise<void> {
  return inTurn(context.storage, collection, () => {
    const locks = globalThis.navigator?.locks
    return locks ? locks.request(collection, () => apply(context, action)) : apply(context, action)
  })
}
