import type { StorageInterface } from './storage'

/** The portable subset of a planner item. Local tags, reminders and settings never leave the module. */
export type PlannerValue =
  | { kind: 'task'; title: string; notes: string; date?: string; done: boolean }
  | { kind: 'event'; title: string; notes: string; date: string; endDate?: string; startTime?: string; endTime?: string }

export interface PlannerItem {
  id: string
  version: string
  value: PlannerValue
  /** Preserve the provider's completion instant when importing. Comparing two tasks only compares the done flag. */
  completedAt?: string
}

/** A module owns validation and writes. A provider only sees the shared fields. */
export interface PlannerSync {
  kind: PlannerValue['kind']
  list(storage: StorageInterface): Promise<PlannerItem[]>
  save(storage: StorageInterface, incoming: PlannerItem, expected?: PlannerItem): Promise<PlannerItem>
}
