import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { cssColour, hubManifest, moduleApps, moduleManifest, modulePage, type ModuleApp, type WebManifest } from './apps'
import type { ModuleIdentity } from './registry'

const root = path.resolve(__dirname, '../..')
const base = JSON.parse(readFileSync(path.join(root, 'tools/pwa/hub.webmanifest'), 'utf8')) as WebManifest

const CSS = `
@theme {
  --color-surface: #FFFDF8;
  --color-tasks: #3d6cb4;
  --color-alias: var(--color-tasks);
  --color-mixed: color-mix(in oklab, red, blue);
}
[data-theme='dark'] { --color-tasks: #7aa3dd; }
`

const identity = (overrides: Partial<ModuleIdentity> = {}): ModuleIdentity => ({
  id: 'tasks',
  name: 'Tasks',
  description: 'Today, and everything later.',
  basePath: 'tasks',
  accentColor: 'var(--color-tasks)',
  icon: 'ListTodo',
  supportsStandalone: true,
  ...overrides,
})

const tasks: ModuleApp = {
  id: 'tasks',
  name: 'Tasks',
  description: 'Today, and everything later.',
  basePath: 'tasks',
  accent: '#3d6cb4',
}

describe('a colour from the stylesheet', () => {
  it('follows a token to the light theme it starts from', () => {
    expect(cssColour(CSS, 'var(--color-tasks)')).toBe('#3d6cb4')
    expect(cssColour(CSS, 'var(--color-alias)')).toBe('#3d6cb4')
    expect(cssColour(CSS, '#ABC')).toBe('#abc')
  })

  it('refuses what an icon and a manifest cannot be painted with', () => {
    expect(() => cssColour(CSS, 'var(--color-missing)')).toThrow(/does not declare --color-missing/)
    expect(() => cssColour(CSS, 'var(--color-mixed)')).toThrow(/must come to a hex colour/)
  })
})

describe('the registry as apps', () => {
  it('keeps the standalone modules, in registry order', () => {
    const modules = [
      identity({ id: 'ideas', name: 'Ideas', basePath: 'ideas' }),
      identity({ id: 'hubonly', name: 'Hub only', basePath: 'hubonly', supportsStandalone: false }),
      identity(),
    ]
    expect(moduleApps(modules, CSS, ['assets', 'icons']).map((app) => app.id)).toEqual(['ideas', 'tasks'])
    expect(moduleApps([identity()], CSS, [])).toEqual([tasks])
  })

  it('refuses a module whose folder the build already writes', () => {
    expect(() => moduleApps([identity({ id: 'art', basePath: 'assets' })], CSS, ['assets'])).toThrow(/cannot be an app at assets\//)
  })
})

describe("MyRoom's manifest", () => {
  it('gains a shortcut per app, to its standalone route in MyRoom', () => {
    const ideas = { ...tasks, id: 'ideas', name: 'Ideas', basePath: 'ideas' }
    const manifest = hubManifest(base, [ideas, tasks])
    expect(manifest.shortcuts).toEqual([
      expect.objectContaining({ name: 'Ideas', url: './#/ideas' }),
      {
        name: 'Tasks',
        description: 'Today, and everything later.',
        url: './#/tasks',
        icons: [{ src: 'tasks/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ])
    // Everything written by hand stays as written.
    expect({ ...manifest, shortcuts: undefined }).toEqual({ ...base, shortcuts: undefined })
  })

  it('is the hand-written one when there are no apps (the extension build)', () => {
    expect(hubManifest(base, [])).toEqual(base)
    expect(hubManifest(base, [])).not.toHaveProperty('shortcuts')
  })
})

describe("a module app's manifest", () => {
  const manifest = moduleManifest(base, tasks)

  it('names the module, in its colour, as an app of its own folder', () => {
    expect(manifest).toMatchObject({
      name: 'MyRoom Tasks',
      short_name: 'Tasks',
      start_url: './',
      scope: './',
      display: 'standalone',
      theme_color: '#3d6cb4',
    })
    // No id: one can only be written from the site's root, which a relative build does not know.
    expect(manifest).not.toHaveProperty('id')
    expect(manifest).not.toHaveProperty('shortcuts')
  })

  it('offers the sizes an install needs, all beside it', () => {
    expect(manifest.icons.map((icon) => `${icon.src} ${icon.sizes} ${icon.purpose}`)).toEqual([
      'icon-192.png 192x192 any',
      'icon-512.png 512x512 any',
      'icon-512.png 512x512 maskable',
      'icon.svg any any',
    ])
  })
})

describe("a module app's page", () => {
  const BUILT = readFileSync(path.join(root, 'index.html'), 'utf8').replace(
    '<script type="module" src="/src/main.tsx"></script>',
    '<script type="module" crossorigin src="./assets/index-C4lxieHr.js"></script>\n    <link rel="stylesheet" crossorigin href="./assets/index-DOYpJaRU.css">',
  )
  const page = modulePage(BUILT, base, tasks)

  it("loads the hub's bundle and boot script from one folder up", () => {
    expect(page).toContain('<script src="../boot.js"></script>')
    expect(page).toContain('src="../assets/index-C4lxieHr.js"')
    expect(page).toContain('href="../assets/index-DOYpJaRU.css"')
    // Nothing is left pointing beside the page but what the app's folder holds.
    const beside = [...page.matchAll(/(?:href|src)="\.\/([^"]*)"/g)].map((match) => match[1])
    expect(beside.sort()).toEqual(['icon-192.png', 'icon.svg', 'manifest.webmanifest'])
  })

  it('is the module: its manifest, name, colour, and the mark the bundle reads', () => {
    expect(page).toContain('<link rel="manifest" href="./manifest.webmanifest" />')
    expect(page).toContain('<title>MyRoom Tasks</title>')
    expect(page).toContain('<meta name="theme-color" content="#3d6cb4" />')
    expect(page).toContain('<meta name="description" content="Today, and everything later." />')
    expect(page).toContain('<meta name="myroom-app" content="tasks" />')
    // The mark comes before the boot script and the bundle that read it.
    expect(page.indexOf('myroom-app')).toBeLessThan(page.indexOf('boot.js'))
  })

  it('keeps the page whole when a name has markup characters in it', () => {
    const odd = modulePage(BUILT, base, { ...tasks, name: 'To "do" & <done>', description: 'A > B' })
    expect(odd).toContain('<title>MyRoom To &quot;do&quot; &amp; &lt;done&gt;</title>')
    expect(odd).toContain('content="A &gt; B"')
  })

  it('says so when index.html no longer has a tag it changes', () => {
    expect(() => modulePage(BUILT.replace(/<link rel="manifest"[^>]*>/, ''), base, tasks)).toThrow(/index\.html has no/)
  })

  it('leaves the dev page, whose entry is not beside it, working', () => {
    const dev = modulePage(readFileSync(path.join(root, 'index.html'), 'utf8'), base, tasks)
    expect(dev).toContain('<script type="module" src="/src/main.tsx"></script>')
  })
})
