import { Check, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Input, Tabs } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { useGoalsService } from '../hooks/useGoals'

const tabs = [
  { id: 'active', label: 'Active Goals', segment: '' },
  { id: 'roadmaps', label: 'Roadmaps', segment: 'roadmaps' },
  { id: 'completed', label: 'Completed', segment: 'completed' },
  { id: 'archived', label: 'Archived', segment: 'archived' },
]

export interface GoalsOutletContext {
  createdAt: number
}

export function useGoalsOutletContext(): GoalsOutletContext {
  return useOutletContext<GoalsOutletContext>()
}

/** Shared frame: quick goal creation + view tabs. */
export function GoalsLayout() {
  const base = useModuleBasePath('goals')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const service = useGoalsService()
  // Typed and not created yet: kept if you leave.
  const [title, setTitle, clearTitle] = useDraftState('goals.new', '')
  const [flash, setFlash] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const [createdAt, setCreatedAt] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useShortcut('n', () => inputRef.current?.focus(), { label: 'New goal', scope: 'view' })

  const segment = pathname.slice(base.length).split('/').filter(Boolean)[0] ?? ''
  const activeId = tabs.find((tab) => tab.segment === segment)?.id ?? 'active'

  async function create() {
    if (!title.trim()) return
    clearTitle()
    await service.createGoal({ title }).catch((error: unknown) => {
      setTitle((current) => (current.trim() ? current : title))
      throw error
    })
    setFlash(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setFlash(false), 1500)
    setCreatedAt(Date.now())
    if (activeId !== 'active') navigate(base, { state: HOME_STATE })
  }

  return (
    <div className="space-y-5">
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void create()
        }}
      >
        <Input
          ref={inputRef}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Name a goal worth keeping on the wall"
          aria-label="New goal title"
          aria-keyshortcuts={comboAria('n')}
          autoComplete="off"
        />
        <Button type="submit" variant="primary" disabled={!title.trim()} className="shrink-0">
          {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
          {flash ? 'Created' : 'New goal'}
        </Button>
      </form>
      <Tabs
        items={tabs}
        activeId={activeId}
        accent="var(--color-goals)"
        onSelect={(id) => {
          const tab = tabs.find((candidate) => candidate.id === id)
          navigate(tab?.segment ? `${base}/${tab.segment}` : base, { state: { home: !tab?.segment } })
        }}
      />
      <Outlet context={{ createdAt } satisfies GoalsOutletContext} />
    </div>
  )
}
