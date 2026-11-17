import { APP_META } from '../../src/core/pwa/appMeta'
import type { ModuleIdentity } from './registry'

/**
 * The web-app side of the module registry, as text: MyRoom's own manifest
 * with a shortcut to every standalone module, and each of those modules as
 * an app that can be installed by itself — a page of its own (tasks/) that
 * boots the same bundle straight into the module, under a manifest of its
 * own. Nothing here touches a file; plugin.ts reads and writes.
 */

/** A standalone module as an app of its own. */
export interface ModuleApp {
  id: string
  name: string
  description: string
  /** The module's route, and its folder beside the hub's index.html. */
  basePath: string
  /** The module's accent as a hex colour. */
  accent: string
}

export interface WebManifest {
  name: string
  short_name: string
  description: string
  start_url: string
  scope: string
  display: string
  background_color: string
  theme_color: string
  icons: { src: string; sizes: string; type: string; purpose?: string }[]
  shortcuts?: { name: string; description: string; url: string; icons: { src: string; sizes: string; type: string }[] }[]
}

/** A module app's icon files, in its folder. */
export const ICON = { svg: 'icon.svg', small: 'icon-192.png', large: 'icon-512.png' } as const

/**
 * A colour as the stylesheet finally spells it: `var(--color-tasks)` is
 * looked up in `css` — its first declaration, the light theme the tokens
 * start from — until a hex colour is reached.
 */
export function cssColour(css: string, value: string): string {
  let colour = value.trim()
  for (let hops = 0; hops < 8; hops++) {
    const token = /^var\((--[\w-]+)\)$/.exec(colour)?.[1]
    if (!token) break
    const declared = new RegExp(`${token}\\s*:\\s*([^;]+);`).exec(css)?.[1]
    if (!declared) throw new Error(`the stylesheet does not declare ${token}`)
    colour = declared.trim()
  }
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(colour)) {
    throw new Error(`"${value}" is "${colour}" in the stylesheet — an app's colour must come to a hex colour`)
  }
  return colour.toLowerCase()
}

/**
 * The registry's standalone modules as apps, in registry order. `taken` is
 * what already lives at the site's root (assets, icons …): a module's folder
 * cannot have one of those names.
 */
export function moduleApps(modules: ModuleIdentity[], css: string, taken: string[]): ModuleApp[] {
  return modules
    .filter((module) => module.supportsStandalone)
    .map((module) => {
      if (taken.includes(module.basePath)) {
        throw new Error(`module "${module.id}" cannot be an app at ${module.basePath}/ — the build already writes something there`)
      }
      return {
        id: module.id,
        name: module.name,
        description: module.description,
        basePath: module.basePath,
        accent: cssColour(css, module.accentColor),
      }
    })
}

/**
 * MyRoom's manifest: the hand-written one (hub.webmanifest) plus a shortcut
 * per app, on the installed icon's right-click or long-press menu. A shortcut
 * opens the module's standalone route in MyRoom's own page.
 */
export function hubManifest(base: WebManifest, apps: ModuleApp[]): WebManifest {
  if (apps.length === 0) return base
  return {
    ...base,
    shortcuts: apps.map((app) => ({
      name: app.name,
      description: app.description,
      url: `./#/${app.basePath}`,
      icons: [{ src: `${app.basePath}/${ICON.small}`, sizes: '192x192', type: 'image/png' }],
    })),
  }
}

/**
 * A module app's manifest, beside its page. Everything in it is relative to
 * its own folder, so the app's start, scope and identity are that folder
 * wherever the build is served from — which is why there is no `id`: one can
 * only be written from the site's root, and a relative build does not know
 * where that is. The folder's address is the identity.
 */
export function moduleManifest(base: WebManifest, app: ModuleApp): WebManifest {
  return {
    name: `${base.name} ${app.name}`,
    short_name: app.name,
    description: app.description,
    start_url: './',
    scope: './',
    display: base.display,
    background_color: base.background_color,
    theme_color: app.accent,
    icons: [
      { src: ICON.small, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: ICON.large, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: ICON.large, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: ICON.svg, sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  }
}

/**
 * A module app's page, made from the hub's own: the same bundle one folder
 * up, the module's manifest, icon, name and colour, and the mark that tells
 * the bundle to open as this module. `hubPage` is index.html as built (or as
 * written, in dev); a tag this cannot find means index.html changed shape.
 */
export function modulePage(hubPage: string, base: WebManifest, app: ModuleApp): string {
  const title = attribute(`${base.name} ${app.name}`)
  const swap = (page: string, tag: RegExp, replacement: string): string => {
    if (!tag.test(page)) throw new Error(`index.html has no ${tag.source} for a module's page to change`)
    return page.replace(tag, replacement)
  }
  // Everything the hub's page loads from beside itself is one folder up from here.
  let page = hubPage.replace(/\b(href|src)="\.\//g, '$1="../')
  page = swap(page, /<link rel="manifest"[^>]*>/, `<link rel="manifest" href="./manifest.webmanifest" />`)
  page = swap(page, /<link rel="icon"[^>]*>/, `<link rel="icon" href="./${ICON.svg}" type="image/svg+xml" />`)
  page = swap(page, /<link rel="apple-touch-icon"[^>]*>/, `<link rel="apple-touch-icon" href="./${ICON.small}" />`)
  page = swap(page, /<meta name="theme-color"[^>]*>/, `<meta name="theme-color" content="${app.accent}" />`)
  page = swap(page, /<meta name="description"[^>]*>/, `<meta name="description" content="${attribute(app.description)}" />`)
  return swap(
    page,
    /<title>[^<]*<\/title>/,
    [
      `<title>${title}</title>`,
      `<meta name="apple-mobile-web-app-title" content="${attribute(app.name)}" />`,
      `<meta name="${APP_META}" content="${attribute(app.id)}" />`,
    ].join('\n    '),
  )
}

const attribute = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
