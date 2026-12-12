import { useEffect, useState } from 'react'
import { Button, KbdCombo, SettingRow, Switch } from '@/design/components'
import { getDockShortcut, saveDockShortcut, type DockShortcut } from '@/core/storage/companionDock'
import { hearHotkey } from './hotkey'

/**
 * The shortcut that brings the dock up over whatever is open — the desktop
 * app's, so the row is only there where one listens. Changing it: press
 * the button, then the keys. Keys Windows or the apps already use are
 * refused there and then, with the reason, and it goes on listening; keys
 * another app has registered are refused by the desktop app, which keeps
 * the ones before.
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
      .then((answer) => {
        setShortcut(answer)
        if (answer.refused) setNote(`${answer.refused} is already another app’s — choose others.`)
      })
      .catch(() => setNote('The desktop app didn’t take that — try again in a moment.'))
  }

  // Heard before anything else on the page, so the keys being chosen do nothing else here.
  useEffect(() => {
    if (!listening) return
    const hear = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (event.key === 'Escape') {
        setNote(undefined)
        return setListening(false)
      }
      const heard = hearHotkey(event)
      if (!heard) return
      if ('refused' in heard) return setNote(heard.refused)
      setListening(false)
      save({ keys: heard.keys })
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
          <Button
            size="sm"
            onClick={() => {
              setNote(undefined)
              setListening(!listening)
            }}
            aria-label={`Change the dock shortcut, now ${shortcut.keys}`}
          >
            {listening ? 'Press the keys…' : <KbdCombo combo={shortcut.keys.toLowerCase()} />}
          </Button>
        )}
        <Switch checked={shortcut.on} onChange={(on) => save({ on })} label="Dock shortcut" />
      </span>
    </SettingRow>
  )
}
