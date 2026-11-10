import type { CreateInput, StorageInterface } from '@/core/types'
import {
  IDEA_COLLECTIONS_COLLECTION,
  IDEAS_COLLECTION,
  type Idea,
  type IdeaCollection,
} from '../schema'

/**
 * Translates Ideas needs into shared storage calls. No business rules
 * here — those live in the service.
 */
export function createIdeasRepository(storage: StorageInterface) {
  const ideas = storage.store<Idea>(IDEAS_COLLECTION)
  const collections = storage.store<IdeaCollection>(IDEA_COLLECTIONS_COLLECTION)

  return {
    listIdeas: (includeArchived = false) => ideas.list({ includeArchived, sortBy: 'createdAt' }),
    getIdea: (id: string) => ideas.getById(id),
    createIdea: (input: CreateInput<Idea>) => ideas.create(input),
    updateIdea: (id: string, patch: Partial<Omit<Idea, 'id' | 'userId' | 'createdAt'>>) =>
      ideas.update(id, patch),
    deleteIdea: (id: string) => ideas.delete(id),
    archiveIdea: (id: string, archived = true, archivedAt?: string) => ideas.archive(id, archived, archivedAt),

    listCollections: () => collections.list({ sortBy: 'name', sortDir: 'asc' }),
    getCollection: (id: string) => collections.getById(id),
    createCollection: (input: { name: string; description: string; color?: string }) => collections.create(input),
    updateCollection: (id: string, patch: Partial<{ name: string; description: string; color: string }>) =>
      collections.update(id, patch),
    archiveCollection: (id: string) => collections.archive(id),
    deleteCollection: (id: string) => collections.delete(id),
  }
}

export type IdeasRepository = ReturnType<typeof createIdeasRepository>
