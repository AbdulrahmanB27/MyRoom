import { registry } from '@/core/registry/registry'
import { ideasManifest } from './ideas/manifest'
import { habitsManifest } from './habits/manifest'
import { tasksManifest } from './tasks/manifest'
import { goalsManifest } from './goals/manifest'
import { quotesManifest } from './quotes/manifest'
import { scheduleManifest } from './schedule/manifest'
import { calendarManifest } from './calendar/manifest'

/**
 * The only place modules meet the platform. Shells discover everything
 * through the registry — adding a module means adding one line here.
 */
registry.register(ideasManifest)
registry.register(habitsManifest)
registry.register(tasksManifest)
registry.register(goalsManifest)
registry.register(quotesManifest)
registry.register(scheduleManifest)
registry.register(calendarManifest)
