import { Archive, ArchiveRestore, ArrowLeft, Check, ChevronRight, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { formatShortDate } from '@/core/utils/dates'
import { useDraftedForm } from '@/core/drafts/useDraft'
import { Button, DraftNotice, Input, Panel, ProgressBar, SectionHeader, Select, Textarea } from '@/design/components'
import { useUnsavedEscape } from '@/design/keyboard'
import { StepList } from '../components/StepList'
import { useGoalsService } from '../hooks/useGoals'
import type { GoalWidgetMode } from '../schema'

interface Draft {
  title: string
  vision: string
  targetDate: string
  priority: number
  widgetMode: GoalWidgetMode
}

/** The goal poster: motivational up top, operational below. */
export function GoalDetailView() {
  const { goalId = '' } = useParams()
  const navigate = useNavigate()
  const base = useModuleBasePath('goals')
  const service = useGoalsService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)

  // undefined = loading, null = not found. A refresh keeps the page mounted (focus stays put on Ctrl+S).
  const detail = useAsyncValue(
    () => service.getGoalDetail(goalId).then((found) => found ?? null),
    [service, goalId, version],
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
    refresh()
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  // Esc goes back to the list like the Goals button does — an unsaved edit stays as a draft; Ctrl+S saves.
  useUnsavedEscape({ dirty, kept: true, onLeave: () => navigate(base), onSave: () => void save() })

  // Loading — and for the moment between the record arriving and its form filling in.
  if (detail === undefined || (detail && !draft)) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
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

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-1 md:p-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(base)}
          className="flex items-center gap-1.5 text-sm text-ink-soft transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="size-4" /> Goals
        </button>
        <div className="flex items-center gap-2">
          {goal.status === 'active' ? (
            <Button
              size="sm"
              onClick={async () => {
                await service.setGoalStatus(goal.id, 'completed')
                refresh()
              }}
            >
              <Check className="size-4" /> Mark completed
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={async () => {
                await service.setGoalStatus(goal.id, 'active')
                refresh()
              }}
            >
              <RotateCcw className="size-4" /> Reactivate
            </Button>
          )}
          {goal.archived ? (
            <Button
              size="sm"
              variant="ghost"
              data-tip="Back onto the lists"
              data-tip-align="end"
              onClick={async () => {
                await service.restoreGoal(goal.id)
                refresh()
              }}
            >
              <ArchiveRestore className="size-4" /> Restore
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              data-tip="Off the lists, never deleted — Archived has it if you want it back"
              data-tip-align="end"
              onClick={async () => {
                await service.archiveGoal(goal.id)
                navigate(base)
              }}
            >
              <Archive className="size-4" /> Archive
            </Button>
          )}
        </div>
      </div>

      {/* The poster */}
      <Panel className="space-y-4 py-8 text-center">
        <h2 className="font-display text-3xl tracking-wide text-balance">{goal.title}</h2>
        {goal.vision && <p className="mx-auto max-w-xl text-base text-ink-soft italic">{goal.vision}</p>}
        {stepCount > 0 && (
          <div className="mx-auto max-w-md space-y-2">
            <ProgressBar value={percent} max={100} accent="var(--color-goals)" label="Goal progress" />
            <p className="text-xs text-ink-soft tabular-nums">
              <span className="font-semibold text-ink">{percent}%</span> · {stepCount} step{stepCount === 1 ? '' : 's'}
              {goal.targetDate && ` · target ${formatShortDate(goal.targetDate)}`}
            </p>
          </div>
        )}
        {nextMilestone && (
          <p className="flex items-center justify-center gap-1 text-sm font-medium">
            <ChevronRight className="size-4" style={{ color: 'var(--color-goals)' }} />
            Next: {nextMilestone.title}
          </p>
        )}
      </Panel>

      {/* The roadmap */}
      <Panel className="space-y-3">
        <SectionHeader
          title="Roadmap"
          description="Ordered steps — break any of them down into sub-steps, as far as it takes. Check them off as you go."
        />
        <StepList goalId={goal.id} steps={steps} editable onChanged={refresh} />
      </Panel>

      {/* The editor */}
      <Panel className="space-y-4">
        <SectionHeader title="Edit goal" />
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">Title</span>
          <Input value={draft.title} onChange={(event) => edit({ title: event.target.value })} aria-label="Goal title" />
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">Vision — why it matters</span>
          <Textarea
            value={draft.vision}
            onChange={(event) => edit({ vision: event.target.value })}
            rows={3}
            placeholder="The picture of done, in a sentence or two"
            aria-label="Goal vision"
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-soft">Target date</span>
            <Input
              type="date"
              value={draft.targetDate}
              onChange={(event) => edit({ targetDate: event.target.value })}
              aria-label="Target date"
            />
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-soft">Priority</span>
            <Select value={draft.priority} onChange={(event) => edit({ priority: Number(event.target.value) })} aria-label="Priority">
              <option value={1}>1 — front of mind</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
              <option value={4}>4</option>
              <option value={5}>5 — someday</option>
            </Select>
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-soft">Widget shows</span>
            <Select
              value={draft.widgetMode}
              onChange={(event) => edit({ widgetMode: event.target.value as GoalWidgetMode })}
              aria-label="Widget display mode"
            >
              <option value="next-milestone">Next step</option>
              <option value="final-goal">Final goal</option>
            </Select>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <DraftNotice show={dirty} restored={restored} onDiscard={discard} />
            <Button variant="primary" disabled={!savable} onClick={save}>
              {saved ? <Check className="size-4" /> : null}
              {saved ? 'Saved' : 'Save'}
            </Button>
          </div>
        </div>
      </Panel>

      <LinkedItemsPanel module="goals" type="goal" id={goal.id} />
    </div>
  )
}
