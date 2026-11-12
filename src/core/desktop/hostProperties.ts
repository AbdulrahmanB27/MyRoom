import { useEffect } from 'react'
import { create } from 'zustand'

/**
 * What the desktop app tells a wallpaper page about its layer
 * (desktop/src-tauri/src/wallpaper.rs, `host_push`): the strips its
 * taskbar and app bars cover, that the layer is see-through, which
 * monitor it is on, and whether motion is reduced (on battery). It calls
 * `window.myroomHostProperties` — defined pre-app in public/boot.js, which
 * keeps every push for the app to catch up on — with each property as a
 * `{ value }`. Transient by design: the app pushes it all again on every
 * load, so nothing here touches stored settings. Anywhere else (a browser
 * tab, the extension, the app's own window) nobody pushes, and this stays
 * at its defaults.
 */
interface HostPropertiesState {
  /** The desktop app has pushed properties to this page: it is a wallpaper layer. */
  hosted: boolean
  /** Safe-area strips (CSS px) covered by the taskbar and app bars. */
  insetTop: number
  insetRight: number
  insetBottom: number
  insetLeft: number
  /**
   * The host draws the desktop's own wallpaper behind this page: the
   * desktop app's wallpaper layer, when its see-through check passed.
   * Clear mode then paints no backdrop of its own.
   */
  seeThrough: boolean
  /**
   * The monitor this page is the wallpaper of: a key that stays the same
   * across restarts and Windows renumbering its displays (what a screen's
   * own widget cards are kept under), and the name the tray gives that
   * monitor. Undefined everywhere else.
   */
  monitorKey?: string
  monitorName?: string
}

export const useHostProperties = create<HostPropertiesState>(() => ({
  hosted: false,
  insetTop: 0,
  insetRight: 0,
  insetBottom: 0,
  insetLeft: 0,
  seeThrough: false,
}))

type HostProperties = Record<string, { value?: unknown } | undefined>

/** The window event public/boot.js fires for every push after the first. */
export const PUSH_EVENT = 'myroom-host-properties'
/** The same push as a pre-0.1.15 boot.js announces it (see useHostPropertiesBridge). */
const OLD_PUSH_EVENT = 'we-properties'
/** Every name a push can arrive under: listen to all of them. */
export const PUSH_EVENTS = [PUSH_EVENT, OLD_PUSH_EVENT] as const

function apply(properties: HostProperties) {
  const value = (name: string) => properties[name]?.value
  const number = (name: string) => {
    const pushed = value(name)
    return typeof pushed === 'number' ? pushed : undefined
  }
  useHostProperties.setState((state) => {
    const seeThrough = value('seethrough')
    const monitorKey = value('monitorkey')
    const monitorName = value('monitorname')
    return {
      hosted: true,
      insetTop: number('insettop') ?? state.insetTop,
      insetRight: number('insetright') ?? state.insetRight,
      insetBottom: number('insetbottom') ?? state.insetBottom,
      insetLeft: number('insetleft') ?? state.insetLeft,
      seeThrough: typeof seeThrough === 'boolean' ? seeThrough : state.seeThrough,
      monitorKey: typeof monitorKey === 'string' ? monitorKey || undefined : state.monitorKey,
      monitorName: typeof monitorName === 'string' ? monitorName || undefined : state.monitorName,
    }
  })
  // 'reduced' (the desktop app on battery) quiets weather and glows,
  // exactly like the OS reduced-motion preference; 'full' restores.
  const performance = value('performance')
  if (performance === 'reduced') document.documentElement.dataset.motion = 'reduced'
  else if (performance === 'full') delete document.documentElement.dataset.motion
}

/** Hear the desktop app's pushes: the ones before the app booted, then each as it comes. */
export function useHostPropertiesBridge(): void {
  useEffect(() => {
    // A boot.js from before 0.1.15 (a service worker kept serving one) buffers
    // pushes as __weProperties and announces them as 'we-properties': hear
    // those too, or a wallpaper on the old boot.js never knows it is one.
    const page = window as { __myroomHostProperties?: HostProperties; __weProperties?: HostProperties }
    for (const buffered of [page.__weProperties, page.__myroomHostProperties]) {
      if (buffered && Object.keys(buffered).length > 0) apply(buffered)
    }
    const onPush = (event: Event) => apply((event as CustomEvent<HostProperties>).detail ?? {})
    for (const name of PUSH_EVENTS) window.addEventListener(name, onPush)
    return () => {
      for (const name of PUSH_EVENTS) window.removeEventListener(name, onPush)
    }
  }, [])
}
