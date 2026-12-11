import { removeLinksFor } from '@/core/links/linkService'
import { addDays, dateKey, parseDateKey, todayKey } from '@/core/utils/dates'
import { normalizeTags } from '@/core/utils/tags'
import type { StorageInterface } from '@/core/types'
import { createIdeasRepository } from '../storage/ideas.repository'
import { splitFolderToken } from '../utils/folderToken'
import { getPromptTemplate } from '../utils/promptTemplates'
import { FOLDER_COLORS, type Idea, type IdeaCollection, type IdeaStatus } from '../schema'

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
  /** Every idea not yet completed or put away. */
  openCount: number
  latestTitle?: string
}

/** One week of the dashboard's bars: its first day ('YYYY-MM-DD', a Monday) and the ideas captured in it. */
export interface WeekCount {
  key: string
  count: number
}

/** The dashboard's numbers for Ideas (its insight and its key-number tile). */
export interface IdeasInsight {
  /** Ideas captured each week, oldest first, this week last. */
  perWeek: WeekCount[]
  /** In the inbox, waiting to be sorted. */
  inbox: number
  active: number
}

/** The first day of the week a day falls in: Monday (1, default) or Sunday (0). */
export function weekOf(key: string, weekStartsOn: 0 | 1 = 1): string {
  return addDays(key, -((parseDateKey(key).getDay() - weekStartsOn + 7) % 7))
}

/**
 * Ideas captured in each of the last `weeks` weeks, oldest first and this
 * week last, by the local day each was captured — completed and archived
 * ones too: they were captured all the same.
 */
export function capturedPerWeek(ideas: Idea[], weeks: number, today = todayKey(), weekStartsOn: 0 | 1 = 1): WeekCount[] {
  const counts = new Map<string, number>()
  for (const idea of ideas) {
    const week = weekOf(dateKey(new Date(idea.createdAt)), weekStartsOn)
    counts.set(week, (counts.get(week) ?? 0) + 1)
  }
  const now = weekOf(today, weekStartsOn)
  return Array.from({ length: weeks }, (_, index) => {
    const key = addDays(now, (index - weeks + 1) * 7)
    return { key, count: counts.get(key) ?? 0 }
  })
}

/**
 * The colour a new folder gets: the first of FOLDER_COLORS no folder wears
 * yet — once all are worn, the least worn — so folders made one after
 * another tell apart at a glance.
 */
export function nextFolderColor(worn: (string | undefined)[]): string {
  const uses = (color: string) => worn.filter((other) => other?.toLowerCase() === color.toLowerCase()).length
  let pick: string = FOLDER_COLORS[0].value
  for (const { value } of FOLDER_COLORS) if (uses(value) < uses(pick)) pick = value
  return pick
}

/** Folders by name, in any case, as every list of them shows them. */
const byName = (a: IdeaCollection, b: IdeaCollection) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })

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

  /** The folders on offer, by name. */
  async function listCollections(): Promise<IdeaCollection[]> {
    return (await repository.listCollections()).sort(byName)
  }

  return {
    listIdeas,
    getIdea: repository.getIdea,

    /**
     * Quick capture: one line of text is enough. Everything else is later.
     * '#Folder name' in it files the idea in that folder (splitFolderToken)
     * — the module's capture, the hub's quick add and the MCP server alike —
     * and leaves the title.
     */
    async captureIdea(input: QuickCaptureInput): Promise<Idea> {
      let title = input.text.trim()
      let collectionId = input.collectionId
      if (title.includes('#')) {
        const folders = (await listCollections()).map((folder) => ({ id: folder.id, name: folder.name }))
        const token = splitFolderToken(title, folders)
        title = token.text
        collectionId = token.folderId ?? collectionId
      }
      if (!title) throw new Error('an idea needs at least a line of text')
      return repository.createIdea({
        title,
        quickNote: '',
        details: '',
        category: input.category?.trim() ?? '',
        tags: normalizeTags(input.tags ?? []),
        status: 'inbox',
        pinned: false,
        collectionId,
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
    /** For good, from anywhere — archived or not, and its links with it. The UI asks first, naming the idea. */
    async deleteIdea(id: string): Promise<void> {
      await repository.deleteIdea(id)
      await removeLinksFor(storage, 'ideas', [id])
    },

    // Folders. The records are IdeaCollections (schema.ts); "folder" is the word the UI uses.
    listCollections,
    getCollection: repository.getCollection,
    /** A new folder, in the next colour no folder wears yet unless one is given. */
    async createCollection(name: string, color?: string): Promise<IdeaCollection> {
      const clean = name.trim()
      if (!clean) throw new Error('a folder needs a name')
      const worn = (await repository.listCollections()).map((folder) => folder.color)
      return repository.createCollection({ name: clean, description: '', color: color ?? nextFolderColor(worn) })
    },
    /** Rename or recolour. */
    async updateCollection(id: string, patch: Partial<Pick<IdeaCollection, 'name' | 'color'>>): Promise<IdeaCollection> {
      const clean = { ...patch }
      if (clean.name !== undefined) {
        clean.name = clean.name.trim()
        if (!clean.name) throw new Error('a folder needs a name')
      }
      return repository.updateCollection(id, clean)
    },

    /** Every idea a folder holds — open, completed and archived: what deleting it keeps or takes. */
    async countInCollection(id: string): Promise<number> {
      return (await repository.listIdeas(true)).filter((idea) => idea.collectionId === id).length
    },

    /**
     * A folder, for good. `withIdeas`: every idea in it goes too, completed
     * and archived ones included; otherwise they stay, without a folder.
     * The ideas are seen to first, so a delete cut short leaves the folder,
     * never ideas filed in nothing.
     */
    async deleteCollection(id: string, { withIdeas }: { withIdeas: boolean }): Promise<void> {
      const own = (await repository.listIdeas(true)).filter((idea) => idea.collectionId === id)
      await Promise.all(
        own.map((idea) =>
          withIdeas ? repository.deleteIdea(idea.id) : repository.updateIdea(idea.id, { collectionId: undefined }),
        ),
      )
      if (withIdeas) await removeLinksFor(storage, 'ideas', own.map((idea) => idea.id))
      await repository.deleteCollection(id)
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
        openCount: open.length,
        latestTitle: latest?.title,
      }
    },

    /** The dashboard's numbers: ideas captured per week over the last `weeks`, the inbox to sort, the active ones. */
    async getInsight({ weeks = 12 }: { weeks?: number } = {}): Promise<IdeasInsight> {
      const all = await repository.listIdeas(true)
      const insight: IdeasInsight = { perWeek: capturedPerWeek(all, weeks), inbox: 0, active: 0 }
      for (const idea of all) {
        if (idea.archived) continue
        if (idea.status === 'inbox') insight.inbox += 1
        if (idea.status === 'active') insight.active += 1
      }
      return insight
    },

    buildPrompt(idea: Idea, templateId: string): string {
      const template = getPromptTemplate(templateId)
      if (!template) throw new Error(`unknown prompt template: ${templateId}`)
      return template.build(idea)
    },
  }
}

export type IdeasService = ReturnType<typeof createIdeasService>
