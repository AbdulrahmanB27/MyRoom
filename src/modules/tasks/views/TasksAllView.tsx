import { useRef, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { SearchInput } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { GroupToggle } from '../components/GroupToggle'
import { TaskFilters, type TaskFilterValue } from '../components/TaskFilters'
import { TaskList } from '../components/TaskList'
import { useFolderGrouping, useFolders, useTasksList, useTasksService } from '../hooks/useTasks'

/** Every open task, Today and Later together: the place to search and filter — in folders, if you like. */
export function TasksAllView() {
  const service = useTasksService()
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  useShortcut('/', () => searchRef.current?.focus(), { label: 'Search tasks', scope: 'view' })
  const [filters, setFilters] = useState<TaskFilterValue>({
    when: '',
    priority: 0,
    projectId: '',
    tag: '',
    sort: 'priority',
  })
  const [grouped, setGrouped] = useFolderGrouping('all')

  const projects = useFolders() ?? []
  const tags = useAsyncValue(() => service.listTags(), [service]) ?? []

  const { tasks, refresh } = useTasksList({
    view: 'all',
    search: search || undefined,
    when: filters.when || undefined,
    priority: filters.priority || undefined,
    projectId: filters.projectId || undefined,
    tag: filters.tag || undefined,
    sort: filters.sort,
  })

  const filtering = Boolean(search || filters.when || filters.priority || filters.projectId || filters.tag)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <SearchInput
          ref={searchRef}
          aria-keyshortcuts={comboAria('/')}
          placeholder="Search tasks — title, description, tags"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="min-w-0 flex-1"
        />
        {grouped !== undefined && <GroupToggle value={grouped} onChange={setGrouped} />}
      </div>
      <TaskFilters projects={projects} tags={tags} value={filters} onChange={setFilters} />
      {grouped !== undefined && (
        <TaskList
          tasks={tasks}
          onChanged={refresh}
          showLater
          // Only "My order" can be dragged — a filtered few trade places among themselves.
          reorderable={filters.sort === 'manual'}
          groupedAs={grouped ? 'all' : undefined}
          expandAll={filtering}
          emptyTitle={filtering ? 'No tasks match' : 'No open tasks'}
          emptyDescription={
            filtering ? 'Try a different search or clear the filters.' : 'Tasks on Today and Later show up here.'
          }
        />
      )}
    </div>
  )
}
