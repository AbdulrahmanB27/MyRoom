import type { BaseEntity } from './entity'

/**
 * Cross-module relationships are stored as links, never as direct
 * references inside module entities (see docs/DATA_MODEL.md).
 */
export interface Link extends BaseEntity {
  fromModule: string
  fromType: string
  fromId: string
  toModule: string
  toType: string
  toId: string
  kind?: string
}
