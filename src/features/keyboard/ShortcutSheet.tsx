import { Fragment, type ReactNode } from 'react'
import { Kbd, KbdCombo, Modal } from '@/design/components'
import { useActiveShortcuts, useShortcut } from '@/design/keyboard'
import { useShortcutSheet } from './shortcutSheetStore'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <span className="min-w-0">{label}</span>
      <span className="flex shrink-0 items-center gap-1.5 text-xs text-ink-faint">{children}</span>
    </li>
  )
}

/** Every key that does something right now, read from the registrations themselves. */
function ShortcutSheet({ wallpaperNote }: { wallpaperNote: boolean }) {
  const groups = useActiveShortcuts()
  return (
    // Focusable so the arrow and page keys scroll it — it is all the dialog holds besides Close.
    <div
      tabIndex={0}
      aria-label="Shortcut list"
      className="-mr-2 max-h-[min(34rem,70vh)] space-y-4 overflow-y-auto pr-2 focus-visible:outline-none"
    >
      <ul>
        <Row label="Close or go back — one step per press">
          <Kbd>Esc</Kbd>
        </Row>
      </ul>
      {groups.map((group) => (
        <section key={group.title}>
          <h3 className="mb-0.5 text-xs font-medium tracking-wide text-ink-soft uppercase">{group.title}</h3>
          <ul className="divide-y divide-line">
            {group.shortcuts.map((shortcut) => (
              <Row key={shortcut.id} label={shortcut.label}>
                {shortcut.keys.map((combo, index) => (
                  <Fragment key={combo}>
                    {index > 0 && 'or'}
                    <KbdCombo combo={combo} />
                  </Fragment>
                ))}
              </Row>
            ))}
          </ul>
        </section>
      ))}
      {wallpaperNote && (
        <p className="text-xs text-ink-faint">
          On the desktop wallpaper the room has the keys whenever the desktop is in front — after minimizing your
          windows or Win+D, or a click on the room — until another window comes to the front.
        </p>
      )}
    </div>
  )
}

/**
 * '?' anywhere opens the sheet; Settings opens it by mouse. Each shell
 * mounts one host. `wallpaperNote` adds the line about the live wallpaper
 * (hub shells — the room can be the desktop).
 */
export function ShortcutSheetHost({ wallpaperNote = false }: { wallpaperNote?: boolean }) {
  const open = useShortcutSheet((state) => state.open)
  const show = useShortcutSheet((state) => state.show)
  const hide = useShortcutSheet((state) => state.hide)
  useShortcut('?', show, { label: 'Keyboard shortcuts' })
  return (
    <Modal open={open} onClose={hide} title="Keyboard shortcuts">
      <ShortcutSheet wallpaperNote={wallpaperNote} />
    </Modal>
  )
}
