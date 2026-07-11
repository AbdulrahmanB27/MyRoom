import type { BaseEntity } from '@/core/types'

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
}

export const IDEAS_COLLECTION = 'ideas.ideas'
