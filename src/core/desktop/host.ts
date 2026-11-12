import { PUSH_EVENTS } from './hostProperties'

/**
 * The desktop app's side of a wallpaper page: a DevTools binding,
 * `myroomHost`, that it adds to every page a wallpaper layer loads
 * (desktop/src-tauri/src/wallpaper.rs, `HOST_BINDING`) — never
 * `postMessage`, whose channel is Tauri's own. Anywhere else (a browser,
 * the extension, the app's own window) there is none, and nothing here
 * does anything. The other way round, the app telling the page about its
 * layer, is hostProperties.ts.
 */
interface DesktopHostWindow {
  /** The desktop app's binding; absent anywhere else. */
  myroomHost?: (payload: string) => void
}

const host = window as unknown as DesktopHostWindow

/**
 * Fired on `window` by the desktop app once it has added the binding
 * (wallpaper.rs `PAGE_SCRIPT`): it arrives as the page finishes loading,
 * maybe after the page had something to say.
 */
export const HOST_READY_EVENT = 'myroom-host'

/** Whether this page is a desktop wallpaper layer the app can hear. */
export function hasHost(): boolean {
  return typeof host.myroomHost === 'function'
}

/** Tell the desktop app something (wallpaper.rs, `page_said`). */
export function tellHost(message: object): void {
  host.myroomHost?.(JSON.stringify(message))
}

/** CSS px along each edge of a screen. */
export interface EdgeSpans {
  top: number
  right: number
  bottom: number
  left: number
}

/**
 * Ask the desktop app what else covers this screen's edges — floating
 * docks, info strips, a bar that reserves no space (wallpaper.rs, `edges`,
 * src/edges.rs): CSS px beyond the bars it already reports as insets. It
 * answers with a host push, `edgecovers`. Undefined when nobody answers:
 * not a wallpaper, or a desktop app from before 0.1.17.
 */
export function askEdgeCovers(timeoutMs = 3000): Promise<EdgeSpans | undefined> {
  if (!hasHost()) return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const done = (covers: EdgeSpans | undefined) => {
      clearTimeout(timer)
      for (const name of PUSH_EVENTS) window.removeEventListener(name, onPush)
      resolve(covers)
    }
    const onPush = (event: Event) => {
      const covers = (event as CustomEvent<Record<string, { value?: unknown } | undefined>>).detail?.edgecovers?.value
      if (typeof covers !== 'object' || covers === null) return
      const side = (name: keyof EdgeSpans) => {
        const value = (covers as Record<string, unknown>)[name]
        return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
      }
      done({ top: side('top'), right: side('right'), bottom: side('bottom'), left: side('left') })
    }
    const timer = setTimeout(() => done(undefined), timeoutMs)
    for (const name of PUSH_EVENTS) window.addEventListener(name, onPush)
    tellHost({ myroom: 'edges' })
  })
}
