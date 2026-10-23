import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { Tabs } from '@/design/components'

const tabs = [
  { id: 'day', label: 'Day', segment: '' },
  { id: 'week', label: 'Week', segment: 'week' },
  { id: 'ideal', label: 'Ideal', segment: 'ideal' },
  { id: 'balance', label: 'Balance', segment: 'balance' },
  { id: 'categories', label: 'Categories', segment: 'categories' },
]

/** Shared frame: the view tabs. Day detail routes keep the Day tab lit. */
export function ScheduleLayout() {
  const base = useModuleBasePath('schedule')
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const segment = pathname.slice(base.length).split('/').filter(Boolean)[0] ?? ''
  const activeId = segment === 'day' ? 'day' : (tabs.find((tab) => tab.segment === segment)?.id ?? 'day')

  return (
    <div className="space-y-6">
      <Tabs
        items={tabs}
        activeId={activeId}
        accent="var(--color-schedule)"
        onSelect={(id) => {
          const tab = tabs.find((candidate) => candidate.id === id)
          navigate(tab?.segment ? `${base}/${tab.segment}` : base, { state: { home: !tab?.segment } })
        }}
      />
      <Outlet />
    </div>
  )
}
