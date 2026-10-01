import { useState } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { Tabs } from '@/design/components'
import { QuickCapture } from '../components/QuickCapture'

const tabs = [
  { id: 'inbox', label: 'Inbox', segment: '' },
  { id: 'all', label: 'All Ideas', segment: 'all' },
  { id: 'collections', label: 'Collections', segment: 'collections' },
  { id: 'favorites', label: 'Favorites', segment: 'favorites' },
  { id: 'completed', label: 'Completed', segment: 'completed' },
  { id: 'archived', label: 'Archived', segment: 'archived' },
]

export interface IdeasOutletContext {
  /** Bumps whenever quick capture saves; views use it to refresh. */
  capturedAt: number
}

export function useIdeasOutletContext(): IdeasOutletContext {
  return useOutletContext<IdeasOutletContext>()
}

/** Shared frame for all Ideas list views: capture bar + view tabs. */
export function IdeasLayout() {
  const base = useModuleBasePath('ideas')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [capturedAt, setCapturedAt] = useState(0)

  const segment = pathname.slice(base.length).split('/').filter(Boolean)[0] ?? ''
  const activeId = tabs.find((tab) => tab.segment === segment)?.id ?? 'inbox'

  function handleCaptured() {
    setCapturedAt(Date.now())
    if (activeId !== 'inbox') navigate(base, { state: HOME_STATE })
  }

  return (
    <div className="space-y-5">
      <QuickCapture onCaptured={handleCaptured} />
      <Tabs
        items={tabs}
        activeId={activeId}
        accent="var(--color-ideas)"
        onSelect={(id) => {
          const tab = tabs.find((candidate) => candidate.id === id)
          navigate(tab?.segment ? `${base}/${tab.segment}` : base, { state: { home: !tab?.segment } })
        }}
      />
      <Outlet context={{ capturedAt } satisfies IdeasOutletContext} />
    </div>
  )
}
