import type { BaseEntity } from '@/core/types'

export interface Quote extends BaseEntity {
  text: string
  author: string
  source: string
  /** Broad grouping, e.g. discipline, craft, patience. Empty = unthemed. */
  theme: string
  /** When it helps, e.g. hard days, starting something. Empty = none. */
  occasion: string
  tags: string[]
  favorite: boolean
  /** Pinned to the board: always the surfaced quote. One at a time. */
  pinned: boolean
}

export const QUOTES_COLLECTION = 'quotes.quotes'
