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
