import { describe, expect, it } from 'vitest'
import { keepTyped, keepTypedFields } from './drafts'

describe('keepTyped', () => {
  it('takes the saved value for a field untouched since the save was sent', () => {
    expect(keepTyped('call mom', 'call mom', 'Call mom')).toBe('Call mom')
  })

  it('keeps what was typed after the save was sent', () => {
    expect(keepTyped('call mom tonight', 'call mom', 'call mom')).toBe('call mom tonight')
  })

  it('is the saved value when the reload was not a save', () => {
    expect(keepTyped('half typed', undefined, 'stored')).toBe('stored')
  })
})

describe('keepTypedFields', () => {
  it('merges field by field, comparing arrays by content', () => {
    const sent = { title: 'Plan', notes: 'a', tags: ['x'] }
    const current = { title: 'Plan trip', notes: 'a', tags: ['x'] }
    const saved = { title: 'Plan', notes: 'a', tags: ['x'] }
    expect(keepTypedFields(current, sent, saved)).toEqual({ title: 'Plan trip', notes: 'a', tags: ['x'] })
  })

  it('starts from the saved record when there is no draft or no save', () => {
    const saved = { title: 'Stored' }
    expect(keepTypedFields(null, { title: 'x' }, saved)).toEqual(saved)
    expect(keepTypedFields({ title: 'draft' }, undefined, saved)).toEqual(saved)
  })
})
