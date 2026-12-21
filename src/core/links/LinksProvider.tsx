import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { globalSearch, type GlobalSearchHit } from '../search/globalSearch'
import { useStorage } from '../runtime/RuntimeProvider'
import { createLinkService, type EntityRef } from './linkService'
import type { Link, ModuleItemRef, ModuleManifest } from '../types'

export interface LinksContextValue {
  listFor(ref: EntityRef): Promise<Link[]>
  create(from: EntityRef, to: EntityRef): Promise<Link>
  remove(id: string): Promise<void>
  searchTargets(text: string): Promise<GlobalSearchHit[]>
  resolveRef(ref: EntityRef): Promise<ModuleItemRef | undefined>
  getModule(moduleId: string): ModuleManifest | undefined
  /** Shell-aware absolute path to a module item, e.g. '/room/ideas/idea/x'. */
  buildPath(basePath: string, itemPath: string): string
}

const Context = createContext<LinksContextValue | null>(null)

/**
 * Hub shells mount this to light up cross-module linking; standalone
 * never does, so modules render without it (the panel hides itself).
 * Modules stay ignorant of the registry — manifests arrive as props
 * from the app layer, which keeps the import graph acyclic.
 */
export function LinksProvider({ manifests, pathPrefix, children }: {
  manifests: readonly ModuleManifest[]
  /** '/room' or '/simple' — where module items open in this shell. */
  pathPrefix: string
  children: ReactNode
}) {
  const storage = useStorage()
  const value = useMemo<LinksContextValue>(() => {
    const service = createLinkService(storage)
    const byId = new Map(manifests.map((manifest) => [manifest.id, manifest]))
    return {
      listFor: (ref) => service.listFor(ref),
      create: (from, to) => service.create(from, to),
      remove: (id) => service.remove(id),
      searchTargets: (text) => globalSearch(manifests, storage, text),
      async resolveRef(ref) {
        const manifest = byId.get(ref.module)
        return manifest?.capabilities?.resolveItem?.(storage, ref.type, ref.id)
      },
      getModule: (moduleId) => byId.get(moduleId),
      buildPath: (basePath, itemPath) =>
        itemPath ? `${pathPrefix}/${basePath}/${itemPath}` : `${pathPrefix}/${basePath}`,
    }
  }, [manifests, pathPrefix, storage])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/** Null when linking isn't available (standalone mode). */
export function useLinks(): LinksContextValue | null {
  return useContext(Context)
}
