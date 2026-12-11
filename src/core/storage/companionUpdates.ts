import * as api from '@/adapters/companion/companionApi'
import { getCompanionAuth, getCompanionUrl } from './companionDetect'

/**
 * The desktop app keeping itself up to date, on this PC (docs/COMPANION.md
 * → "Updates"). A device that reached a companion over the network has no
 * part in it.
 */
export type { UpdateState } from '@/adapters/companion/companionApi'

const base = () => (getCompanionAuth() === 'local' ? getCompanionUrl() : undefined)

/** Where it stands; undefined where no desktop app updates itself. */
export async function getUpdates(): Promise<api.UpdateState | undefined> {
  const url = base()
  return url === undefined ? undefined : api.getUpdates(url)
}

export const askUpdates = (ask: api.UpdateAsk) => api.askUpdates(base() ?? '', ask)
