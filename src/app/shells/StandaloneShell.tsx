import { Settings } from 'lucide-react'
import { useState } from 'react'
import { ExportImportButtons } from '@/features/transfer/ExportImportButtons'
import { AppearanceRow } from '@/features/settings/AppearanceRow'
import { ModuleSettingsSection } from '@/features/settings/ModuleSettingsSection'
import { ErrorBoundary, IconButton, Modal } from '@/design/components'
import { comboAria, comboText, useShortcut } from '@/design/keyboard'
import { ShortcutSheetHost } from '@/features/keyboard/ShortcutSheet'
import type { ModuleManifest } from '@/core/types'

/**
 * Standalone mode — one module, fully useful on its own, local storage
 * only. No hub chrome, no hub dependencies.
 */
export function StandaloneShell({ module }: { module: ModuleManifest }) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const hasModuleFields = (module.settings.fields ?? []).length > 0
  // Only the module's own keys and these: no hub here to search, add to, or go to.
  useShortcut(',', () => setSettingsOpen(true), { label: `${module.name} settings` })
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
            <IconButton
              label={`${module.name} settings`}
              data-tip={`${module.name} settings · ${comboText(',')}`}
              aria-keyshortcuts={comboAria(',')}
              onClick={() => setSettingsOpen(true)}
            >
              <Settings className="size-4" />
            </IconButton>
          </div>
        </div>
      </header>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl p-5 md:p-8">
          <ErrorBoundary label={module.name}>
            <module.View />
          </ErrorBoundary>
        </div>
      </main>
      <footer className="px-5 py-3 text-center text-xs text-ink-soft/70">MyRoom · standalone</footer>
      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={`${module.name} settings`}>
        <AppearanceRow />
        {hasModuleFields && (
          <div className="border-t border-line pt-1.5">
            <ModuleSettingsSection manifest={module} showHeader={false} />
          </div>
        )}
      </Modal>
      <ShortcutSheetHost />
    </div>
  )
}
