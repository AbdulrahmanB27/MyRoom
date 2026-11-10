import { useState } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { Tabs } from '@/design/components'
import { QuickCapture } from '../components/QuickCapture'

// The starred view keeps its old 'favorites' id and path, and Folders the old 'collections' ones, so links
// and the 'Opens on' setting still work.
const tabs = [
  { id: 'inbox', label: 'Inbox', segment: '' },
  { id: 'all', label: 'All', segment: 'all' },
  { id: 'collections', label: 'Folders', segment: 'collections' },
  { id: 'favorites', label: 'Starred', segment: 'favorites' },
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

  const [segment = '', folderId] = pathname.slice(base.length).split('/').filter(Boolean)
  const activeId = tabs.find((tab) => tab.segment === segment)?.id ?? 'inbox'
  // On a folder's page a capture files into that folder, and stays there to show it.
  const inFolder = segment === 'collections' ? folderId : undefined

  function handleCaptured() {
    setCapturedAt(Date.now())
    if (activeId !== 'inbox' && !inFolder) navigate(base, { state: HOME_STATE })
  }

  return (
    <div className="space-y-6">
      <QuickCapture collectionId={inFolder} onCaptured={handleCaptured} />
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
