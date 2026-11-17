import { registry } from '@/core/registry/registry'
import { effectiveHiddenModules, inModuleOrder } from '@/core/settings/moduleVisibility'
import { createSettingsService } from '@/core/settings/settingsService'
import type { StorageInterface } from '@/core/types'
import { kindOn, planDays, planReminders, type PlannedReminder, type ReminderPrefs } from './plan'

/**
 * The plan as the data stands at `now`: every module that reminds about
 * something (its manifest says so — the registry is all this knows of
 * them) is asked about the days ahead, and plan.ts gives each answer its
 * moment. Modules hidden from the hub stay quiet, as their widgets do;
 * the morning's lines come in the user's module order. A module that
 * can't answer fails the whole plan: the one before stands until the next
 * try, which is better than a morning with a line missing.
 */
export async function buildPlan(storage: StorageInterface, prefs: ReminderPrefs, now: number): Promise<PlannedReminder[]> {
  if (!prefs.on) return []
  const settings = await createSettingsService(storage).getAppSettings()
  const hidden = new Set(effectiveHiddenModules(settings, registry.getAll()))
  const order = Array.isArray(settings.moduleOrder) ? settings.moduleOrder.filter((id) => typeof id === 'string') : []
  const sources = inModuleOrder(
    registry.getReminders().filter(({ module }) => module.supportsHub && !hidden.has(module.id)),
    order,
    ({ module }) => module.id,
  ).filter(({ module, reminders }) => reminders.kinds.some((kind) => kindOn(prefs, module.id, kind.id)))
  const days = planDays(now)
  const modules = await Promise.all(
    sources.map(async ({ module, reminders }) => ({
      moduleId: module.id,
      name: module.name,
      basePath: module.basePath,
      reminders: await reminders.plan(storage, days),
    })),
  )
  // A click opens the hub the way it opens by itself.
  return planReminders({ now, prefs, modules, shell: settings.defaultShell === 'simple' ? 'simple' : 'room' })
}
