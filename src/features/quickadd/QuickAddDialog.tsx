import { Check, Plus } from 'lucide-react'
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useModules } from '@/core/registry/useModules'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Input, Kbd, Modal } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria, isMac, useShortcuts } from '@/design/keyboard'
import { rovingNext } from '@/design/roving'
import { showToast } from '@/design/toasts'
import type { ModuleManifest } from '@/core/types'
import { QUICK_ADD_DRAFT, useQuickAdd } from './quickAddStore'

/**
 * Alt+1…9 picks a module while typing. On a Mac, Option with a digit types a
 * symbol ('¡'), and the keyboard layer matches what was typed — so not there;
 * nor on a touch screen, where the digits in the chips would only be clutter.
 */
function offersAltDigits(): boolean {
  return !isMac && !window.matchMedia('(pointer: coarse)').matches
}

/** The chosen module's chip: its accent mixed into the paper, ringed in it — legible in both themes. */
function selectedChip(accent: string): CSSProperties {
  return {
    borderColor: accent,
    backgroundColor: `color-mix(in oklab, ${accent} 14%, var(--color-surface))`,
  }
}

/** The module whose page is showing: /simple/tasks/today → Tasks, /room/ideas → Ideas; none on Home or Settings. */
function moduleOnPage(pathname: string, targets: ModuleManifest[]): ModuleManifest | undefined {
  const section = pathname.split('/')[2]
  return section ? targets.find((module) => module.basePath === section) : undefined
}

/**
 * Global quick add: one line of text into any module that declares the
 * capability. Hub-only — standalone modules have their own capture bars.
 */
export function QuickAddDialog({ open, onClose, onAdded, preferredTarget }: {
  preferredTarget?: string
  open: boolean
  onClose: () => void
  onAdded: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} title="Quick add">
      {/* Mounted on each open, so it starts on the module of the page it opened over. */}
      <QuickAddForm preferredTarget={preferredTarget} onClose={onClose} onAdded={onAdded} />
    </Modal>
  )
}

/** The dialog's inside, for a place that is a dialog already: the dock over your windows (DockShell). */
export function QuickAddForm({ onClose, onAdded, preferredTarget }: { preferredTarget?: string; onClose: () => void; onAdded: () => void }) {
  const storage = useStorage()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const modules = useModules()
  const targets = useMemo(
    () => modules.filter((module) => module.capabilities?.quickAdd && !hidden.includes(module.id)),
    [hidden, modules],
  )
  // On a module's page, that module: N on Tasks adds a task. Elsewhere, the one picked last.
  const [targetId, setTargetId] = useState(
    () => moduleOnPage(pathname, targets)?.id ?? targets.find((module) => module.id === preferredTarget)?.id ?? useQuickAdd.getState().lastTarget,
  )
  // Typed and not added yet: kept if the dialog closes.
  const [text, setText, clearText] = useDraftState(QUICK_ADD_DRAFT, '')
  const [flash, setFlash] = useState(false)
  const [altDigits] = useState(offersAltDigits)
  const chipRefs = useRef<Array<HTMLButtonElement | null>>([])
  const target = targets.find((module) => module.id === targetId) ?? targets[0]
  const targetIndex = target ? targets.indexOf(target) : -1

  function choose(module: ModuleManifest) {
    setTargetId(module.id)
    useQuickAdd.getState().rememberTarget(module.id)
  }

  useShortcuts(
    altDigits
      ? targets.slice(0, 9).map((module, index) => ({
          combo: `alt+${index + 1}`,
          label: `Add to ${module.name}`,
          group: 'Quick add',
          // Registered by the open dialog itself, so they work while it owns the keyboard — and in the field.
          allowInInputs: true,
          handler: () => choose(module),
        }))
      : [],
  )

  // The chips are one choice: a single Tab stop, the arrow keys move and pick.
  function onChipKeyDown(event: KeyboardEvent) {
    const next = rovingNext(event.key, targetIndex, targets.length)
    if (next === undefined) return
    event.preventDefault()
    choose(targets[next])
    chipRefs.current[next]?.focus()
  }

  async function add() {
    const line = text.trim()
    if (!line || !target) return
    clearText()
    try {
      await target.capabilities!.quickAdd!.add(storage, line)
    } catch (error) {
      // The module said why (Calendar: "Nov 31 isn't a day"): the line comes back to fix, with the reason.
      setText((current) => (current.trim() ? current : text))
      showToast({ message: `Couldn't add it: ${error instanceof Error ? error.message : String(error)}` })
      return
    }
    setFlash(true)
    setTimeout(() => setFlash(false), 1200)
    onAdded()
    // '/simple' or '/room': the module opens in the shell this was added from.
    const shell = pathname.split('/')[1]
    showToast({
      message: `Added to ${target.name}`,
      action: {
        label: 'Open',
        run: () => {
          onClose()
          navigate(`/${shell}/${target.basePath}`)
        },
      },
    })
  }

  return (
    <div className="space-y-4">
      <div
        role="radiogroup"
        aria-label="Add to"
        className="flex flex-wrap gap-1.5 pointer-coarse:gap-2"
        onKeyDown={onChipKeyDown}
      >
        {targets.map((module, index) => {
          const selected = module.id === target?.id
          return (
            <button
              key={module.id}
              ref={(element) => {
                chipRefs.current[index] = element
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              aria-keyshortcuts={altDigits && index < 9 ? comboAria(`alt+${index + 1}`) : undefined}
              onClick={() => choose(module)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border py-1.5 pr-1.5 pl-3 text-xs font-medium transition-colors duration-150',
                'pointer-coarse:min-h-11',
                // Drawn in the module's own accent, so a glance says where the line goes.
                selected ? 'text-ink' : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
                !(altDigits && index < 9) && 'pr-3',
              )}
              style={selected ? selectedChip(module.accentColor) : undefined}
            >
              <module.icon className="size-3.5" style={{ color: module.accentColor }} />
              {module.name}
              {altDigits && index < 9 && (
                <span aria-hidden="true" className="contents">
                  <Kbd>{index + 1}</Kbd>
                </span>
              )}
            </button>
          )
        })}
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void add()
        }}
      >
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={target?.capabilities?.quickAdd?.placeholder ?? 'Capture…'}
          aria-label={target ? `Add to ${target.name}` : 'Quick add text'}
          autoFocus
        />
        <Button type="submit" variant="primary" disabled={!flash && !text.trim()} done={flash} className="shrink-0">
          {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
          {flash ? 'Added' : 'Add'}
        </Button>
      </form>
      <p className="text-xs text-ink-faint">
        One line is enough — add the details later in the module.
        {altDigits && targets.length > 1 && (
          <>
            {' '}
            Hold <Kbd>Alt</Kbd> and press a number to pick where it goes.
          </>
        )}
      </p>
    </div>
  )
}
