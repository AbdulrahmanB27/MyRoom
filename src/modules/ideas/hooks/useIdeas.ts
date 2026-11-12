import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { createSettingsService } from '@/core/settings/settingsService'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import type { IdeaCollection } from '../schema'
import { createIdeasService, type IdeaListOptions, type IdeasInsight } from '../services/ideas.service'
import { ideasSettingsDefaults, type GroupedList, type IdeasSettings } from '../settings'

export function useIdeasService() {
  const storage = useStorage()
  return useMemo(() => createIdeasService(storage), [storage])
}

// A change made where no list can refresh itself — an Undo in a toast, which may
// run after the page that showed it has gone back to a list, or a folder made
// from a row's menu — reaches every mounted list through this.
let changes = 0
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Ideas or folders changed outside a list's own refresh: every list on screen reloads. */
export function ideasChanged() {
  changes += 1
  for (const listener of listeners) listener()
}

/** "New folder…" in a folder menu: makes the folder, tells the lists, hands back its id to pick. */
export function useNewFolder(): (name: string) => Promise<string> {
  const service = useIdeasService()
  return useCallback(
    async (name: string) => {
      const folder = await service.createCollection(name)
      ideasChanged()
      return folder.id
    },
    [service],
  )
}

/**
 * Changes with every ideasChanged() and every data change on the change feed —
 * another window's write, or one made in a column standing beside this one
 * (core/storage/changeFeed): a dependency for reads, which re-read with
 * keepPrevious so a list follows in place.
 */
export function useIdeasRevision(): string {
  const changed = useSyncExternalStore(subscribe, () => changes)
  const data = useRemoteChanges((state) => state.data)
  return `${changed}.${data}`
}

/**
 * List of ideas for a view plus a refresh() to call after mutations.
 * Views remount on navigation, so data is also fresh per route. A refresh
 * or a new search keeps the cards on screen until the new list arrives —
 * the list never blinks to Loading, and a focused card action keeps focus.
 */
export function useIdeasList(options: IdeaListOptions) {
  const service = useIdeasService()
  const [version, setVersion] = useState(0)
  const external = useIdeasRevision()
  const ideas = useAsyncValue(
    () => service.listIdeas(options),
    [
      service,
      version,
      external,
      options.view,
      options.search,
      options.category,
      options.tag,
      options.collectionId,
      options.sort,
    ],
    { keepPrevious: true },
  )
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { ideas, refresh, service }
}

/** The folders on offer, by name. Re-read after every ideasChanged() — one made from a row's menu shows everywhere. */
export function useFolders(): IdeaCollection[] | undefined {
  const service = useIdeasService()
  const external = useIdeasRevision()
  return useAsyncValue(() => service.listCollections(), [service, external], { keepPrevious: true })
}

const groupKey = {
  inbox: 'inboxGroups',
  all: 'allGroups',
  starred: 'starredGroups',
} as const satisfies Record<GroupedList, keyof IdeasSettings>

/**
 * Whether a list shows in its folders, and the button to change it —
 * remembered per list in the module's settings, so the window and the
 * wallpaper agree. undefined while the setting loads.
 */
export function useFolderGrouping(list: GroupedList): [boolean | undefined, (grouped: boolean) => void] {
  const storage = useStorage()
  const settings = useModuleSettings<IdeasSettings>('ideas', ideasSettingsDefaults)
  // Shown at once; the stored setting follows.
  const [chosen, setChosen] = useState<boolean>()
  const stored = settings && settings[groupKey[list]] === true
  const choose = useCallback(
    (grouped: boolean) => {
      setChosen(grouped)
      void createSettingsService(storage).updateModuleSettings('ideas', { [groupKey[list]]: grouped })
    },
    [storage, list],
  )
  return [chosen ?? stored, choose]
}

/** The dashboard's numbers, read again whenever the dashboard refreshes its widgets. */
export function useIdeasInsight(): IdeasInsight | undefined {
  const service = useIdeasService()
  const external = useIdeasRevision()
  return useWidgetValue(() => service.getInsight(), [service, external])
}
