import { FileArchive, Image as ImageIcon } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { importWallpaper, setLiveWallpaperEnabled, useLiveWallpaper } from '@/core/desktop/liveWallpaper'
import { Button, SettingRow } from '@/design/components'
import { showNotice } from '@/design/dialogs'

export function LiveWallpaperRow() {
  const current = useLiveWallpaper()
  const picker = useRef<HTMLInputElement>(null)
  const saving = useRef(false)
  const [busy, setBusy] = useState(false)

  async function change(action: () => Promise<void>) {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    try {
      await action()
    } catch (error) {
      await showNotice('Live wallpaper could not be updated', error instanceof Error ? error.message : undefined)
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) void change(() => importWallpaper(file))
  }

  if (!current) return null
  const description = current.wallpaper
    ? current.wallpaper.name + (current.enabled ? ' is showing on your desktop.' : ' is installed on this PC.')
    : 'Install a Chaos Tracker ZIP to show it on your desktop.'

  return (
    <SettingRow label="Live wallpaper" description={description}>
      <span className="flex flex-wrap gap-2 sm:justify-end" aria-busy={busy}>
        <input type="file" ref={picker} accept=".zip,application/zip" hidden onChange={chooseFile} />
        <Button size="sm" disabled={busy} onClick={() => picker.current?.click()}>
          <FileArchive className="size-4" aria-hidden /> {busy ? 'Updating…' : current.wallpaper ? 'Replace ZIP' : 'Choose ZIP'}
        </Button>
        {current.wallpaper && (
          <Button size="sm" disabled={busy} onClick={() => void change(() => setLiveWallpaperEnabled(!current.enabled))}>
            <ImageIcon className="size-4" aria-hidden /> {current.enabled ? 'Use Room' : 'Use live wallpaper'}
          </Button>
        )}
      </span>
    </SettingRow>
  )
}
