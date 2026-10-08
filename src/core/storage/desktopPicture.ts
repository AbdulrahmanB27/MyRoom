import * as api from '@/adapters/companion/companionApi'
import { getCompanionAuth, getCompanionUrl } from './companionDetect'

/**
 * This PC's desktop wallpaper, borrowed from the companion this boot
 * connected to (clear mode; docs/COMPANION.md → "The desktop picture").
 * The companion answers it to this PC only, so it is worth asking only
 * when it was reached from here.
 */
export type { DesktopPictureInfo } from '@/adapters/companion/companionApi'

/**
 * 'local': a companion on this PC — the picture is there to borrow.
 * 'remote': a companion reached over the network — the picture stays on its PC.
 * 'none': no companion (browser storage, the dev server).
 */
export type DesktopPictureAccess = 'local' | 'remote' | 'none'

export function desktopPictureAccess(): DesktopPictureAccess {
  if (getCompanionUrl() === undefined) return 'none'
  return getCompanionAuth() === 'local' ? 'local' : 'remote'
}

export const getDesktopPicture = () => api.getDesktopPicture(getCompanionUrl() ?? '')

export const desktopPictureUrl = (version: string) => api.desktopPictureUrl(getCompanionUrl() ?? '', version)
