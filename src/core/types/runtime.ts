export type RuntimeMode = 'standalone-local' | 'hub-local-dev' | 'hub-connected'

export type ShellKind = 'room' | 'simple' | 'standalone'

export type StorageKind = 'local' | 'companion' | 'mock-cloud'

/** Optional capabilities that shells and modules must check before relying on. */
export interface FeatureFlags {
  room: boolean
  globalSearch: boolean
  crossModuleLinks: boolean
  sync: boolean
}

export interface RuntimeContext {
  mode: RuntimeMode
  shell: ShellKind
  storageKind: StorageKind
  flags: FeatureFlags
}
