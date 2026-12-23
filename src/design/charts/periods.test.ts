import { expect, it } from 'vitest'
import { bucketDays, byWeekday } from './periods'

it('fills every bar of a range and keeps the total', () => {
  const values = { '2026-01-01': 2, '2026-01-31': 3, '2026-03-31': 5, '2025-12-31': 100 }
  expect(bucketDays(values, '2026-01-01', '2026-01-03').map((bar) => bar.value)).toEqual([2, 0, 0])
  const weeks = bucketDays(values, '2026-01-01', '2026-03-31')
  expect(weeks).toHaveLength(13)
  expect(weeks.reduce((sum, bar) => sum + bar.value, 0)).toBe(10)
  expect(weeks.at(-1)).toMatchObject({ key: '2026-03-25', value: 5 })
  expect(bucketDays(values, '2025-12-01', '2026-11-30').map((bar) => bar.value).slice(0, 4)).toEqual([100, 5, 0, 5])
  expect(bucketDays(values, '2026-01-02', '2026-01-01')).toEqual([])
})

it('sums or averages from Monday', () => {
  const days = [['2026-01-05', 4], ['2026-01-12', 2], ['2026-01-11', 9]] as const
  expect(byWeekday(days).map((bar) => bar.value)).toEqual([6, 0, 0, 0, 0, 0, 9])
  expect(byWeekday(days, true)[0].value).toBe(3)
})
