import { expect, it } from 'vitest'
import { byDay, listRows, sortEntries, summarizeList } from './listStats'
import type { ListDefinition } from './schema'
import type { Entry, EntryValues } from './service'

const definition: ListDefinition = {
  schemaVersion: 1, id: 'runs', name: 'Runs', description: 'Runs', icon: 'star', accent: 'blue',
  fields: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'km', label: 'Km', type: 'number' }, { key: 'race', label: 'Race', type: 'checkbox' }],
}
const entry = (title: string, values: EntryValues): Entry => ({ id: title, title, values, createdAt: '', updatedAt: title }) as Entry
const rows = [entry('a', { date: '2026-01-02', km: 10 }), entry('b', { race: true }), entry('c', { date: '2026-01-02', km: 2, race: false })]
const order = (...args: [`field:${string}` | 'title' | 'updated', boolean]) => sortEntries(rows, definition, ...args).map((row) => row.id).join('')

it('sorts by any field with missing values last', () => {
  expect([order('field:km', true), order('field:km', false), order('field:race', true), order('title', true)]).toEqual(['acb', 'cab', 'bac', 'cba'])
})

it('summarizes numbers, ticks and days', () => {
  const { numbers, checks, dates } = summarizeList(rows, definition)
  expect(numbers[0]).toMatchObject({ count: 2, total: 12, average: 6, highest: 10 })
  expect(checks[0].done).toBe(1)
  expect(dates).toHaveLength(1)
  expect(byDay(rows, 'date')).toEqual({ '2026-01-02': 2 })
  expect(byDay(rows, 'date', 'km')).toEqual({ '2026-01-02': 12 })
  expect(listRows(rows, definition)[2]).toEqual(['b', undefined, undefined, true])
})
