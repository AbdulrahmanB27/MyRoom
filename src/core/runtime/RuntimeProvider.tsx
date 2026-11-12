import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { DialogHost } from '@/design/components/DialogHost'
import { ToastHost } from '@/design/components/ToastHost'
import { useKeyboardDispatcher } from '@/design/keyboard'
import { useCelebrationsController } from '../settings/celebrations'
import { useModuleVisibilityController } from '../settings/moduleVisibility'
import { useWallpaperMarginsController } from '../settings/wallpaperMargins'
import { getStorage } from '../storage/createStorage'
import { HostContextMenu } from '../desktop/HostContextMenu'
import { useHostPropertiesBridge } from '../desktop/hostProperties'
import { useBootMigrations } from '../storage/migrations'
import { useThemeController } from '../theme/useThemeController'
import { resolveRuntime } from './runtime'
import { WallpaperFrame } from './WallpaperFrame'
import type { RuntimeContext, ShellKind, StorageInterface } from '../types'

interface RuntimeValue extends RuntimeContext {
  storage: StorageInterface
}

const Context = createContext<RuntimeValue | null>(null)

export function RuntimeProvider({ shell, children }: { shell: ShellKind; children: ReactNode }) {
  const value = useMemo<RuntimeValue>(() => {
    const runtime = resolveRuntime(shell)
    return { ...runtime, storage: getStorage(runtime.mode) }
  }, [shell])
  useThemeController(value.storage)
  useHostPropertiesBridge()
  useModuleVisibilityController(value.storage)
  useCelebrationsController(value.storage)
  useWallpaperMarginsController(value.storage)
  useBootMigrations(value.storage)
  // The one keydown listener behind every shortcut and the Escape ladder (design/keyboard).
  useKeyboardDispatcher()
  return (
    <Context.Provider value={value}>
      <WallpaperFrame shell={shell}>{children}</WallpaperFrame>
      <HostContextMenu />
      <DialogHost />
      <ToastHost />
    </Context.Provider>
  )
}

export function useRuntime(): RuntimeValue {
  const value = useContext(Context)
  if (!value) throw new Error('useRuntime must be used inside a RuntimeProvider')
  return value
}

export function useStorage(): StorageInterface {
  return useRuntime().storage
}

/**
 * The views under it read and write through `storage` instead — one that
 * wraps the runtime's (core/storage/changeFeed's announcingStorage), for a
 * shell that needs to hear of their writes. Pass a stable one: views keep
 * their services by it.
 */
export function StorageScope({ storage, children }: { storage: StorageInterface; children: ReactNode }) {
  const runtime = useRuntime()
  const value = useMemo(() => ({ ...runtime, storage }), [runtime, storage])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
