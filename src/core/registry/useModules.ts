import { useSyncExternalStore } from 'react'
import { registry } from './registry'

/** Stable until the registry changes, including when another window installs an extension. */
export function useModules() {
  return useSyncExternalStore(registry.subscribe, registry.snapshot)
}
