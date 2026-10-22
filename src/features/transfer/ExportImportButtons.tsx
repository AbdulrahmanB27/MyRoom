import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { Button } from '@/design/components'
import type { ExportBundle, ModuleManifest } from '@/core/types'
import { showNotice } from '@/design/dialogs'

/**
 * Generic export/import for a module's collections. Works in every shell
 * because it only speaks to the storage interface.
 */
export function ExportImportButtons({ module }: { module: ModuleManifest }) {
  const storage = useStorage()
  const fileInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function handleExport() {
    setBusy(true)
    try {
      const bundle = await storage.exportData(module.collections)
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `myroom-${module.id}-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
      URL.revokeObjectURL(url)
    } finally {
      setBusy(false)
    }
  }

  async function handleImport(file: File) {
    setBusy(true)
    try {
      const bundle = JSON.parse(await file.text()) as ExportBundle
      if (bundle.format !== 'myroom-export') {
        throw new Error('not a MyRoom export file')
      }
      await storage.importData(bundle, 'merge')
      window.location.reload()
    } catch (error) {
      await showNotice('Import failed', error instanceof Error ? error.message : 'Something went wrong reading that file.')
    } finally {
      setBusy(false)
    }
  }

  // On a phone, icons only — the header has no room for the words; the name and tip say them.
  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={handleExport}
        aria-label={`Export ${module.name}`}
        data-tip="Export to a file"
        className="max-sm:px-2 pointer-coarse:min-h-10 pointer-coarse:min-w-10"
      >
        <Download className="size-4" /> <span className="hidden sm:inline">Export</span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() => fileInput.current?.click()}
        aria-label={`Import into ${module.name}`}
        data-tip="Import from a file"
        className="max-sm:px-2 pointer-coarse:min-h-10 pointer-coarse:min-w-10"
      >
        <Upload className="size-4" /> <span className="hidden sm:inline">Import</span>
      </Button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void handleImport(file)
          event.target.value = ''
        }}
      />
    </div>
  )
}
