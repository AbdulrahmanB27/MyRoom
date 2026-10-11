import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addDays, daysBetween, isDateKey } from './dates'

describe('daysBetween', () => {
  it('counts calendar days either way', () => {
    expect(daysBetween('2026-10-10', '2026-10-10')).toBe(0)
    expect(daysBetween('2026-10-10', '2026-11-02')).toBe(23)
    expect(daysBetween('2026-11-02', '2026-10-10')).toBe(-23)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2)
  })

  describe('across a clock change', () => {
    // Runtime TZ changes take effect in Node; restore whatever the run had.
    const original = process.env.TZ
    beforeEach(() => {
      process.env.TZ = 'America/New_York'
    })
    afterEach(() => {
      if (original === undefined) delete process.env.TZ
      else process.env.TZ = original
    })

    it('is whole days where local midnights are 23 or 25 hours apart', () => {
      // Clocks go forward on 2026-03-08 and back on 2026-11-01 in New York.
      expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2)
      expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2)
      expect(addDays('2026-03-07', 2)).toBe('2026-03-09')
      expect(addDays('2026-11-02', -2)).toBe('2026-10-31')
    })
  })
})

describe('isDateKey', () => {
  it('takes real days only', () => {
    expect(isDateKey('2026-10-10')).toBe(true)
    expect(isDateKey('2028-02-29')).toBe(true)
    expect(isDateKey('2027-02-29')).toBe(false)
    expect(isDateKey('2026-13-01')).toBe(false)
    expect(isDateKey('2026-1-1')).toBe(false)
    expect(isDateKey('')).toBe(false)
    expect(isDateKey(undefined)).toBe(false)
  })
})
