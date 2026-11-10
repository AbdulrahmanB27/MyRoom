import { describe, expect, it } from 'vitest'
import { formatTimeValue, minutesTime, parseDateInput, parseTimeInput, timeMinutes } from './dateInput'

// A Tuesday. The test runner's locale writes the month first (en-US).
const today = '2026-11-10'

describe('parseDateInput', () => {
  it('reads words and offsets', () => {
    expect(parseDateInput('today', today)).toBe('2026-11-10')
    expect(parseDateInput('Tomorrow', today)).toBe('2026-11-11')
    expect(parseDateInput('tmrw', today)).toBe('2026-11-11')
    expect(parseDateInput('yesterday', today)).toBe('2026-11-09')
    expect(parseDateInput('+3', today)).toBe('2026-11-13')
    expect(parseDateInput('-1', today)).toBe('2026-11-09')
    expect(parseDateInput('+2w', today)).toBe('2026-11-24')
    expect(parseDateInput('+1m', today)).toBe('2026-12-10')
    // A month on from the 31st lands on the last day of a shorter one.
    expect(parseDateInput('+1m', '2026-01-31')).toBe('2026-02-28')
  })

  it('reads a weekday as the next one, today on that day', () => {
    expect(parseDateInput('fri', today)).toBe('2026-11-13')
    expect(parseDateInput('Friday', today)).toBe('2026-11-13')
    expect(parseDateInput('tue', today)).toBe('2026-11-10')
    expect(parseDateInput('mon', today)).toBe('2026-11-16')
    expect(parseDateInput('next fri', today)).toBe('2026-11-20')
    expect(parseDateInput('thurs', today)).toBe('2026-11-12')
  })

  it('reads ISO and numeric dates', () => {
    expect(parseDateInput('2026-11-12', today)).toBe('2026-11-12')
    expect(parseDateInput('2027/1/5', today)).toBe('2027-01-05')
    expect(parseDateInput('11/12', today)).toBe('2026-11-12')
    expect(parseDateInput('11/12/27', today)).toBe('2027-11-12')
    expect(parseDateInput('1/5/2027', today)).toBe('2027-01-05')
  })

  it('reads month names, with or without a year or weekday', () => {
    expect(parseDateInput('Nov 12', today)).toBe('2026-11-12')
    expect(parseDateInput('12 november', today)).toBe('2026-11-12')
    expect(parseDateInput('Nov 12, 2027', today)).toBe('2027-11-12')
    expect(parseDateInput('nov 12th', today)).toBe('2026-11-12')
    // The field's own display reads back.
    expect(parseDateInput('Tue, Nov 10, 2026', today)).toBe('2026-11-10')
    expect(parseDateInput('Thu, Nov 12, 2026', today)).toBe('2026-11-12')
  })

  it('takes the year nearest today when none is given', () => {
    expect(parseDateInput('Nov 3', today)).toBe('2026-11-03')
    expect(parseDateInput('Jan 5', today)).toBe('2027-01-05')
    expect(parseDateInput('1/5', today)).toBe('2027-01-05')
    expect(parseDateInput('Dec 20', '2027-01-03')).toBe('2026-12-20')
  })

  it('reads a day alone as the nearest such day', () => {
    expect(parseDateInput('12', today)).toBe('2026-11-12')
    expect(parseDateInput('28', '2026-12-02')).toBe('2026-11-28')
  })

  it('refuses what is not a date', () => {
    expect(parseDateInput('', today)).toBeUndefined()
    expect(parseDateInput('soon', today)).toBeUndefined()
    expect(parseDateInput('Feb 30', today)).toBeUndefined()
    expect(parseDateInput('2026-02-30', today)).toBeUndefined()
    expect(parseDateInput('13/40', today)).toBeUndefined()
    expect(parseDateInput('nov', today)).toBeUndefined()
    expect(parseDateInput('nov 12 maybe', today)).toBeUndefined()
  })
})

describe('parseTimeInput', () => {
  it('reads hours, compact digits and colons on the 24-hour clock', () => {
    expect(parseTimeInput('9')).toBe('09:00')
    expect(parseTimeInput('21')).toBe('21:00')
    expect(parseTimeInput('930')).toBe('09:30')
    expect(parseTimeInput('0930')).toBe('09:30')
    expect(parseTimeInput('2130')).toBe('21:30')
    expect(parseTimeInput('21:30')).toBe('21:30')
    expect(parseTimeInput('9.30')).toBe('09:30')
    expect(parseTimeInput('0')).toBe('00:00')
  })

  it('reads AM and PM in their usual spellings', () => {
    expect(parseTimeInput('9pm')).toBe('21:00')
    expect(parseTimeInput('9:30pm')).toBe('21:30')
    expect(parseTimeInput('9:30 PM')).toBe('21:30')
    expect(parseTimeInput('930p')).toBe('21:30')
    expect(parseTimeInput('9 a.m.')).toBe('09:00')
    expect(parseTimeInput('12a')).toBe('00:00')
    expect(parseTimeInput('12pm')).toBe('12:00')
    expect(parseTimeInput('noon')).toBe('12:00')
    expect(parseTimeInput('midnight')).toBe('00:00')
  })

  it('refuses what is not a time', () => {
    expect(parseTimeInput('')).toBeUndefined()
    expect(parseTimeInput('24')).toBeUndefined()
    expect(parseTimeInput('9:75')).toBeUndefined()
    expect(parseTimeInput('13pm')).toBeUndefined()
    expect(parseTimeInput('0am')).toBeUndefined()
    expect(parseTimeInput('later')).toBeUndefined()
    expect(parseTimeInput('12345')).toBeUndefined()
  })
})

describe('time values', () => {
  it('formats on a 12- or 24-hour clock', () => {
    expect(formatTimeValue('09:30', true)).toBe('9:30 AM')
    expect(formatTimeValue('00:15', true)).toBe('12:15 AM')
    expect(formatTimeValue('12:00', true)).toBe('12:00 PM')
    expect(formatTimeValue('21:05', false)).toBe('21:05')
    expect(formatTimeValue('', true)).toBe('')
  })

  it('converts to and from minutes, wrapping round midnight', () => {
    expect(timeMinutes('01:30')).toBe(90)
    expect(minutesTime(90)).toBe('01:30')
    expect(minutesTime(1440 + 15)).toBe('00:15')
    expect(minutesTime(-15)).toBe('23:45')
  })
})
