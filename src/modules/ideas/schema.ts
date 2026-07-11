import type { BaseEntity } from '@/core/types'

/**
 * Idea lifecycle: rough capture lands in 'inbox', organized ideas become
 * 'active', resolved ones 'completed'. Archiving is orthogonal — it uses
 * the base `archived` flag so an idea keeps its status while shelved.
 */
export type IdeaStatus = 'inbox' | 'active' | 'completed'

export interface Idea extends BaseEntity {
  title: string
  quickNote: string
  details: string
  category: string
  tags: string[]
  status: IdeaStatus
  pinned: boolean
  collectionId?: string
  completedAt?: string
}

export interface IdeaCollection extends BaseEntity {
  name: string
  description: string
}

export const IDEAS_COLLECTION = 'ideas.ideas'
export const IDEA_COLLECTIONS_COLLECTION = 'ideas.collections'
