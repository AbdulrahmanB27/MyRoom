import { useEffect, type ReactNode } from 'react'
import { useHostProperties } from '../desktop/hostProperties'
import { useWallpaperMargins } from '../settings/wallpaperMargins'
import type { ShellKind } from '../types'

/**
 * The band around every shell when the app is a wallpaper: the host's
 * insets (the desktop app's strips for the taskbar and the app bars that
 * can be seen) plus the user's own margins keep the interface out from
 * under whatever covers the screen edges — less the bars this screen was
 * told to run under. Only a hosted page (one the desktop
 * app's wallpaper layer has pushed properties to) gets the
 * margins, so browser tabs, the extension and the desktop app's window
 * never shrink. The band is also published as CSS variables for fixed
 * layers (dialogs) that don't inherit padding.
 */
export function WallpaperFrame({ shell, children }: { shell: ShellKind; children: ReactNode }) {
  const hosted = useHostProperties((state) => state.hosted)
  const insetTop = useHostProperties((state) => state.insetTop)
  const insetRight = useHostProperties((state) => state.insetRight)
  const insetBottom = useHostProperties((state) => state.insetBottom)
  const insetLeft = useHostProperties((state) => state.insetLeft)
  const bars = useHostProperties((state) => state.bars)
  const margins = useWallpaperMargins((state) => state.margins)
  const underBars = useWallpaperMargins((state) => state.underBars)
  const band = (inset: number, side: keyof typeof margins) =>
    Math.max(0, inset - (underBars ? bars[side] : 0)) + (hosted ? margins[side] : 0)
  const top = band(insetTop, 'top')
  const right = band(insetRight, 'right')
  const bottom = band(insetBottom, 'bottom')
  const left = band(insetLeft, 'left')

  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--frame-top', `${top}px`)
    root.setProperty('--frame-right', `${right}px`)
    root.setProperty('--frame-bottom', `${bottom}px`)
    root.setProperty('--frame-left', `${left}px`)
  }, [top, right, bottom, left])

  // Always the same element: switching wrappers would remount every shell.
  // The band matches the room's own dark tone in room mode — a bar that
  // isn't there should reveal night, not a white strip. In clear mode the
  // room has no tone of its own: `room-frame` lets the backdrop rules in
  // src/styles/index.css make the band transparent, so the desktop picture
  // (or the desktop itself) runs under the taskbar too.
  return (
    <div
      // The room's bare background: with desktop icons shown, a press here is
      // the desktop's (the desktop app reads `data-desktop`; wallpaper.rs).
      data-desktop={shell === 'room' ? '' : undefined}
      className={shell === 'room' ? 'room-frame h-full bg-room-bg' : 'h-full bg-canvas'}
      style={{ paddingTop: top || undefined, paddingRight: right || undefined, paddingBottom: bottom || undefined, paddingLeft: left || undefined }}
    >
      {children}
    </div>
  )
}
