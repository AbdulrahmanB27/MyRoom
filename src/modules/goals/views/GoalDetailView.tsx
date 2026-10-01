import { Archive, ArchiveRestore, ArrowLeft, Check, ChevronRight, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { formatShortDate } from '@/core/utils/dates'
import { Button, Input, Panel, ProgressBar, SectionHeader, Select, Textarea, UnsavedNotice } from '@/design/components'
import { keepTyped } from '@/core/utils/drafts'
import { useUnsavedEscape } from '@/design/keyboard'
import { MilestoneList } from '../components/MilestoneList'
import { useGoalsService } from '../hooks/useGoals'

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

  const [title, setTitle] = useState('')
  const [vision, setVision] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [priority, setPriority] = useState(3)
  const [widgetMode, setWidgetMode] = useState<'final-goal' | 'next-milestone'>('next-milestone')
  const [saved, setSaved] = useState(false)

  // What the last save sent: its reload keeps anything typed since (keepTyped).
  const sent = useRef<{ title: string; vision: string; targetDate: string }>(undefined)

  useEffect(() => {
    if (detail) {
      const snapshot = sent.current
      sent.current = undefined
      setTitle((current) => keepTyped(current, snapshot?.title, detail.goal.title))
      setVision((current) => keepTyped(current, snapshot?.vision, detail.goal.vision))
      setTargetDate((current) => keepTyped(current, snapshot?.targetDate, detail.goal.targetDate ?? ''))
      setPriority(detail.goal.priority)
      setWidgetMode(detail.goal.widgetMode)
    }
  }, [detail])

  const loaded = detail?.goal
  const dirty = Boolean(
    loaded &&
      (title !== loaded.title ||
        vision !== loaded.vision ||
        targetDate !== (loaded.targetDate ?? '') ||
        priority !== loaded.priority ||
        widgetMode !== loaded.widgetMode),
  )

  async function save() {
    if (!loaded || !dirty) return
    sent.current = { title, vision, targetDate }
    await service.updateGoal(loaded.id, {
      title,
      vision,
      targetDate: targetDate || undefined,
      priority,
      widgetMode,
    })
    refresh()
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  // Esc goes back to the list like the Goals button does; Ctrl+S saves.
  const confirming = useUnsavedEscape({ dirty, onLeave: () => navigate(base), onSave: () => void save() })

  if (detail === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (detail === null) {
    return (
      <div className="py-10 text-center text-sm text-ink-soft">
        This goal no longer exists.{' '}
        <Link to={base} className="underline underline-offset-4">
          Back to Goals
        </Link>
      </div>
    )
  }

  const { goal, milestones, doneCount, totalCount, nextMilestone } = detail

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
        {totalCount > 0 && (
          <div className="mx-auto max-w-md space-y-2">
            <ProgressBar value={doneCount} max={totalCount} accent="var(--color-goals)" />
            <p className="text-xs text-ink-soft tabular-nums">
              {doneCount} of {totalCount} milestones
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
        <SectionHeader title="Roadmap" description="Ordered steps. Check them off as you go." />
        <MilestoneList goalId={goal.id} milestones={milestones} editable onChanged={refresh} />
      </Panel>

      {/* The editor */}
      <Panel className="space-y-4">
        <SectionHeader title="Edit goal" />
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">Title</span>
          <Input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Goal title" />
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">Vision — why it matters</span>
          <Textarea
            value={vision}
            onChange={(event) => setVision(event.target.value)}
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
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
              aria-label="Target date"
            />
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-soft">Priority</span>
            <Select value={priority} onChange={(event) => setPriority(Number(event.target.value))} aria-label="Priority">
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
              value={widgetMode}
              onChange={(event) => setWidgetMode(event.target.value as typeof widgetMode)}
              aria-label="Widget display mode"
            >
              <option value="next-milestone">Next milestone</option>
              <option value="final-goal">Final goal</option>
            </Select>
          </div>
          <div className="relative ml-auto">
            <Button variant="primary" disabled={!dirty} onClick={save}>
              {saved ? <Check className="size-4" /> : null}
              {saved ? 'Saved' : 'Save'}
            </Button>
            <UnsavedNotice show={confirming} className="absolute right-0 bottom-full z-10 mb-2" />
          </div>
        </div>
      </Panel>

      <LinkedItemsPanel module="goals" type="goal" id={goal.id} />
    </div>
  )
}
