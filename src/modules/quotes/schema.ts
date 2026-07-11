import type { BaseEntity } from '@/core/types'

export interface Quote extends BaseEntity {
  text: string
  author: string
  source?: string
  theme?: string
  occasion?: string
  tags: string[]
  favorite: boolean
}

export const QUOTES_COLLECTION = 'quotes.quotes'
