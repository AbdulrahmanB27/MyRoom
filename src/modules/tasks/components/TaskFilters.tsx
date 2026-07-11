import { Select } from '@/design/components'
import { PRIORITY_LABELS, type TaskPriority, type TaskStatus } from '../schema'
import type { Project } from '../schema'
import type { TaskSort } from '../services/tasks.service'

export interface TaskFilterValue {
  status: TaskStatus | ''
  priority: TaskPriority | 0
  projectId: string
  tag: string
  sort: TaskSort
}

const sortLabels: Record<TaskSort, string> = {
  priority: 'By priority',
  due: 'By due date',
  newest: 'Newest first',
  oldest: 'Oldest first',
  updated: 'Recently updated',
}

export function TaskFilters({ projects, tags, value, onChange }: {
  projects: Project[]
  tags: string[]
  value: TaskFilterValue
  onChange: (value: TaskFilterValue) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label="Filter by status"
        value={value.status}
        onChange={(event) => onChange({ ...value, status: event.target.value as TaskFilterValue['status'] })}
      >
        <option value="">Any status</option>
        <option value="inbox">Inbox</option>
        <option value="planned">Planned</option>
        <option value="active">Active</option>
      </Select>
      <Select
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
        className="ml-auto"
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
