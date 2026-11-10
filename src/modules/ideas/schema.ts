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

/**
 * A folder of ideas. "Folder" is the word the UI uses; the record, its
 * collection and `Idea.collectionId` keep the old name, so links, routes
 * and settings stay as they were.
 */
export interface IdeaCollection extends BaseEntity {
  name: string
  description: string
  /** Hex from FOLDER_COLORS: the folder's dot. Absent on folders made before colours (2026-11-10). */
  color?: string
}

/** A folder's colours: the dot beside its name, never text. The names label the swatches. */
export const FOLDER_COLORS = [
  { value: '#a8770e', name: 'Amber' },
  { value: '#3d6cb4', name: 'Blue' },
  { value: '#41845a', name: 'Green' },
  { value: '#7a58b8', name: 'Violet' },
  { value: '#bb5c52', name: 'Brick' },
  { value: '#4f8f8b', name: 'Teal' },
  { value: '#ae4976', name: 'Berry' },
  { value: '#8a6d4f', name: 'Walnut' },
] as const

export const IDEAS_COLLECTION = 'ideas.ideas'
export const IDEA_COLLECTIONS_COLLECTION = 'ideas.collections'
