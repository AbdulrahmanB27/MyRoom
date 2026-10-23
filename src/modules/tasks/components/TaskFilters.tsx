import { Select } from '@/design/components'
import { cn } from '@/design/cn'
import { PRIORITY_LABELS, type TaskPriority } from '../schema'
import type { Project } from '../schema'
import type { TaskSort, TaskWhen } from '../services/tasks.service'

export interface TaskFilterValue {
  when: TaskWhen | ''
  priority: TaskPriority | 0
  projectId: string
  tag: string
  sort: TaskSort
}

const sortLabels: Record<TaskSort, string> = {
  priority: 'By priority',
  due: 'By date',
  newest: 'Newest first',
  oldest: 'Oldest first',
  updated: 'Recently updated',
  manual: 'My order',
}

const field = 'w-full min-w-0 sm:w-auto'

export function TaskFilters({ projects, tags, value, onChange }: {
  projects: Project[]
  tags: string[]
  value: TaskFilterValue
  onChange: (value: TaskFilterValue) => void
}) {
  // On a phone a tidy grid of full-width menus, two to a row (the sort takes a whole row when it is left
  // over); from sm up one row, the sort at the right.
  const count = 3 + (projects.length > 0 ? 1 : 0) + (tags.length > 0 ? 1 : 0)
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
      <Select
        className={field}
        aria-label="Filter by list"
        value={value.when}
        onChange={(event) => onChange({ ...value, when: event.target.value as TaskFilterValue['when'] })}
      >
        <option value="">Today or Later</option>
        <option value="today">Today</option>
        <option value="later">Later</option>
      </Select>
      <Select
        className={field}
        aria-label="Filter by priority"
        value={value.priority}
        onChange={(event) => onChange({ ...value, priority: Number(event.target.value) as TaskFilterValue['priority'] })}
      >
        <option value={0}>Any priority</option>
        {([1, 2, 3, 4, 5] as TaskPriority[]).map((priority) => (
          <option key={priority} value={priority}>
            {PRIORITY_LABELS[priority]}
          </option>
        ))}
      </Select>
      {projects.length > 0 && (
        <Select
          className={field}
          aria-label="Filter by project"
          value={value.projectId}
          onChange={(event) => onChange({ ...value, projectId: event.target.value })}
        >
          <option value="">Any project</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.title}
            </option>
          ))}
        </Select>
      )}
      {tags.length > 0 && (
        <Select
          className={field}
          aria-label="Filter by tag"
          value={value.tag}
          onChange={(event) => onChange({ ...value, tag: event.target.value })}
        >
          <option value="">Any tag</option>
          {tags.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </Select>
      )}
      <Select
        aria-label="Sort tasks"
        value={value.sort}
        onChange={(event) => onChange({ ...value, sort: event.target.value as TaskSort })}
        className={cn(field, 'sm:ml-auto', count % 2 === 1 && 'col-span-2')}
      >
        {Object.entries(sortLabels).map(([sort, label]) => (
          <option key={sort} value={sort}>
            {label}
          </option>
        ))}
      </Select>
    </div>
  )
}
