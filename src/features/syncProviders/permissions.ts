import type { Service, Source } from './provider'
import { digest, type Link } from './sync'

export type DeviceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export const accountKey = (service: Service, account: string) => digest(JSON.stringify([service, account]))
const key = (link: Link) => 'myroom.sync.approved.v1.' + link.id
const signature = (link: Link) => digest(JSON.stringify([link.id, link.scope, link.localId, link.remoteId, link.baseline]))

/**
 * The planner is portable and can be imported. Authority to write to an online
 * account is private to this desktop origin. Neither a pasted link nor a changed
 * target or baseline can grant itself that authority.
 */
export function permissionsFor(device: () => DeviceStorage) {
  async function owner(link: Link): Promise<string | undefined> {
    const value = device().getItem(key(link))
    if (!value) return
    const [account, proof] = value.split('.')
    if (account && proof === await signature(link)) return account
  }
  return {
    owner,
    approved: async (link: Link) => Boolean(await owner(link)),
    async remember(source: Source, link: Link) {
      const [account, proof] = await Promise.all([accountKey(source.service, source.account), signature(link)])
      device().setItem(key(link), account + '.' + proof)
    },
    forget(link: Link) {
      device().removeItem(key(link))
    },
  }
}

export type Permissions = ReturnType<typeof permissionsFor>
export const desktopPermissions = permissionsFor(() => window.localStorage)
