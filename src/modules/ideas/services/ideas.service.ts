import { normalizeTags } from '@/core/utils/tags'
import type { StorageInterface } from '@/core/types'
import { createIdeasRepository } from '../storage/ideas.repository'
import { getPromptTemplate } from '../utils/promptTemplates'
import type { Idea, IdeaStatus } from '../schema'

export type IdeasView = 'inbox' | 'all' | 'favorites' | 'completed' | 'archived'
export type IdeaSort = 'newest' | 'oldest' | 'updated' | 'pinned-first'

export interface IdeaListOptions {
  view: IdeasView
  search?: string
  category?: string
  tag?: string
  collectionId?: string
  sort?: IdeaSort
}

export interface QuickCaptureInput {
  text: string
  category?: string
  tags?: string[]
  collectionId?: string
}

export interface IdeasOverview {
  inboxCount: number
  /** Ideas whose status is Active — the inbox is counted on its own. */
  activeCount: number
  latestTitle?: string
}

function matchesView(idea: Idea, view: IdeasView): boolean {
  switch (view) {
    case 'inbox':
      return !idea.archived && idea.status === 'inbox'
    case 'all':
      return !idea.archived && idea.status !== 'completed'
    case 'favorites':
      return !idea.archived && idea.pinned
    case 'completed':
      return !idea.archived && idea.status === 'completed'
    case 'archived':
      return idea.archived
  }
}

function matchesSearch(idea: Idea, text: string): boolean {
  const needle = text.trim().toLowerCase()
  if (!needle) return true
  const haystack = [idea.title, idea.quickNote, idea.details, idea.category, idea.tags.join(' ')]
    .join('\n')
    .toLowerCase()
  return haystack.includes(needle)
}

function compare(sort: IdeaSort): (a: Idea, b: Idea) => number {
  switch (sort) {
    case 'newest':
      return (a, b) => b.createdAt.localeCompare(a.createdAt)
    case 'oldest':
      return (a, b) => a.createdAt.localeCompare(b.createdAt)
    case 'updated':
      return (a, b) => b.updatedAt.localeCompare(a.updatedAt)
    case 'pinned-first':
      return (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)
  }
}

/**
 * Ideas business logic: capture rules, lifecycle transitions, retrieval.
 * Reaches data only through the repository.
 */
export function createIdeasService(storage: StorageInterface) {
  const repository = createIdeasRepository(storage)

  async function listIdeas(options: IdeaListOptions): Promise<Idea[]> {
    const all = await repository.listIdeas(options.view === 'archived')
    return all
      .filter((idea) => matchesView(idea, options.view))
      .filter((idea) => !options.category || idea.category === options.category)
      .filter(
        (idea) =>
          !options.tag || idea.tags.some((tag) => tag.toLowerCase() === options.tag!.toLowerCase()),
      )
      .filter((idea) => !options.collectionId || idea.collectionId === options.collectionId)
      .filter((idea) => matchesSearch(idea, options.search ?? ''))
      .sort(compare(options.sort ?? 'newest'))
  }

  return {
    listIdeas,
    getIdea: repository.getIdea,

    /** Quick capture: one line of text is enough. Everything else is later. */
    async captureIdea(input: QuickCaptureInput): Promise<Idea> {
      const title = input.text.trim()
      if (!title) throw new Error('an idea needs at least a line of text')
      return repository.createIdea({
        title,
        quickNote: '',
        details: '',
        category: input.category?.trim() ?? '',
        tags: normalizeTags(input.tags ?? []),
        status: 'inbox',
        pinned: false,
        collectionId: input.collectionId,
      })
    },

    async updateIdea(
      id: string,
      patch: Partial<Pick<Idea, 'title' | 'quickNote' | 'details' | 'category' | 'tags' | 'collectionId'>>,
    ): Promise<Idea> {
      const clean = { ...patch }
      if (clean.title !== undefined) {
        const title = clean.title.trim()
        if (!title) throw new Error('an idea needs a title')
        clean.title = title
      }
      if (clean.category !== undefined) clean.category = clean.category.trim()
      if (clean.tags !== undefined) clean.tags = normalizeTags(clean.tags)
      return repository.updateIdea(id, clean)
    },

    /** `completedAt` hands an undone reopen its original completion date back. */
    async setStatus(id: string, status: IdeaStatus, completedAt?: string): Promise<Idea> {
      return repository.updateIdea(id, {
        status,
        completedAt: status === 'completed' ? (completedAt ?? new Date().toISOString()) : undefined,
      })
    },

    async togglePinned(id: string): Promise<Idea> {
      const idea = await repository.getIdea(id)
      if (!idea) throw new Error(`idea not found: ${id}`)
      return repository.updateIdea(id, { pinned: !idea.pinned })
    },
    /** Star or unstar outright — an Undo puts back what it saw, whatever happened in between. */
    setPinned: (id: string, pinned: boolean) => repository.updateIdea(id, { pinned }),

    /** `archivedAt` puts an undone restore back on the day it was first archived. */
    archiveIdea: (id: string, archivedAt?: string) => repository.archiveIdea(id, true, archivedAt),
    restoreIdea: (id: string) => repository.archiveIdea(id, false),
    /** Permanent. UI must confirm first and only offer it on archived ideas. */
    deleteIdea: (id: string) => repository.deleteIdea(id),

    listCollections: repository.listCollections,
    getCollection: repository.getCollection,
    async createCollection(name: string, description = '') {
      const clean = name.trim()
      if (!clean) throw new Error('a collection needs a name')
      return repository.createCollection({ name: clean, description: description.trim() })
    },

    /** Non-archived idea count per collection id (includes completed). */
    async collectionCounts(): Promise<Record<string, number>> {
      const ideas = await repository.listIdeas(false)
      const counts: Record<string, number> = {}
      for (const idea of ideas) {
        if (idea.collectionId) counts[idea.collectionId] = (counts[idea.collectionId] ?? 0) + 1
      }
      return counts
    },

    /** Distinct values for filter dropdowns and editor suggestions. */
    async listCategories(): Promise<string[]> {
      const ideas = await repository.listIdeas(true)
      return [...new Set(ideas.map((idea) => idea.category).filter(Boolean))].sort()
    },
    async listTags(): Promise<string[]> {
      const ideas = await repository.listIdeas(true)
      return [...new Set(ideas.flatMap((idea) => idea.tags))].sort()
    },

    async getOverview(): Promise<IdeasOverview> {
      const ideas = await repository.listIdeas(false)
      const open = ideas.filter((idea) => idea.status !== 'completed')
      const latest = [...open].sort(compare('newest'))[0]
      return {
        inboxCount: open.filter((idea) => idea.status === 'inbox').length,
        activeCount: open.filter((idea) => idea.status === 'active').length,
        latestTitle: latest?.title,
      }
    },

    buildPrompt(idea: Idea, templateId: string): string {
      const template = getPromptTemplate(templateId)
      if (!template) throw new Error(`unknown prompt template: ${templateId}`)
      return template.build(idea)
    },
  }
}

export type IdeasService = ReturnType<typeof createIdeasService>
