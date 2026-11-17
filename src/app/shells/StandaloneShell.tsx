import { MonitorDown, Settings } from 'lucide-react'
import { useState } from 'react'
import { ExportImportButtons } from '@/features/transfer/ExportImportButtons'
import { AppearanceRow } from '@/features/settings/AppearanceRow'
import { ModuleSettingsSection } from '@/features/settings/ModuleSettingsSection'
import { ErrorBoundary, IconButton, Modal } from '@/design/components'
import { comboAria, comboText, useShortcut } from '@/design/keyboard'
import { ShortcutSheetHost } from '@/features/keyboard/ShortcutSheet'
import { install, useInstallOffer } from '@/core/pwa/installPrompt'
import { moduleAppId } from '@/core/pwa/moduleApp'
import type { ModuleManifest } from '@/core/types'

/**
 * Standalone mode — one module, fully useful on its own, local storage
 * only. No hub chrome, no hub dependencies.
 */
export function StandaloneShell({ module }: { module: ModuleManifest }) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const hasModuleFields = (module.settings.fields ?? []).length > 0
  // On the module's own app page, while the browser offers to install it: one quiet
  // action. At MyRoom's page the offer would be for all of MyRoom, so it is not made here.
  const installable = useInstallOffer() && moduleAppId() === module.id
  // Only the module's own keys and these: no hub here to search, add to, or go to.
  useShortcut(',', () => setSettingsOpen(true), { label: `${module.name} settings` })
  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-5 md:px-8">
          {/* The module's name, as the hub titles its page, on the page column's edge. The
              tagline is for a wide header; on a phone it would wrap to three lines. */}
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 font-display text-lg leading-tight font-semibold tracking-tight">
              <module.icon className="size-5 shrink-0" style={{ color: module.accentColor }} />
              <span className="min-w-0 truncate">{module.name}</span>
            </h1>
            <p className="hidden pl-7 text-xs text-ink-soft sm:block">{module.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {installable && (
              <IconButton label={`Install ${module.name} as an app`} onClick={() => void install()}>
                <MonitorDown className="size-4" />
              </IconButton>
            )}
            <ExportImportButtons module={module} />
            <IconButton
              label={`${module.name} settings`}
              data-tip={`${module.name} settings · ${comboText(',')}`}
              aria-keyshortcuts={comboAria(',')}
              tipAlign="end"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings className="size-4" />
            </IconButton>
          </div>
        </div>
      </header>
      {/* Clipped sideways as a backstop: nothing inside may widen a phone's page. */}
      <main className="flex-1 overflow-x-clip overflow-y-auto">
        <div className="mx-auto max-w-4xl px-4 py-5 sm:px-5 md:p-8">
          <ErrorBoundary label={module.name}>
            <module.View />
          </ErrorBoundary>
        </div>
        {/* The family name, quietly at the end of the page: it scrolls away with the content. */}
        <footer className="pb-6 text-center font-display text-sm text-ink-faint">MyRoom</footer>
      </main>
      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={`${module.name} settings`}>
        <div className="divide-y divide-line">
          <AppearanceRow />
          {hasModuleFields && <ModuleSettingsSection manifest={module} />}
        </div>
      </Modal>
      <ShortcutSheetHost />
    </div>
  )
}
