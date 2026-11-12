import { describe, expect, it } from 'vitest'
import { effectiveHiddenModules, inModuleOrder } from './moduleVisibility'

const manifests = [
  { id: 'ideas' },
  { id: 'habits', defaultEnabled: true },
  { id: 'schedule', defaultEnabled: false },
]

describe('effectiveHiddenModules', () => {
  it('hides default-off modules until they are opted in', () => {
    expect(effectiveHiddenModules({}, manifests)).toEqual(['schedule'])
    expect(effectiveHiddenModules({ shownModules: ['schedule'] }, manifests)).toEqual([])
  })

  it('user-hidden modules stay hidden regardless of defaults', () => {
    expect(effectiveHiddenModules({ hiddenModules: ['ideas'] }, manifests).sort()).toEqual([
      'ideas',
      'schedule',
    ])
    // Hiding an opted-in default-off module wins over the opt-in.
    expect(
      effectiveHiddenModules({ hiddenModules: ['schedule'], shownModules: ['schedule'] }, manifests),
    ).toEqual(['schedule'])
  })

  it('never duplicates ids', () => {
    expect(effectiveHiddenModules({ hiddenModules: ['schedule'] }, manifests)).toEqual(['schedule'])
  })
})

describe('inModuleOrder', () => {
  const registryOrder = ['ideas', 'habits', 'tasks', 'goals', 'quotes'].map((id) => ({ id }))
  const ids = (order: string[]) => inModuleOrder(registryOrder, order, (module) => module.id).map((module) => module.id)

  it('keeps registry order until the user orders the modules', () => {
    expect(ids([])).toEqual(['ideas', 'habits', 'tasks', 'goals', 'quotes'])
  })

  it("puts the user's order first", () => {
    expect(ids(['ideas', 'habits', 'goals', 'tasks', 'quotes'])).toEqual(['ideas', 'habits', 'goals', 'tasks', 'quotes'])
  })

  it('appends modules the order never named, in registry order', () => {
    // Quotes and habits came (or were shown) after the order was saved.
    expect(ids(['goals', 'tasks', 'ideas'])).toEqual(['goals', 'tasks', 'ideas', 'habits', 'quotes'])
  })

  it('passes over ids that are not modules here, and repeats', () => {
    expect(ids(['schedule', 'goals', 'gone', 'goals', 'tasks'])).toEqual(['goals', 'tasks', 'ideas', 'habits', 'quotes'])
  })
})
