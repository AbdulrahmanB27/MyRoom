import { useState } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { Tabs } from '@/design/components'
import { QuickAddTask } from '../components/QuickAddTask'

const tabs = [
  { id: 'inbox', label: 'Inbox', segment: '' },
  { id: 'today', label: 'Today', segment: 'today' },
  { id: 'projects', label: 'Projects', segment: 'projects' },
  { id: 'all', label: 'All Tasks', segment: 'all' },
  { id: 'completed', label: 'Completed', segment: 'completed' },
  { id: 'archived', label: 'Archived', segment: 'archived' },
]

export interface TasksOutletContext {
  capturedAt: number
}

export function useTasksOutletContext(): TasksOutletContext {
  return useOutletContext<TasksOutletContext>()
}

export function TasksLayout() {
  const base = useModuleBasePath('tasks')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [capturedAt, setCapturedAt] = useState(0)

  const segment = pathname.slice(base.length).split('/').filter(Boolean)[0] ?? ''
  const activeId = tabs.find((tab) => tab.segment === segment)?.id ?? 'inbox'

  function handleCaptured() {
    setCapturedAt(Date.now())
    if (activeId !== 'inbox') navigate(base)
  }

  return (
    <div className="space-y-5">
      <QuickAddTask onCaptured={handleCaptured} />
      <Tabs
        items={tabs}
        activeId={activeId}
        accent="var(--color-tasks)"
        onSelect={(id) => {
          const tab = tabs.find((candidate) => candidate.id === id)
          navigate(tab?.segment ? `${base}/${tab.segment}` : base)
        }}
      />
      <Outlet context={{ capturedAt } satisfies TasksOutletContext} />
    </div>
  )
}
