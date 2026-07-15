import { describe, expect, it } from 'vitest'
import { dayPhase, daylightTheme } from './daylight'

const at = (hour: number, minute = 0) => new Date(2026, 6, 15, hour, minute)

describe('dayPhase', () => {
  it('maps the clock to day, dusk, night', () => {
    expect(dayPhase(at(7))).toBe('day')
    expect(dayPhase(at(12))).toBe('day')
    expect(dayPhase(at(16, 59))).toBe('day')
    expect(dayPhase(at(17))).toBe('dusk')
    expect(dayPhase(at(19, 59))).toBe('dusk')
    expect(dayPhase(at(20))).toBe('night')
    expect(dayPhase(at(0))).toBe('night')
    expect(dayPhase(at(6, 59))).toBe('night')
  })
})

describe('daylightTheme', () => {
  it('stays light through golden hour and goes dark in the evening', () => {
    expect(daylightTheme(at(7))).toBe('light')
    expect(daylightTheme(at(12))).toBe('light')
    expect(daylightTheme(at(18, 59))).toBe('light')
    expect(daylightTheme(at(19))).toBe('dark')
    expect(daylightTheme(at(23))).toBe('dark')
    expect(daylightTheme(at(6, 59))).toBe('dark')
  })
})
