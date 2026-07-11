import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { SearchInput } from '@/design/components'
import { TaskFilters, type TaskFilterValue } from '../components/TaskFilters'
import { TaskList } from '../components/TaskList'
import { useTasksList, useTasksService } from '../hooks/useTasks'

/** The master browsing and search experience for open work. */
export function TasksAllView() {
  const service = useTasksService()
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<TaskFilterValue>({
    status: '',
    priority: 0,
    projectId: '',
    tag: '',
    sort: 'priority',
  })

  const projects = useAsyncValue(() => service.listProjects(), [service]) ?? []
  const tags = useAsyncValue(() => service.listTags(), [service]) ?? []

  const { tasks, refresh } = useTasksList({
    view: 'all',
    search: search || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    projectId: filters.projectId || undefined,
    tag: filters.tag || undefined,
    sort: filters.sort,
  })

  const filtering = Boolean(search || filters.status || filters.priority || filters.projectId || filters.tag)

  return (
    <div className="space-y-4">
      <SearchInput
        placeholder="Search tasks — title, description, tags"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <TaskFilters projects={projects} tags={tags} value={filters} onChange={setFilters} />
      <TaskList
        tasks={tasks}
        onChanged={refresh}
        showStatus
        emptyTitle={filtering ? 'No tasks match' : 'No open tasks'}
        emptyDescription={
          filtering ? 'Try a different search or clear the filters.' : 'Captured tasks will show up here.'
        }
      />
    </div>
  )
}
