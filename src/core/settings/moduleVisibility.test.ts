import { describe, expect, it } from 'vitest'
import { effectiveHiddenModules } from './moduleVisibility'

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
