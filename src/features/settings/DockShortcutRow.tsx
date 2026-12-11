import { useEffect, useState } from 'react'
import { Button, KbdCombo, SettingRow, Switch } from '@/design/components'
import { getDockShortcut, saveDockShortcut, type DockShortcut } from '@/core/storage/companionDock'
import { hotkeyFrom } from './hotkey'

/**
 * The shortcut that brings the dock up over whatever is open — the desktop
 * app's, so the row is only there where one listens. Changing it: press
 * the button, then the keys.
 */
export function DockShortcutRow() {
  const [shortcut, setShortcut] = useState<DockShortcut>()
  const [listening, setListening] = useState(false)
  const [note, setNote] = useState<string>()

  useEffect(() => {
    let gone = false
    getDockShortcut()
      .then((found) => !gone && setShortcut(found))
      .catch(() => undefined)
    return () => {
      gone = true
    }
  }, [])

  function save(change: Partial<Pick<DockShortcut, 'on' | 'keys'>>) {
    setNote(undefined)
    saveDockShortcut(change)
      .then(setShortcut)
      .catch(() => setNote('The desktop app didn’t take that — try again in a moment.'))
  }

  // Heard before anything else on the page, so the keys being chosen do nothing else here.
  useEffect(() => {
    if (!listening) return
    const hear = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (event.key === 'Escape') return setListening(false)
      const keys = hotkeyFrom(event)
      if (!keys) return
      setListening(false)
      save({ keys })
    }
    const stop = () => setListening(false)
    window.addEventListener('keydown', hear, true)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', hear, true)
      window.removeEventListener('blur', stop)
    }
  }, [listening])

  if (!shortcut) return null
  const said = note ?? (shortcut.taken ? 'Another app already uses those keys — choose others.' : undefined)
  return (
    <SettingRow
      label="Dock shortcut"
      description={
        <>
          Brings the dock up over whatever is open, ready to jot something down. Press it again, or Esc, to put it away.
          {said && (
            <span role="status" className="mt-0.5 block text-ink-faint">
              {said}
            </span>
          )}
        </>
      }
    >
      <span className="flex items-center gap-3">
        {shortcut.on && (
          <Button size="sm" onClick={() => setListening(!listening)} aria-label={`Change the dock shortcut, now ${shortcut.keys}`}>
            {listening ? 'Press the keys…' : <KbdCombo combo={shortcut.keys.toLowerCase()} />}
          </Button>
        )}
        <Switch checked={shortcut.on} onChange={(on) => save({ on })} label="Dock shortcut" />
      </span>
    </SettingRow>
  )
}
