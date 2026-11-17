import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { outline } from './icons'
import { generateAppFiles, lucideDrawing } from './plugin'

const root = path.resolve(__dirname, '../..')

describe('what the build writes for the web app', () => {
  const { apps, files } = generateAppFiles(root, { apps: true })

  it('is MyRoom\'s manifest and, for every standalone module, a manifest and its icons', () => {
    expect(apps.length).toBeGreaterThan(0)
    expect([...files.keys()].sort()).toEqual(
      [
        'manifest.webmanifest',
        ...apps.flatMap(({ basePath }) => ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'].map((file) => `${basePath}/${file}`)),
      ].sort(),
    )
  })

  it('gives MyRoom a shortcut to each of them, with an icon that is written', () => {
    const manifest = JSON.parse(files.get('manifest.webmanifest') as string) as {
      shortcuts: { name: string; url: string; icons: { src: string }[] }[]
    }
    expect(manifest.shortcuts.map((shortcut) => shortcut.url)).toEqual(apps.map((app) => `./#/${app.basePath}`))
    for (const shortcut of manifest.shortcuts) expect(files.has(shortcut.icons[0].src)).toBe(true)
  })

  it('writes every icon a module manifest names, beside it', () => {
    for (const { basePath } of apps) {
      const manifest = JSON.parse(files.get(`${basePath}/manifest.webmanifest`) as string) as { icons: { src: string }[] }
      for (const icon of manifest.icons) expect(files.has(`${basePath}/${icon.src}`)).toBe(true)
    }
  })

  it('is only the hand-written manifest for a build that is not a web app', () => {
    const extension = generateAppFiles(root, { apps: false })
    expect(extension.apps).toEqual([])
    expect([...extension.files.keys()]).toEqual(['manifest.webmanifest'])
    expect(JSON.parse(extension.files.get('manifest.webmanifest') as string)).not.toHaveProperty('shortcuts')
  })
})

describe('a lucide icon as a drawing', () => {
  it('is the markup inside its <svg>, which the icon writer can draw', () => {
    const drawing = lucideDrawing('ListTodo')
    expect(drawing).toMatch(/^<(path|rect)/)
    expect(drawing).not.toContain('<svg')
    expect(outline(drawing).length).toBeGreaterThan(4)
  })

  it('refuses a name lucide does not have', () => {
    expect(() => lucideDrawing('NoSuchIconAnywhere')).toThrow(/no icon named/)
  })
})
