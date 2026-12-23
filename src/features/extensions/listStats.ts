import type { Field, ListDefinition } from './schema'
import type { Entry } from './service'

/** A field's key can itself be 'added': hence the prefix. */
export type SortKey = 'added' | 'updated' | 'title' | `field:${string}`

export function sortEntries(rows: Entry[], definition: ListDefinition, key: SortKey, descending: boolean): Entry[] {
  const turn = descending ? -1 : 1
  const field = definition.fields.find((item) => 'field:' + item.key === key)
  return [...rows].sort((a, b) => {
    if (!field) return turn * (key === 'title' ? a.title.localeCompare(b.title, undefined, { numeric: true }) : key === 'added' ? a.createdAt.localeCompare(b.createdAt) : a.updatedAt.localeCompare(b.updatedAt))
    if (field.type === 'checkbox') return turn * (Number(a.values[field.key] === true) - Number(b.values[field.key] === true))
    const x = a.values[field.key]
    const y = b.values[field.key]
    // Entries without a value stay last whichever way the list runs.
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined)
    return turn * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true }))
  })
}

export interface NumberSummary { field: Field; count: number; total: number; average: number; highest: number }

export function summarizeList(rows: Entry[], definition: ListDefinition) {
  const of = (type: Field['type']) => definition.fields.filter((field) => field.type === type)
  const numbers = of('number').flatMap((field): NumberSummary[] => {
    const values = rows.flatMap((row) => typeof row.values[field.key] === 'number' ? [row.values[field.key] as number] : [])
    if (!values.length) return []
    const total = values.reduce((sum, value) => sum + value, 0)
    return [{ field, count: values.length, total, average: total / values.length, highest: values.reduce((a, b) => Math.max(a, b)) }]
  })
  const checks = of('checkbox').map((field) => ({ field, done: rows.filter((row) => row.values[field.key] === true).length }))
  return { numbers, checks, dates: of('date').filter((field) => rows.some((row) => row.values[field.key])) }
}

/** Entries by the day in `date`: how many there are, or a number field added up. */
export function byDay(rows: Entry[], date: string, number?: string) {
  const days: Record<string, number> = {}
  for (const { values } of rows) {
    const day = values[date]
    const amount = number ? values[number] : 1
    if (typeof day === 'string' && typeof amount === 'number') days[day] = (days[day] ?? 0) + amount
  }
  return days
}

export function listRows(rows: Entry[], definition: ListDefinition) {
  return [['Title', ...definition.fields.map((field) => field.label)],
    ...rows.map((row) => [row.title, ...definition.fields.map((field) => row.values[field.key])])]
}
