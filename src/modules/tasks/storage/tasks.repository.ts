import type { StorageInterface } from '@/core/types'
import { TASKS_COLLECTION, type Task } from '../schema'

/** Translates Tasks needs into shared storage calls. Grows in Phase 4. */
export function createTasksRepository(storage: StorageInterface) {
  const tasks = storage.store<Task>(TASKS_COLLECTION)
  return {
    listOpen: async () => (await tasks.list()).filter((task) => task.status !== 'completed'),
    countOpen: async () => (await tasks.list()).filter((task) => task.status !== 'completed').length,
  }
}
