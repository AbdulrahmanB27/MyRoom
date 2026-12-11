import * as api from '@/adapters/companion/companionApi'
import { getCompanionAuth, getCompanionUrl } from './companionDetect'

/**
 * The shortcut that brings the dock up over your windows: the desktop app's,
 * on this PC (docs/COMPANION.md → "The dock over your windows"). A device
 * that reached a companion over the network has no part in it.
 */
export type { DockShortcut } from '@/adapters/companion/companionApi'

const base = () => (getCompanionAuth() === 'local' ? getCompanionUrl() : undefined)

/** This PC's shortcut; undefined where no desktop app listens for one. */
export async function getDockShortcut(): Promise<api.DockShortcut | undefined> {
  const url = base()
  return url === undefined ? undefined : api.getDockShortcut(url)
}

export const saveDockShortcut = (change: Partial<Pick<api.DockShortcut, 'on' | 'keys'>>) =>
  api.saveDockShortcut(base() ?? '', change)
