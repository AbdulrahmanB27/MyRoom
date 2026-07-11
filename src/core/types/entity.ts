/** Fields every primary entity carries (see docs/DATA_MODEL.md). */
export interface BaseEntity {
  id: string
  userId: string
  createdAt: string
  updatedAt: string
  archived: boolean
  archivedAt?: string
}
