import type { StorageInterface } from '@/core/types'
import { createTasksRepository } from '../storage/tasks.repository'

/** Tasks business logic. Placeholder surface until Phase 4. */
export function createTasksService(storage: StorageInterface) {
  const repository = createTasksRepository(storage)
  return {
    countOpen: repository.countOpen,
  }
}
