import type { MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ModuleManifest } from '@/core/types'

/**
 * Opens a module from the dashboard — a key number, an insight, a widget.
 * A shell that opens modules its own way passes one: the room grows the
 * module's overlay out of what was clicked (the event's currentTarget).
 */
export type OpenModule = (module: ModuleManifest, event: MouseEvent<HTMLElement>) => void

/** The shell's own way in, or else the module's page under `pathPrefix`. */
export function useOpenModule(pathPrefix: string, onOpen?: OpenModule): OpenModule {
  const navigate = useNavigate()
  return onOpen ?? ((module) => navigate(`${pathPrefix}/${module.basePath}`))
}
