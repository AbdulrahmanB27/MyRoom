import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { Tabs } from '@/design/components'
import { QuickAddTask } from '../components/QuickAddTask'
import type { TasksOutletContext } from '../hooks/useTasks'

/**
 * Every tab has its own segment — none points at the module root, which follows "Opens on". Folders keeps
 * the old 'projects' id and segment, so links and the setting still open it.
 */
const tabs = [
  { id: 'today', label: 'Today', segment: 'today' },
  { id: 'later', label: 'Later', segment: 'later' },
  { id: 'projects', label: 'Folders', segment: 'projects' },
  { id: 'all', label: 'All', segment: 'all' },
  { id: 'completed', label: 'Done', segment: 'completed' },
]

/** Segment → lit tab. Archived hangs off Done; the bare root only shows Today (an unknown "Opens on"). */
function tabFor(segment: string): string {
  if (segment === 'archived') return 'completed'
  return tabs.find((tab) => tab.segment === segment)?.id ?? 'today'
}

/**
 * Shared frame: quick add (follows the tab: Later adds to Later, everything else to Today; on a folder's
 * page it files into that folder) + view tabs.
 */
export function TasksLayout() {
  const base = useModuleBasePath('tasks')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [capturedAt, setCapturedAt] = useState(0)

  const [segment = '', folderId] = pathname.slice(base.length).split('/').filter(Boolean)
  const activeId = tabFor(segment)

  return (
    <div className="space-y-6">
      <QuickAddTask
        when={activeId === 'later' ? 'later' : 'today'}
        folderId={segment === 'projects' ? folderId : undefined}
        onCaptured={() => setCapturedAt(Date.now())}
      />
      <Tabs
        items={tabs}
        activeId={activeId}
        accent="var(--color-tasks)"
        onSelect={(id) => {
          const tab = tabs.find((candidate) => candidate.id === id)
          if (tab) navigate(`${base}/${tab.segment}`)
        }}
      />
      <Outlet context={{ capturedAt } satisfies TasksOutletContext} />
    </div>
  )
}
