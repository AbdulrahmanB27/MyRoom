import * as api from '@/adapters/companion/companionApi'
import { getCompanionUrl } from './companionDetect'

/**
 * Sharing controls for the companion this boot connected to
 * (docs/COMPANION.md): whether it listens on the Wi-Fi, the addresses
 * other devices open, and the sync password they type. Only the PC that
 * holds the data may read or change them; the companion answers 403 to
 * anyone else, so views only offer these to `getCompanionAuth() === 'local'`.
 */
export type { FollowState, SharingState, SharingUpdate } from '@/adapters/companion/companionApi'
export { SharingError } from '@/adapters/companion/companionApi'

export const getSharing = () => api.getSharing(getCompanionUrl() ?? '')

export const updateSharing = (update: api.SharingUpdate) => api.updateSharing(getCompanionUrl() ?? '', update)

/** Which other PC's room this companion relays to (docs/COMPANION.md → "Two PCs"). */
export const getFollow = () => api.getFollow(getCompanionUrl() ?? '')

export const updateFollow = (target: { url: string; password: string } | null) =>
  api.updateFollow(getCompanionUrl() ?? '', target)
