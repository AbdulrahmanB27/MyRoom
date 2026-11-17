import { APP_META } from './appMeta'

/**
 * Each standalone module can be installed as an app of its own: a page in
 * its own folder (tasks/index.html, written by the build from the module
 * registry — tools/pwa) that loads this same bundle from one folder up and
 * names its module in a <meta>. Hash routes cannot do this: a browser tells
 * apps apart by path. Nothing but this file knows which page it is on.
 */

/** The module this page is the app of; undefined on MyRoom's own page. */
export function moduleAppId(): string | undefined {
  return document.querySelector<HTMLMetaElement>(`meta[name="${APP_META}"]`)?.content || undefined
}

/** A file that sits beside MyRoom's index.html (sw.js), as this page must ask for it. */
export function hubFile(name: string): string {
  return `${moduleAppId() === undefined ? './' : '../'}${name}`
}

/**
 * A module app's page reached without its folder's slash (`/tasks` — some
 * servers answer that with the page instead of sending the browser on to
 * `/tasks/`) resolves everything beside it one folder off: it would link
 * MyRoom's manifest, not its own. Sends the browser to the real address;
 * true when it did, and nothing else should start.
 */
export function leavesForModuleFolder(): boolean {
  const { pathname, search, hash } = window.location
  if (moduleAppId() === undefined || pathname.endsWith('/') || pathname.endsWith('/index.html')) return false
  window.location.replace(`${pathname}/${search}${hash}`)
  return true
}
