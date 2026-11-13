import { Check, ChevronRight, Ellipsis, ListPlus, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { hasDraft } from '@/core/drafts/draftStore'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, IconButton, Input, ReorderGrip, type ReorderItemProps } from '@/design/components'
import { cn } from '@/design/cn'
import { useDragReorder } from '@/design/useDragReorder'
import { useGoalsService } from '../hooks/useGoals'
import { asPercent, countSteps, type StepNode } from '../services/steps'
import { confirmAction } from '@/design/dialogs'

/**
 * A row's first line is as tall as its actions (IconButton sm: 32px, 40 on a
 * touch screen): the chevron, the checkbox and the title's first line all
 * centre on it, however many lines the title wraps to below.
 */
const lineBox = 'size-8 pointer-coarse:size-10'

/**
 * Where nothing can hover (a phone), a step's three actions would drop onto
 * a line of their own under every step. There a row shows one "⋯" instead,
 * which opens the actions in words under its title.
 */
const hoverOnly = '[@media(hover:none)]:hidden'
const touchOnly = 'hidden [@media(hover:none)]:contents'

/** Escape inside a step's own field closes that field, not the view around it. */
function closeOnEscape(event: KeyboardEvent, close: () => void) {
  if (event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  close()
}

/** Type a step's title, Enter adds it and stays for the next — breaking a goal down is a burst of them. */
function AddStepField({ draftKey, placeholder, label, onAdd, onClose, autoFocus }: {
  /** Where a title typed and not added yet is kept (core/drafts). */
  draftKey: string
  placeholder: string
  label: string
  onAdd: (title: string) => Promise<void>
  onClose?: () => void
  autoFocus?: boolean
}) {
  const [title, setTitle] = useDraftState(draftKey, '')
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!title.trim()) return
        // Cleared at once: the next title is often typed before this one is stored.
        setTitle('')
        await onAdd(title).catch(() => setTitle((current) => (current.trim() ? current : title)))
      }}
    >
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={onClose ? (event) => closeOnEscape(event, onClose) : undefined}
        placeholder={placeholder}
        aria-label={label}
        autoFocus={autoFocus}
        className="min-w-0 flex-1"
      />
      {/* The word goes on a phone: the field (often indented) keeps the width for the step being typed. */}
      <Button type="submit" size="sm" disabled={!title.trim()} aria-label="Add" className="shrink-0 max-sm:p-2.5">
        <Plus className="size-4" /> <span className="max-sm:hidden">Add</span>
      </Button>
      {/* A pointer closes it from the step's own toggle or with Escape; a finger needs a way out here. */}
      {onClose && (
        <span className={touchOnly}>
          <IconButton size="sm" label="Close" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </span>
      )}
    </form>
  )
}

/** A 20px circle in a hit area the size of the row's first line — 40px on a touch screen. */
export function StepCheckbox({ node, onToggle }: { node: StepNode; onToggle: () => void }) {
  const parent = node.children.length > 0
  const partial = !node.done && node.progress > 0
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={node.done ? true : partial ? 'mixed' : false}
      aria-label={node.step.title}
      // A step with sub-steps ticks them all: worth saying before it happens.
      data-tip={parent ? (node.done ? 'Reopen it and its sub-steps' : 'Tick it off with all its sub-steps') : undefined}
      data-tip-align="start"
      onClick={onToggle}
      className={cn('group/check flex shrink-0 items-center justify-center rounded-full', lineBox)}
    >
      <span
        aria-hidden
        className={cn(
          'flex size-5 items-center justify-center rounded-full border-2 transition-colors duration-150',
          node.done
            ? // text-surface: the check stays legible on the lighter dark-theme lavender (white is 2.7:1 there).
              'border-[color:var(--color-goals)] bg-[color:var(--color-goals)] text-surface'
            : 'border-line-strong group-hover/check:border-[color:var(--color-goals)]',
        )}
      >
        {node.done ? (
          <Check className="size-3" strokeWidth={3} />
        ) : partial ? (
          <span className="size-2 rounded-full bg-[color:var(--color-goals)]" />
        ) : null}
      </span>
    </button>
  )
}

function StepRow({ goalId, node, editable, chevrons, item, grip, onChanged }: {
  goalId: string
  node: StepNode
  editable: boolean
  /** Whether this list keeps a column for chevrons (some sibling has sub-steps), so titles line up. */
  chevrons: boolean
  /** Its part in its siblings' drag (useDragReorder's itemProps) — the step and its sub-steps move together. */
  item: ReorderItemProps
  grip?: ReactNode
  onChanged: () => void
}) {
  const service = useGoalsService()
  const [open, setOpen] = useState(true)
  const { step, children } = node
  const subStepDraft = `goals.step.${goalId}.${step.id}`
  const renameDraft = `goals.step-title.${step.id}`
  // Half-typed last time, a field reopens (in the editor) — without taking the focus.
  const [adding, setAdding] = useState(() => editable && hasDraft(subStepDraft))
  const [focusAdding, setFocusAdding] = useState(false)
  const [renaming, setRenaming] = useState(() => editable && hasDraft(renameDraft))
  const [focusRenaming, setFocusRenaming] = useState(false)
  // On a touch screen: the actions opened under the title by the row's "⋯".
  const [menu, setMenu] = useState(false)
  const [name, setName, clearName] = useDraftState(renameDraft, step.title)
  // Escape ends the rename, and a blur that might follow must not save what it threw away.
  const cancelled = useRef(false)
  const parent = children.length > 0
  const percent = asPercent(node.progress, node.done)
  const showPercent = parent && !node.done
  const showActions = editable && !renaming

  function toggleAdding() {
    setAdding(!adding)
    setFocusAdding(!adding)
    setOpen(true)
  }

  function startRename() {
    setMenu(false)
    cancelled.current = false
    setName(step.title)
    setRenaming(true)
    setFocusRenaming(true)
  }

  function cancelRename() {
    cancelled.current = true
    clearName()
    setRenaming(false)
  }

  async function rename() {
    if (cancelled.current) return
    setRenaming(false)
    const title = name.trim()
    clearName()
    if (title && title !== step.title) {
      await service.updateMilestone(step.id, { title })
      onChanged()
    }
  }

  async function remove() {
    setMenu(false)
    const inside = countSteps(children)
    const yes = await confirmAction({
      title: `Delete "${step.title}"?`,
      message: inside ? `Its ${inside} sub-step${inside === 1 ? '' : 's'} go${inside === 1 ? 'es' : ''} with it.` : undefined,
      confirmLabel: 'Delete',
      tone: 'danger',
    })
    if (!yes) return
    await service.deleteMilestone(step.id)
    onChanged()
  }

  return (
    <div {...item} className="space-y-0.5 rounded-control data-dragging:bg-surface">
      {/* A calm list row, not a box: a well only under the pointer or the focus; nesting is the guide line's. */}
      <div className="group flex items-start gap-1 rounded-control px-1.5 py-1 transition-colors duration-150 focus-within:bg-surface-2/60 hover:bg-surface-2/60">
        {grip}
        {parent ? (
          <button
            type="button"
            aria-label={open ? `Hide the sub-steps of ${step.title}` : `Show the sub-steps of ${step.title}`}
            aria-expanded={open}
            data-tip={open ? 'Hide sub-steps' : 'Show sub-steps'}
            data-tip-align="start"
            onClick={() => setOpen((value) => !value)}
            className={cn(
              'flex shrink-0 items-center justify-center rounded-control text-ink-soft transition-colors duration-150 hover:text-ink',
              lineBox,
            )}
          >
            <ChevronRight className={cn('size-4 transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-90')} />
          </button>
        ) : (
          chevrons && <span aria-hidden className={cn('shrink-0', lineBox)} />
        )}
        <StepCheckbox
          node={node}
          onToggle={async () => {
            await service.toggleMilestone(step.id)
            onChanged()
          }}
        />
        {/* Title and actions share a wrapping line: on a narrow screen the actions drop under the title rather than squeeze it.
            A percentage alone (Roadmaps), or the touch screen's "⋯", is narrow enough to stay beside the title's first line. */}
        <div className={cn('flex min-w-0 flex-1 items-start justify-end gap-x-2', showActions && 'flex-wrap')}>
          {renaming ? (
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void rename()
                }
                closeOnEscape(event, cancelRename)
              }}
              onBlur={() => void rename()}
              aria-label="Step title"
              autoFocus={focusRenaming}
              // The field is 38px: drawn over the first line's 32 (40 on touch) without moving the rows below.
              className="-my-[3px] min-w-0 flex-[1_1_11rem] pointer-coarse:my-px [@media(hover:none)]:basis-0"
            />
          ) : (
            // Wraps whole, never clipped: a step is often a sentence, and a phone must read all of it.
            <span
              className={cn(
                'min-w-0 flex-[1_1_11rem] py-1.5 text-sm [overflow-wrap:anywhere] pointer-coarse:py-2.5',
                '[@media(hover:none)]:basis-0',
                node.done && 'text-ink-soft line-through',
              )}
            >
              {step.title}
            </span>
          )}
          {(showPercent || showActions) && (
            <span className="flex h-8 shrink-0 items-center gap-0.5 pointer-coarse:h-10">
              {showActions && (
                // Out of sight until the row is pointed at or focused — only where there is a pointer to point (the
                // checkbox and title stay, so a long roadmap reads as a list). On a touch screen they show at full strength.
                <span
                  className={cn(
                    'flex items-center gap-0.5 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100',
                    'motion-reduce:transition-none',
                    !adding && '[@media(hover:hover)]:opacity-0',
                    hoverOnly,
                  )}
                >
                  <IconButton
                    size="sm"
                    active={adding}
                    label={adding ? 'Close the sub-step field' : 'Break it down: add a sub-step'}
                    aria-label={`Add a sub-step to ${step.title}`}
                    aria-expanded={adding}
                    tipAlign="end"
                    onClick={toggleAdding}
                  >
                    <ListPlus className="size-4" />
                  </IconButton>
                  <IconButton size="sm" label="Rename" aria-label={`Rename ${step.title}`} tipAlign="end" onClick={startRename}>
                    <Pencil className="size-4" />
                  </IconButton>
                  <IconButton
                    size="sm"
                    tone="danger"
                    label={parent ? 'Delete it and its sub-steps' : 'Delete'}
                    aria-label={`Delete ${step.title}`}
                    tipAlign="end"
                    onClick={() => void remove()}
                  >
                    <Trash2 className="size-4" />
                  </IconButton>
                </span>
              )}
              {showActions && (
                <span className={touchOnly}>
                  <IconButton
                    size="sm"
                    active={menu}
                    label={menu ? 'Hide its actions' : 'Break down, rename or delete'}
                    aria-label={`Actions for ${step.title}`}
                    aria-expanded={menu}
                    onClick={() => setMenu(!menu)}
                  >
                    <Ellipsis className="size-4" />
                  </IconButton>
                </span>
              )}
              {/* Last, so it keeps the right edge whether the actions show or not. */}
              {showPercent && (
                <span className="px-1 text-xs text-ink-faint tabular-nums" aria-label={`${percent}% done`}>
                  {percent}%
                </span>
              )}
            </span>
          )}
          {showActions && menu && (
            // Under the title, in words: a finger reads a label faster than it guesses an icon. Nudged left by the
            // buttons' own padding, so their icons line up with the title (a margin would be undone by justify-end).
            <span className="relative -left-3 flex basis-full flex-col items-start pb-1">
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={adding}
                className="pointer-coarse:py-2.5"
                onClick={() => {
                  setMenu(false)
                  toggleAdding()
                }}
              >
                <ListPlus className="size-4" /> {adding ? 'Close sub-step field' : 'Break down'}
              </Button>
              <Button size="sm" variant="ghost" className="pointer-coarse:py-2.5" onClick={startRename}>
                <Pencil className="size-4" /> Rename
              </Button>
              <Button size="sm" variant="ghost" className="pointer-coarse:py-2.5" onClick={() => void remove()}>
                <span className="flex items-center gap-2 text-danger">
                  <Trash2 className="size-4" /> Delete
                </span>
              </Button>
            </span>
          )}
        </div>
      </div>
      {((open && parent) || (editable && adding)) && (
        <Nested>
          {open && <StepRows goalId={goalId} nodes={children} editable={editable} onChanged={onChanged} />}
          {editable && adding && (
            <AddStepField
              draftKey={subStepDraft}
              placeholder={`A step towards “${step.title}”`}
              label={`New sub-step of ${step.title}`}
              autoFocus={focusAdding}
              onClose={() => setAdding(false)}
              onAdd={async (title) => {
                await service.addMilestone(goalId, title, '', step.id)
                onChanged()
              }}
            />
          )}
        </Nested>
      )}
    </div>
  )
}

/**
 * Sub-steps hang off a guide line from under their step's chevron, indented
 * by exactly the chevron column (lineBox and its gap: 36px, 44 on a touch
 * screen), so their checkboxes line up under their step's — never left of it.
 */
function Nested({ children }: { children: ReactNode }) {
  return (
    <div className="ml-5.5 space-y-0.5 border-l border-line pl-3.25 pointer-coarse:ml-6.5 pointer-coarse:pl-4.25">
      {children}
    </div>
  )
}

/** One list of sibling steps; in the editor, dragged into order among themselves (a step never changes level). */
function StepRows({ goalId, nodes, editable, onChanged }: {
  goalId: string
  nodes: StepNode[]
  editable: boolean
  onChanged: () => void
}) {
  const service = useGoalsService()
  const byId = new Map(nodes.map((node) => [node.step.id, node]))
  const chevrons = nodes.some((node) => node.children.length > 0)
  const { order, itemProps, handleProps } = useDragReorder({
    ids: nodes.map((node) => node.step.id),
    disabled: !editable,
    onReorder: async (ids) => {
      await service.reorderMilestones(ids)
      onChanged()
    },
  })
  return (
    <>
      {order.map((id) => {
        const node = byId.get(id)
        if (!node) return null
        return (
          <StepRow
            key={id}
            goalId={goalId}
            node={node}
            editable={editable}
            chevrons={chevrons}
            item={itemProps(id)}
            grip={
              editable ? (
                <ReorderGrip name={node.step.title} className="h-8 w-4 pointer-coarse:h-10" {...handleProps(id)} />
              ) : undefined
            }
            onChanged={onChanged}
          />
        )
      })}
    </>
  )
}

/**
 * A goal's roadmap: ordered steps, each breakable into sub-steps as far as
 * the goal needs. Check them off anywhere; in editable mode add, break
 * down, rename, drag into order and remove them.
 */
export function StepList({ goalId, steps, editable = false, onChanged }: {
  goalId: string
  steps: StepNode[]
  editable?: boolean
  onChanged: () => void
}) {
  const service = useGoalsService()
  return (
    <div className="space-y-0.5">
      <StepRows goalId={goalId} nodes={steps} editable={editable} onChanged={onChanged} />
      {editable && (
        <div className="pt-2">
          <AddStepField
            draftKey={`goals.step.${goalId}`}
            placeholder={steps.length ? 'Add a step' : 'Add the first step'}
            label="New step"
            onAdd={async (title) => {
              await service.addMilestone(goalId, title)
              onChanged()
            }}
          />
        </div>
      )}
    </div>
  )
}
