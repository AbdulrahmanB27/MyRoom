import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DayPhase } from '@/core/theme/daylight'
import { createLampSwitches } from './lamps'

const lit = (phase: DayPhase) => phase !== 'day'

describe('the lamps of a 3D room', () => {
  beforeEach(() => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    })
  })

  it('follow the hour until someone switches them', () => {
    const lamps = createLampSwitches('loft', 'day', lit)
    expect(lamps.isOn('lamp')).toBe(false)
    lamps.setPhase('dusk')
    expect(lamps.isOn('lamp')).toBe(true)
    lamps.toggle('lamp')
    expect(lamps.isOn('lamp')).toBe(false)
    expect(lamps.isOn('string')).toBe(true)
  })

  it('stay as they were left until the hour changes', () => {
    createLampSwitches('loft', 'night', lit).toggle('lamp')
    const later = createLampSwitches('loft', 'night', lit)
    expect(later.isOn('lamp')).toBe(false)
    later.setPhase('day')
    expect(later.isOn('lamp')).toBe(false)
    later.setPhase('dusk')
    expect(later.isOn('lamp')).toBe(true)
    expect(createLampSwitches('loft', 'day', lit).isOn('lamp')).toBe(false)
  })

  it('are each room’s own', () => {
    createLampSwitches('loft', 'night', lit).toggle('string')
    expect(createLampSwitches('cabin', 'night', lit).isOn('string')).toBe(true)
    expect(createLampSwitches('loft', 'night', lit).isOn('string')).toBe(false)
  })

  it('make do with a store that holds nonsense', () => {
    localStorage.setItem('myroom.lamps', '{"loft":')
    expect(createLampSwitches('loft', 'night', lit).isOn('lamp')).toBe(true)
  })
})
