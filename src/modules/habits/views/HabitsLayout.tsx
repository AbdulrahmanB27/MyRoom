import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { Tabs } from '@/design/components'

const tabs = [
  { id: 'today', label: 'Today', segment: '' },
  { id: 'calendar', label: 'Calendar', segment: 'calendar' },
  { id: 'habits', label: 'Habits', segment: 'habits' },
  { id: 'trends', label: 'Trends', segment: 'trends' },
  { id: 'notes', label: 'Notes', segment: 'notes' },
]

export function HabitsLayout() {
  const base = useModuleBasePath('habits')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const segment = pathname.slice(base.length).split('/').filter(Boolean)[0] ?? ''
  // A past day's page hangs off the calendar, so the Calendar tab stays lit there.
  const activeId = segment === 'day' ? 'calendar' : (tabs.find((tab) => tab.segment === segment)?.id ?? 'today')

  return (
    <div className="space-y-6">
      <Tabs
        items={tabs}
        activeId={activeId}
        accent="var(--color-habits)"
        onSelect={(id) => {
          const tab = tabs.find((candidate) => candidate.id === id)
          navigate(tab?.segment ? `${base}/${tab.segment}` : base, { state: { home: !tab?.segment } })
        }}
      />
      <Outlet />
    </div>
  )
}
