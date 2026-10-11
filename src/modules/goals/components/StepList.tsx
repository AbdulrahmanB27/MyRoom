import { ArrowDown, ArrowUp, Check, ChevronRight, ListPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { hasDraft } from '@/core/drafts/draftStore'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Input } from '@/design/components'
import { cn } from '@/design/cn'
import { useGoalsService } from '../hooks/useGoals'
import { asPercent, countSteps, type StepNode } from '../services/steps'
import { confirmAction } from '@/design/dialogs'

const actionClass =
  'flex size-7 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-ink disabled:opacity-30'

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
      <Button type="submit" size="sm" disabled={!title.trim()} className="shrink-0">
        <Plus className="size-4" /> Add
      </Button>
    </form>
  )
}

function StepCheckbox({ node, onToggle }: { node: StepNode; onToggle: () => void }) {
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
      className={cn(
        'flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150',
        node.done
          ? 'border-[color:var(--color-goals)] bg-[color:var(--color-goals)] text-white'
          : 'border-line-strong hover:border-[color:var(--color-goals)]',
      )}
    >
      {node.done ? (
        <Check className="size-3" />
      ) : partial ? (
        <span aria-hidden className="size-2 rounded-full bg-[color:var(--color-goals)]" />
      ) : null}
    </button>
  )
}

function StepRow({ goalId, node, editable, isFirst, isLast, onChanged }: {
  goalId: string
  node: StepNode
  editable: boolean
  isFirst: boolean
  isLast: boolean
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
  const [name, setName, clearName] = useDraftState(renameDraft, step.title)
  // Escape ends the rename, and a blur that might follow must not save what it threw away.
  const cancelled = useRef(false)
  const parent = children.length > 0
  const percent = asPercent(node.progress, node.done)

  function startRename() {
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
    const inside = countSteps(children)
    const yes = await confirmAction({
      title: `Delete "${step.title}"?`,
      message: inside ? `Its ${inside} sub-step${inside === 1 ? '' : 's'} go${inside === 1 ? 'es' : ''} with it.` : undefined,
      confirmLabel: 'Delete',
    })
    if (!yes) return
    await service.deleteMilestone(step.id)
    onChanged()
  }

  return (
    <div className="space-y-1.5">
      <div className="group flex items-center gap-2 rounded-control border border-line bg-surface px-2.5 py-2">
        {parent ? (
          <button
            type="button"
            aria-label={open ? `Hide the sub-steps of ${step.title}` : `Show the sub-steps of ${step.title}`}
            aria-expanded={open}
            data-tip={open ? 'Hide sub-steps' : 'Show sub-steps'}
            data-tip-align="start"
            onClick={() => setOpen((value) => !value)}
            className="-mx-1 flex size-5 shrink-0 items-center justify-center rounded text-ink-soft/70 hover:text-ink"
          >
            <ChevronRight className={cn('size-3.5 transition-transform duration-150', open && 'rotate-90')} />
          </button>
        ) : (
          <span aria-hidden className="-mx-1 size-5 shrink-0" />
        )}
        <StepCheckbox
          node={node}
          onToggle={async () => {
            await service.toggleMilestone(step.id)
            onChanged()
          }}
        />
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
            className="h-7 min-w-0 flex-1 px-2 py-0"
          />
        ) : (
          <span className={cn('min-w-0 flex-1 truncate text-sm', node.done && 'text-ink-soft line-through')}>
            {step.title}
          </span>
        )}
        {parent && !node.done && (
          <span className="shrink-0 text-xs text-ink-soft tabular-nums" aria-label={`${percent}% done`}>
            {percent}%
          </span>
        )}
        {editable && !renaming && (
          <span className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              aria-label={`Add a sub-step to ${step.title}`}
              aria-expanded={adding}
              data-tip={adding ? 'Close the sub-step field' : 'Break it down: add a sub-step'}
              data-tip-align="end"
              onClick={() => {
                setAdding(!adding)
                setFocusAdding(!adding)
                setOpen(true)
              }}
              className={cn(actionClass, adding && 'text-ink')}
            >
              <ListPlus className="size-3.5" />
            </button>
            {/* The rest stay quiet until the row is pointed at or focused; breaking a step down stays in view. */}
            <span className="flex items-center gap-0.5 opacity-40 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
              <button
                type="button"
                aria-label={`Rename ${step.title}`}
                data-tip="Rename"
                data-tip-align="end"
                onClick={startRename}
                className={actionClass}
              >
                <Pencil className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Move ${step.title} up`}
                data-tip="Move up"
                data-tip-align="end"
                disabled={isFirst}
                onClick={async () => {
                  await service.moveMilestone(step.id, 'up')
                  onChanged()
                }}
                className={actionClass}
              >
                <ArrowUp className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Move ${step.title} down`}
                data-tip="Move down"
                data-tip-align="end"
                disabled={isLast}
                onClick={async () => {
                  await service.moveMilestone(step.id, 'down')
                  onChanged()
                }}
                className={actionClass}
              >
                <ArrowDown className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${step.title}`}
                data-tip={parent ? 'Delete it and its sub-steps' : 'Delete'}
                data-tip-align="end"
                onClick={() => void remove()}
                className={cn(actionClass, 'hover:text-[color:var(--color-quotes)]')}
              >
                <Trash2 className="size-3.5" />
              </button>
            </span>
          </span>
        )}
      </div>
      {((open && parent) || (editable && adding)) && (
        <Nested>
          {open && (
            <StepRows goalId={goalId} nodes={children} editable={editable} onChanged={onChanged} />
          )}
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

/** Sub-steps hang off a guide line, indented under their step. */
function Nested({ children }: { children: ReactNode }) {
  return <div className="ml-4 space-y-1.5 border-l border-line pl-3">{children}</div>
}

function StepRows({ goalId, nodes, editable, onChanged }: {
  goalId: string
  nodes: StepNode[]
  editable: boolean
  onChanged: () => void
}) {
  return (
    <>
      {nodes.map((node, index) => (
        <StepRow
          key={node.step.id}
          goalId={goalId}
          node={node}
          editable={editable}
          isFirst={index === 0}
          isLast={index === nodes.length - 1}
          onChanged={onChanged}
        />
      ))}
    </>
  )
}

/**
 * A goal's roadmap: ordered steps, each breakable into sub-steps as far as
 * the goal needs. Check them off anywhere; in editable mode add, break
 * down, rename, reorder and remove them.
 */
export function StepList({ goalId, steps, editable = false, onChanged }: {
  goalId: string
  steps: StepNode[]
  editable?: boolean
  onChanged: () => void
}) {
  const service = useGoalsService()
  return (
    <div className="space-y-1.5">
      <StepRows goalId={goalId} nodes={steps} editable={editable} onChanged={onChanged} />
      {steps.length === 0 && !editable && (
        <p className="text-sm text-ink-soft/80">No roadmap yet — open the goal to add steps.</p>
      )}
      {editable && (
        <div className="pt-1">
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
