import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import * as lucide from 'lucide-react'
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Plugin } from 'vite'
import { cssColour, hubManifest, ICON, moduleApps, moduleManifest, modulePage, type ModuleApp, type WebManifest } from './apps'
import { appIconPng, appIconSvg } from './icons'
import { readModuleRegistry } from './registry'

/** The markup inside a lucide icon's <svg>: what the app icon is drawn from. */
export function lucideDrawing(name: string): string {
  const Icon = (lucide as unknown as Record<string, ComponentType | undefined>)[name]
  if (!Icon) throw new Error(`lucide-react has no icon named ${name}`)
  const drawing = /^<svg[^>]*>([\s\S]*)<\/svg>$/.exec(renderToStaticMarkup(createElement(Icon)))?.[1]
  if (drawing === undefined) throw new Error(`lucide-react's ${name} did not render as an <svg>`)
  return drawing
}

export interface AppFiles {
  /** The hand-written manifest everything else starts from. */
  base: WebManifest
  apps: ModuleApp[]
  /** Every file but the apps' pages, by its path in the build. */
  files: Map<string, string | Uint8Array>
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

/**
 * Reads the registry and writes out, in memory, what it means for the web
 * app. `apps: false` is a build that is not a web app (the new-tab
 * extension): MyRoom's manifest as it is written, and nothing else.
 */
export function generateAppFiles(root: string, options: { apps: boolean }): AppFiles {
  const base = JSON.parse(readFileSync(path.join(root, 'tools/pwa/hub.webmanifest'), 'utf8')) as WebManifest
  if (!options.apps) return { base, apps: [], files: new Map([['manifest.webmanifest', json(base)]]) }

  const css = readFileSync(path.join(root, 'src/styles/index.css'), 'utf8')
  const identities = readModuleRegistry(path.join(root, 'src/modules'))
  // What already has a name at the site's root: public/'s folders, the bundle's, the companion's API.
  const taken = [...readdirSync(path.join(root, 'public')), 'assets', 'api']
  const apps = moduleApps(identities, css, taken)
  const ink = cssColour(css, 'var(--color-surface)')

  const files = new Map<string, string | Uint8Array>([['manifest.webmanifest', json(hubManifest(base, apps))]])
  for (const app of apps) {
    const icon = identities.find((module) => module.id === app.id)!.icon
    const drawing = lucideDrawing(icon)
    files.set(`${app.basePath}/manifest.webmanifest`, json(moduleManifest(base, app)))
    files.set(`${app.basePath}/${ICON.svg}`, appIconSvg(drawing, app.accent, ink))
    files.set(`${app.basePath}/${ICON.small}`, appIconPng(drawing, app.accent, ink, 192))
    files.set(`${app.basePath}/${ICON.large}`, appIconPng(drawing, app.accent, ink, 512))
  }
  return { base, apps, files }
}

const MIME: Record<string, string> = {
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

/**
 * Writes the registry's web-app files into the build, and serves the same
 * files from the dev server, so `/tasks/` is the Tasks app in both.
 */
export function moduleAppsPlugin(options: { apps: boolean }): Plugin {
  let root = process.cwd()
  let generated: AppFiles | undefined
  const load = () => (generated ??= generateAppFiles(root, options))

  return {
    name: 'myroom:module-apps',
    // After Vite has written index.html into the bundle: the apps' pages are made from it.
    enforce: 'post',
    configResolved(config) {
      root = config.root
    },
    generateBundle(_, bundle) {
      const { base, apps, files } = load()
      for (const [fileName, source] of files) this.emitFile({ type: 'asset', fileName, source })
      if (apps.length === 0) return
      const hub = bundle['index.html']
      if (!hub || hub.type !== 'asset') throw new Error('the module apps are made from index.html, which this build did not write')
      for (const app of apps) {
        const source = modulePage(String(hub.source), base, app)
        this.emitFile({ type: 'asset', fileName: `${app.basePath}/index.html`, source })
      }
    },
    configureServer(server) {
      // A manifest or the stylesheet changed: read the registry again on the next request.
      server.watcher.on('change', (file) => {
        if (/[\\/]manifest\.tsx?$|[\\/]modules[\\/]index\.ts$|[\\/]styles[\\/]index\.css$|hub\.webmanifest$/.test(file)) {
          generated = undefined
        }
      })
      server.middlewares.use((request, response, next) => {
        void (async () => {
          const url = new URL(request.url ?? '/', 'http://dev')
          const file = decodeURIComponent(url.pathname).slice(1)
          const { base, apps, files } = load()

          const content = files.get(file)
          if (content !== undefined) {
            response.setHeader('content-type', MIME[path.extname(file)] ?? 'application/octet-stream')
            return response.end(content)
          }
          const app = apps.find(({ basePath }) => [basePath, `${basePath}/`, `${basePath}/index.html`].includes(file))
          if (!app) return next()
          if (file === app.basePath) {
            // Without its slash the page's relative addresses would miss.
            response.writeHead(301, { location: `/${app.basePath}/${url.search}` })
            return response.end()
          }
          const page = modulePage(readFileSync(path.join(root, 'index.html'), 'utf8'), base, app)
          response.setHeader('content-type', 'text/html')
          response.end(await server.transformIndexHtml(request.url ?? '/', page))
        })().catch(next)
      })
    },
  }
}
