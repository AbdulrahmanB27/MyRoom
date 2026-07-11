import type { FeatureFlags, RuntimeContext, RuntimeMode, ShellKind, StorageKind } from '../types'

const RUNTIME_MODES: RuntimeMode[] = ['standalone-local', 'hub-local-dev', 'hub-connected']

export function isRuntimeMode(value: unknown): value is RuntimeMode {
  return typeof value === 'string' && (RUNTIME_MODES as string[]).includes(value)
}

export function storageKindFor(mode: RuntimeMode): StorageKind {
  return mode === 'hub-connected' ? 'mock-cloud' : 'local'
}

export function deriveFeatureFlags(mode: RuntimeMode, shell: ShellKind): FeatureFlags {
  return {
    room: shell !== 'standalone',
    globalSearch: shell !== 'standalone',
    crossModuleLinks: mode !== 'standalone-local',
    sync: mode === 'hub-connected',
  }
}

/**
 * Standalone routes always run standalone-local: a standalone module must
 * never depend on hub services. Hub shells read the mode from
 * VITE_RUNTIME_MODE and default to hub-local-dev until a real backend exists.
 */
export function resolveRuntime(shell: ShellKind, envMode?: unknown): RuntimeContext {
  const configured = envMode ?? import.meta.env.VITE_RUNTIME_MODE
  const mode: RuntimeMode =
    shell === 'standalone'
      ? 'standalone-local'
      : isRuntimeMode(configured)
        ? configured
        : 'hub-local-dev'
  return {
    mode,
    shell,
    storageKind: storageKindFor(mode),
    flags: deriveFeatureFlags(mode, shell),
  }
}
