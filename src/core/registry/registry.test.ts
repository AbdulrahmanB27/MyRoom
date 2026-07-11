import { describe, expect, it } from 'vitest'
import { createModuleRegistry, validateManifest } from './registry'
import type { ModuleManifest } from '../types'

const Null = () => null

function makeManifest(overrides: Partial<ModuleManifest> = {}): ModuleManifest {
  return {
    id: 'demo',
    name: 'Demo',
    version: '0.1.0',
    description: 'A demo module',
    icon: Null,
    accentColor: 'var(--color-ideas)',
    category: 'demo',
    supportsStandalone: true,
    supportsHub: true,
    basePath: 'demo',
    collections: ['demo.items'],
    navItems: [],
    View: Null,
    widget: { title: 'Demo', size: 'small', roomSlot: 'desk', Component: Null },
    settings: { defaults: {} },
    ...overrides,
  }
}

describe('manifest validation', () => {
  it('accepts a complete manifest', () => {
    expect(validateManifest(makeManifest())).toEqual([])
  })

  it('rejects missing required fields', () => {
    const errors = validateManifest({ ...makeManifest(), name: '' })
    expect(errors.some((e) => e.includes('name'))).toBe(true)
  })

  it('requires explicit shell support declarations', () => {
    const manifest = makeManifest()
    // @ts-expect-error deliberately breaking the contract
    delete manifest.supportsStandalone
    expect(validateManifest(manifest).some((e) => e.includes('supportsStandalone'))).toBe(true)
  })

  it('rejects a module supporting neither shell', () => {
    const errors = validateManifest(makeManifest({ supportsStandalone: false, supportsHub: false }))
    expect(errors.some((e) => e.includes('at least one'))).toBe(true)
  })

  it('rejects malformed base paths', () => {
    expect(validateManifest(makeManifest({ basePath: 'My Module' })).length).toBeGreaterThan(0)
    expect(validateManifest(makeManifest({ basePath: '9lives' })).length).toBeGreaterThan(0)
  })

  it('requires collections namespaced under the module id', () => {
    const errors = validateManifest(makeManifest({ collections: ['other.items'] }))
    expect(errors.some((e) => e.includes('namespaced'))).toBe(true)
  })
})

describe('module registry', () => {
  it('registers and retrieves modules', () => {
    const registry = createModuleRegistry()
    const manifest = makeManifest()
    registry.register(manifest)
    expect(registry.getAll()).toHaveLength(1)
    expect(registry.get('demo')).toBe(manifest)
    expect(registry.getByBasePath('demo')).toBe(manifest)
    expect(registry.getWidgets()[0].widget.title).toBe('Demo')
  })

  it('rejects duplicate ids', () => {
    const registry = createModuleRegistry()
    registry.register(makeManifest())
    expect(() => registry.register(makeManifest({ basePath: 'other' }))).toThrow('duplicate module id')
  })

  it('rejects duplicate base paths', () => {
    const registry = createModuleRegistry()
    registry.register(makeManifest())
    expect(() =>
      registry.register(makeManifest({ id: 'demo2', collections: ['demo2.items'] })),
    ).toThrow('duplicate basePath')
  })

  it('rejects invalid manifests at registration', () => {
    const registry = createModuleRegistry()
    expect(() => registry.register(makeManifest({ basePath: 'BAD PATH' }))).toThrow('invalid manifest')
  })
})
