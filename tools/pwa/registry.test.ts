import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { readIdentity, readModuleRegistry, readRegistrations } from './registry'

const INDEX = `
import { registry } from '@/core/registry/registry'
import { betaManifest } from './beta/manifest'
import { alphaManifest as alpha } from './alpha/manifest'

registry.register(betaManifest)
registry.register(alpha)
`

const MANIFEST = `
import { ListTodo as Icon } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { View } from './views/View'

const toItemRef = (item: { id: string }) => ({ id: item.id, name: 'not the manifest' })

export const demoManifest: ModuleManifest = {
  id: 'demo',
  name: 'Demo',
  version: '1.0.0',
  description: 'It\\'s a "demo".',
  icon: Icon,
  accentColor: 'var(--color-demo)',
  supportsStandalone: true,
  supportsHub: false,
  basePath: 'demo',
  View,
}
`

describe('reading the registry from its source', () => {
  it('lists the registered manifests in the order they are registered', () => {
    expect(readRegistrations('index.ts', INDEX)).toEqual([
      { manifest: 'betaManifest', from: './beta/manifest' },
      { manifest: 'alphaManifest', from: './alpha/manifest' },
    ])
  })

  it('refuses a registration it cannot follow to a manifest file', () => {
    expect(() => readRegistrations('index.ts', `registry.register({ id: 'inline' })`)).toThrow(/imported manifest/)
  })

  it("reads a manifest's identity, and the icon by its lucide name", () => {
    expect(readIdentity('manifest.tsx', MANIFEST, 'demoManifest')).toEqual({
      id: 'demo',
      name: 'Demo',
      description: 'It\'s a "demo".',
      basePath: 'demo',
      accentColor: 'var(--color-demo)',
      icon: 'ListTodo',
      supportsStandalone: true,
    })
  })

  it('says which field it could not read without running the module', () => {
    const computed = MANIFEST.replace(`name: 'Demo'`, 'name: NAME')
    expect(() => readIdentity('manifest.tsx', computed, 'demoManifest')).toThrow(/demoManifest\.name must be a plain string/)
    const flag = MANIFEST.replace('supportsStandalone: true', 'supportsStandalone: STANDALONE')
    expect(() => readIdentity('manifest.tsx', flag, 'demoManifest')).toThrow(/supportsStandalone must be written true or false/)
    const drawn = MANIFEST.replace(`from 'lucide-react'`, `from './icon'`)
    expect(() => readIdentity('manifest.tsx', drawn, 'demoManifest')).toThrow(/icon must be an icon imported from lucide-react/)
    expect(() => readIdentity('manifest.tsx', MANIFEST, 'otherManifest')).toThrow(/no object named otherManifest/)
  })

  // The real thing: a manifest written in a way the build cannot read fails here, before a build does.
  it('reads every module MyRoom registers', () => {
    const modules = readModuleRegistry(path.resolve(__dirname, '../../src/modules'))
    expect(modules.map((module) => module.id)).toEqual(['ideas', 'habits', 'tasks', 'goals', 'quotes', 'schedule', 'calendar'])
    for (const module of modules) {
      expect(module.basePath).toMatch(/^[a-z][a-z0-9-]*$/)
      expect(module.name).not.toBe('')
      expect(module.icon).toMatch(/^[A-Z]/)
    }
  })
})
