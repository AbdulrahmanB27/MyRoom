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

describe('dynamic modules', () => {
  it('publishes a stable snapshot only after validating the complete replacement', () => {
    const registry = createModuleRegistry()
    const builtin = makeManifest()
    const list = makeManifest({ id: 'ext-list', basePath: 'ext-list', collections: ['ext-list.entries'] })
    registry.register(builtin)
    const snapshots: (readonly ModuleManifest[])[] = []
    const stop = registry.subscribe(() => snapshots.push(registry.snapshot()))
    registry.replaceExtensions([list])
    expect(snapshots).toEqual([[builtin, list]])
    expect(registry.snapshot()).toBe(snapshots[0])
    expect(() => registry.replaceExtensions([list, builtin])).toThrow(/duplicate/)
    expect(registry.snapshot()).toBe(snapshots[0])
    expect(registry.getByBasePath('ext-list')).toBe(list)
    registry.replaceExtensions([])
    expect(snapshots).toEqual([[builtin, list], [builtin]])
    expect(registry.get('ext-list')).toBeUndefined()
    stop()
    registry.replaceExtensions([list])
    expect(snapshots).toHaveLength(2)
  })
})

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

  it('accepts a manifest with or without an insight', () => {
    expect(validateManifest(makeManifest({ insight: { title: 'Demo stats', Component: Null } }))).toEqual([])
    expect(validateManifest(makeManifest({ insight: { title: 'Wide', Component: Null, span: 2 } }))).toEqual([])
    expect(validateManifest(makeManifest({ insight: { title: 'Key', Component: Null, Stat: Null } }))).toEqual([])
  })

  it('rejects an insight stat that is not a component', () => {
    // @ts-expect-error deliberately breaking the contract
    const errors = validateManifest(makeManifest({ insight: { title: 'Stats', Component: Null, Stat: 'three' } }))
    expect(errors.some((e) => e.includes('insight.Stat'))).toBe(true)
  })

  it('rejects an insight without a title or component', () => {
    const untitled = validateManifest(makeManifest({ insight: { title: ' ', Component: Null } }))
    expect(untitled.some((e) => e.includes('insight.title'))).toBe(true)
    // @ts-expect-error deliberately breaking the contract
    const empty = validateManifest(makeManifest({ insight: { title: 'Stats' } }))
    expect(empty.some((e) => e.includes('insight.Component'))).toBe(true)
  })

  it('rejects an insight span other than 1 or 2', () => {
    // @ts-expect-error deliberately breaking the contract
    const errors = validateManifest(makeManifest({ insight: { title: 'Stats', Component: Null, span: 3 } }))
    expect(errors.some((e) => e.includes('insight.span'))).toBe(true)
  })

  it('accepts a full view and rejects one without a component or with a bad width', () => {
    expect(validateManifest(makeManifest({ fullView: { Component: Null } }))).toEqual([])
    expect(validateManifest(makeManifest({ fullView: { Component: Null, minWidth: 1200 } }))).toEqual([])
    // @ts-expect-error deliberately breaking the contract
    expect(validateManifest(makeManifest({ fullView: {} })).some((e) => e.includes('fullView.Component'))).toBe(true)
    const narrow = validateManifest(makeManifest({ fullView: { Component: Null, minWidth: -1 } }))
    expect(narrow.some((e) => e.includes('fullView.minWidth'))).toBe(true)
  })

  it('accepts reminders and rejects ones Settings could not draw a switch for', () => {
    const plan = async () => []
    const withKinds = (kinds: unknown) =>
      // @ts-expect-error kinds deliberately off the contract in some cases
      validateManifest(makeManifest({ capabilities: { reminders: { kinds, plan } } }))
    expect(withKinds([{ id: 'due', label: 'Due today' }])).toEqual([])
    expect(withKinds([]).some((e) => e.includes('at least one kind'))).toBe(true)
    expect(withKinds([{ id: 'Due Today', label: 'Due today' }]).some((e) => e.includes('id must match'))).toBe(true)
    expect(withKinds([{ id: 'due', label: ' ' }]).some((e) => e.includes('needs a label'))).toBe(true)
    const twice = withKinds([{ id: 'due', label: 'Due' }, { id: 'due', label: 'Due again' }])
    expect(twice.some((e) => e.includes('duplicate id'))).toBe(true)
    // @ts-expect-error deliberately breaking the contract
    const planless = validateManifest(makeManifest({ capabilities: { reminders: { kinds: [{ id: 'due', label: 'Due' }] } } }))
    expect(planless.some((e) => e.includes('reminders.plan'))).toBe(true)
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

  it('lists insights only for the modules that declare one, in registration order', () => {
    const registry = createModuleRegistry()
    const module = (id: string, insight?: ModuleManifest['insight']) =>
      makeManifest({ id, basePath: id, collections: [], insight })
    registry.register(module('a', { title: 'A', Component: Null }))
    registry.register(module('b'))
    registry.register(module('c', { title: 'C', Component: Null, span: 2 }))
    const insights = registry.getInsights()
    expect(insights.map(({ module }) => module.id)).toEqual(['a', 'c'])
    expect(insights[1].insight.span).toBe(2)
    expect(registry.getWidgets()).toHaveLength(3)
  })

  it('lists reminders only for the modules that declare them, in registration order', () => {
    const registry = createModuleRegistry()
    const reminders = { kinds: [{ id: 'due', label: 'Due today' }], plan: async () => [] }
    const module = (id: string, capabilities?: ModuleManifest['capabilities']) =>
      makeManifest({ id, basePath: id, collections: [], capabilities })
    registry.register(module('a', { reminders }))
    registry.register(module('b', {}))
    registry.register(module('c'))
    registry.register(module('d', { reminders }))
    expect(registry.getReminders().map(({ module }) => module.id)).toEqual(['a', 'd'])
    expect(registry.getReminders()[0].reminders.kinds[0].id).toBe('due')
  })

  it('rejects invalid manifests at registration', () => {
    const registry = createModuleRegistry()
    expect(() => registry.register(makeManifest({ basePath: 'BAD PATH' }))).toThrow('invalid manifest')
  })
})
