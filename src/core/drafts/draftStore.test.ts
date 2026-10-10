import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearDraft, hasDraft, layDraftOver, pruneDrafts, readDraft, writeDraft } from './draftStore'

// A minimal localStorage: vitest runs in node here.
class MemoryStorage {
  private items = new Map<string, string>()
  get length() {
    return this.items.size
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null
  }
  getItem(key: string) {
    return this.items.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.items.set(key, value)
  }
  removeItem(key: string) {
    this.items.delete(key)
  }
}

beforeEach(() => {
  vi.stubGlobal('window', { localStorage: new MemoryStorage() })
})

describe('kept drafts', () => {
  it('keeps, reads back and clears a draft', () => {
    expect(readDraft('tasks.quick-add')).toBeUndefined()
    writeDraft('tasks.quick-add', 'Buy milk')
    expect(readDraft<string>('tasks.quick-add')?.value).toBe('Buy milk')
    expect(hasDraft('tasks.quick-add')).toBe(true)
    clearDraft('tasks.quick-add')
    expect(hasDraft('tasks.quick-add')).toBe(false)
  })

  it('forgets drafts nobody came back to in a month', () => {
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now - 31 * 24 * 60 * 60 * 1000)
    writeDraft('ideas.capture', 'an old thought')
    writeDraft('goals.new', 'also old')
    vi.spyOn(Date, 'now').mockReturnValue(now)
    writeDraft('quotes.new.text', 'fresh')
    pruneDrafts()
    expect(hasDraft('ideas.capture')).toBe(false)
    expect(hasDraft('goals.new')).toBe(false)
    expect(hasDraft('quotes.new.text')).toBe(true)
    vi.restoreAllMocks()
  })

  it('survives storage that throws: the page keeps its drafts in memory', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('blocked')
      },
    })
    writeDraft('habits.new.name', 'Stretch')
    expect(readDraft<string>('habits.new.name')?.value).toBe('Stretch')
    clearDraft('habits.new.name')
    expect(hasDraft('habits.new.name')).toBe(false)
  })

  it('storage that is full keeps the newest draft in memory, never an older stored one', () => {
    writeDraft('tasks.quick-add', 'abc')
    const store = window.localStorage
    const full = Object.assign(Object.create(Object.getPrototypeOf(store)), store, {
      getItem: (key: string) => store.getItem(key),
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {
        throw new Error('QuotaExceededError')
      },
    })
    vi.stubGlobal('window', { localStorage: full })
    writeDraft('tasks.quick-add', 'abcd')
    expect(readDraft<string>('tasks.quick-add')?.value).toBe('abcd')
    clearDraft('tasks.quick-add')
    expect(hasDraft('tasks.quick-add')).toBe(false)
  })

  it('ignores a corrupt draft rather than failing the editor', () => {
    window.localStorage.setItem('myroom.draft.tasks.task.1', '{not json')
    expect(readDraft('tasks.task.1')).toBeUndefined()
    expect(window.localStorage.getItem('myroom.draft.tasks.task.1')).toBeNull()
  })
})

describe('laying a draft over the record as it is now', () => {
  const base = { title: 'Call the clinic', description: '', priority: 3 }

  it('keeps typed fields and lets untouched ones follow the record', () => {
    const kept = { value: { ...base, description: 'about the knee' }, base, at: Date.now() }
    // Meanwhile another window raised the priority.
    const fresh = { ...base, priority: 1 }
    expect(layDraftOver(kept, fresh)).toEqual({ title: 'Call the clinic', description: 'about the knee', priority: 1 })
  })

  it('has nothing to restore once the record already says what the draft did', () => {
    const kept = { value: { ...base, description: 'about the knee' }, base, at: Date.now() }
    expect(layDraftOver(kept, { ...base, description: 'about the knee' })).toBeUndefined()
  })

  it('a typed field wins over an edit made elsewhere to that same field', () => {
    const kept = { value: { ...base, title: 'Call the physio' }, base, at: Date.now() }
    expect(layDraftOver(kept, { ...base, title: 'Call the GP' })?.title).toBe('Call the physio')
  })

  it('plain values: a draft with no base simply comes back', () => {
    expect(layDraftOver({ value: 'half a note', at: Date.now() }, '')).toBe('half a note')
  })
})
