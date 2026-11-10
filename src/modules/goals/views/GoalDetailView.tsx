import { Archive, ArchiveRestore, Check, ChevronRight, CircleCheck, RotateCcw, Trash2 } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { formatDate } from '@/core/utils/formatDate'
import { useDraftedForm } from '@/core/drafts/useDraft'
import {
  Button,
  DateField,
  DetailToolbar,
  DraftNotice,
  IconButton,
  LoadingState,
  Panel,
  ProgressBar,
  SectionHeader,
  Select,
  TitleField,
} from '@/design/components'
import { cn } from '@/design/cn'
import { fieldFocus } from '@/design/components/field'
import { useUnsavedEscape } from '@/design/keyboard'
import { showToast } from '@/design/toasts'
import { StepList } from '../components/StepList'
import { deleteGoalAsked, goalsChanged, quoteTitle, useGoalsRevision, useGoalsService } from '../hooks/useGoals'
import type { GoalWidgetMode } from '../schema'

interface Draft {
  title: string
  vision: string
  targetDate: string
  priority: number
  widgetMode: GoalWidgetMode
}

// Engines without `field-sizing: content` (Firefox) grow the vision by hand, as TitleField does.
const sizesItself = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content')

/** The vision, edited where it reads: centred italic under the title, no box until pointed at, as tall as its text. */
function VisionField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const field = ref.current
    if (sizesItself || !field) return
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="The picture of done, in a sentence or two"
      aria-label="Goal vision — why it matters"
      className={cn(
        // Bleeds 8px past its column each side, like TitleField, so the text keeps the column's width.
        '-mx-2 block w-[calc(100%+1rem)] resize-none overflow-hidden rounded-control border border-transparent bg-transparent',
        'px-2 py-1 text-center text-base text-ink-soft italic field-sizing-content placeholder:text-ink-faint',
        'transition-[border-color,box-shadow] duration-150 hover:border-line',
        fieldFocus,
      )}
    />
  )
}

/** A small label over a compact field in the poster's settings row. */
function PosterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="text-left">
      <span className="mb-1 block text-xs font-medium text-ink-soft">{label}</span>
      {children}
    </div>
  )
}

/** The goal poster, which is also its editor: motivational up top, the roadmap below. */
export function GoalDetailView() {
  const { goalId = '' } = useParams()
  const navigate = useNavigate()
  const base = useModuleBasePath('goals')
  const service = useGoalsService()
  const revision = useGoalsRevision()

  // undefined = loading, null = not found. A refresh keeps the page mounted (focus stays put on Ctrl+S).
  const detail = useAsyncValue(
    () => service.getGoalDetail(goalId).then((found) => found ?? null),
    [service, goalId, revision],
    { keepPrevious: true },
  )

  // The stored goal in the form's shape; unsaved edits stay a draft if you leave.
  const loaded = detail?.goal
  const stored = useMemo<Draft | null>(
    () =>
      loaded
        ? {
            title: loaded.title,
            vision: loaded.vision,
            targetDate: loaded.targetDate ?? '',
            priority: loaded.priority,
            widgetMode: loaded.widgetMode,
          }
        : null,
    [loaded],
  )
  const { draft, setDraft, dirty, restored, discard, save: saveDraft } = useDraftedForm('goals.goal', loaded?.id, stored)
  const [saved, setSaved] = useState(false)
  const edit = (patch: Partial<Draft>) => draft && setDraft({ ...draft, ...patch })
  // A goal needs its title: until it has one, the edit waits as a draft.
  const savable = dirty && Boolean(draft?.title.trim())

  async function save() {
    if (!loaded || !savable) return
    await saveDraft((value) => service.updateGoal(loaded.id, { ...value, targetDate: value.targetDate || undefined }))
    goalsChanged()
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  // Esc goes back to the list like the Goals button does — an unsaved edit stays as a draft; Ctrl+S saves.
  useUnsavedEscape({ dirty, kept: true, onLeave: () => navigate(base), onSave: () => void save() })

  // Loading — and for the moment between the record arriving and its form filling in.
  if (detail === undefined || (detail && !draft)) return <LoadingState />
  if (detail === null || !draft) {
    return (
      <div className="py-10 text-center text-sm text-ink-soft">
        This goal no longer exists.{' '}
        <Link to={base} className="underline underline-offset-4">
          Back to Goals
        </Link>
      </div>
    )
  }

  const { goal, steps, percent, stepCount, nextMilestone } = detail
  const reached = goal.status === 'completed'

  async function setStatus(status: 'active' | 'completed') {
    await service.setGoalStatus(goal.id, status)
    goalsChanged()
  }

  // Off the lists: back to them, with a moment to take it back.
  async function archive() {
    await service.archiveGoal(goal.id)
    goalsChanged()
    navigate(base)
    showToast({
      message: `Archived ${quoteTitle(goal.title)}`,
      action: { label: 'Undo', run: () => service.restoreGoal(goal.id).then(goalsChanged) },
    })
  }

  // Gone for good, asked once; the page goes back to the list it came from.
  async function remove() {
    if (!(await deleteGoalAsked(service, goal, stepCount))) return
    navigate(base)
    showToast({ message: `Deleted ${quoteTitle(goal.title)}` })
  }

  // Secondary actions show icons only on a phone; Save stays labelled.
  const actions = (
    <>
      {reached ? (
        <Button size="sm" aria-label="Reactivate" data-tip="Make it active again" onClick={() => void setStatus('active')}>
          <RotateCcw className="size-4" /> <span className="hidden sm:inline">Reactivate</span>
        </Button>
      ) : (
        <Button size="sm" aria-label="Mark completed" data-tip="Reached it: onto Completed" onClick={() => void setStatus('completed')}>
          <CircleCheck className="size-4" /> <span className="hidden sm:inline">Mark completed</span>
        </Button>
      )}
      {goal.archived ? (
        <Button
          size="sm"
          variant="ghost"
          aria-label="Restore"
          data-tip="Back onto the lists"
          data-tip-align="end"
          onClick={async () => {
            await service.restoreGoal(goal.id)
            goalsChanged()
          }}
        >
          <ArchiveRestore className="size-4" /> <span className="hidden sm:inline">Restore</span>
        </Button>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          aria-label="Archive"
          data-tip="Off the lists, never deleted — Archived has it if you want it back"
          data-tip-align="end"
          onClick={() => void archive()}
        >
          <Archive className="size-4" /> <span className="hidden sm:inline">Archive</span>
        </Button>
      )}
      <IconButton tone="danger" label="Delete goal" tipAlign="end" onClick={() => void remove()}>
        <Trash2 className="size-4" />
      </IconButton>
    </>
  )

  return (
    <div className="space-y-6">
      <DetailToolbar
        backTo={base}
        backLabel="Goals"
        actions={actions}
        notice={<DraftNotice show={dirty} restored={restored} onDiscard={discard} />}
        primary={
          <Button variant="primary" size="sm" disabled={!saved && !savable} done={saved} onClick={() => void save()}>
            {saved && <Check className="size-4" />}
            {saved ? 'Saved' : 'Save'}
          </Button>
        }
      />

      {/* The poster: the goal as it hangs on the wall, edited in place. */}
      <Panel className="space-y-4 px-5 py-8 text-center sm:px-8">
        <div className="mx-auto max-w-2xl space-y-2">
          <TitleField
            size="xl"
            align="center"
            value={draft.title}
            onChange={(event) => edit({ title: event.target.value })}
            onEnter={() => void save()}
            placeholder="Name the goal"
            aria-label="Goal title"
          />
          <div className="mx-auto max-w-xl">
            <VisionField value={draft.vision} onChange={(vision) => edit({ vision })} />
          </div>
        </div>
        {(stepCount > 0 || reached) && (
          <div className="mx-auto max-w-md space-y-2">
            <ProgressBar value={reached ? 100 : percent} max={100} accent="var(--color-goals)" label="Goal progress" />
            <p className="text-xs text-ink-soft tabular-nums">
              {reached ? (
                <span className="font-semibold text-ink">Completed{goal.completedAt && ` ${formatDate(goal.completedAt)}`}</span>
              ) : (
                <span className="font-semibold text-ink">{percent}%</span>
              )}
              {stepCount > 0 && ` · ${stepCount} step${stepCount === 1 ? '' : 's'}`}
            </p>
          </div>
        )}
        {!reached && nextMilestone && (
          <p className="mx-auto flex max-w-xl items-start justify-center gap-1 text-sm font-medium">
            <ChevronRight className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--color-goals)' }} />
            <span>Next: {nextMilestone.title}</span>
          </p>
        )}
        <div className="mx-auto flex max-w-xl flex-wrap items-end justify-center gap-3 border-t border-line pt-5">
          <PosterField label="Target date">
            <DateField
              value={draft.targetDate}
              onChange={(targetDate) => edit({ targetDate })}
              clearable
              placeholder="No date"
              accent="var(--color-goals)"
              aria-label="Target date"
              className="w-44"
            />
          </PosterField>
          <PosterField label="Priority">
            <Select value={draft.priority} onChange={(event) => edit({ priority: Number(event.target.value) })} aria-label="Priority">
              <option value={1}>1 · Front of mind</option>
              <option value={2}>2 · High</option>
              <option value={3}>3 · Normal</option>
              <option value={4}>4 · Low</option>
              <option value={5}>5 · Someday</option>
            </Select>
          </PosterField>
          <PosterField label="Home card shows">
            <Select
              value={draft.widgetMode}
              onChange={(event) => edit({ widgetMode: event.target.value as GoalWidgetMode })}
              aria-label="Home card shows"
            >
              <option value="next-milestone">The next step</option>
              <option value="final-goal">The goal itself</option>
            </Select>
          </PosterField>
        </div>
      </Panel>

      {/* The roadmap */}
      <Panel className="space-y-3">
        {/* How a roadmap works, said once — while it is empty; after that the steps speak for themselves. */}
        <SectionHeader
          title="Roadmap"
          description={steps.length === 0 ? 'Break the goal into steps, and any step into smaller ones.' : undefined}
        />
        <StepList goalId={goal.id} steps={steps} editable onChanged={goalsChanged} />
      </Panel>

      <LinkedItemsPanel module="goals" type="goal" id={goal.id} />
    </div>
  )
}
