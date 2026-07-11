import { Settings } from 'lucide-react'
import { ExportImportButtons } from '@/features/transfer/ExportImportButtons'
import { IconButton } from '@/design/components'
import type { ModuleManifest } from '@/core/types'

/**
 * Standalone mode — one module, fully useful on its own, local storage
 * only. No hub chrome, no hub dependencies.
 */
export function StandaloneShell({ module }: { module: ModuleManifest }) {
  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <module.icon className="size-5" style={{ color: module.accentColor }} />
            <div>
              <h1 className="text-base leading-tight font-semibold">{module.name}</h1>
              <p className="text-xs text-ink-soft">{module.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <ExportImportButtons module={module} />
            <IconButton label="Settings (arrives with the settings surface)" disabled>
              <Settings className="size-4" />
            </IconButton>
          </div>
        </div>
      </header>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl p-5 md:p-8">
          <module.View />
        </div>
      </main>
      <footer className="px-5 py-3 text-center text-xs text-ink-soft/70">MyRoom · standalone</footer>
    </div>
  )
}
