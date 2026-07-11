import { SectionHeader } from '@/design/components'
import type { ModuleManifest } from '@/core/types'

/** Mounts a module inside the hub's simple shell. */
export function HubModuleView({ module }: { module: ModuleManifest }) {
  return (
    <div className="space-y-6">
      <SectionHeader title={module.name} description={module.description} />
      <module.View />
    </div>
  )
}
