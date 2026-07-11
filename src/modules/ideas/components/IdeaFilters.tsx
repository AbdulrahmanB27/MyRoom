import { Select } from '@/design/components'
import type { IdeaSort } from '../services/ideas.service'

export interface IdeaFilterValue {
  category: string
  tag: string
  sort: IdeaSort
}

export interface IdeaFiltersProps {
  categories: string[]
  tags: string[]
  value: IdeaFilterValue
  onChange: (value: IdeaFilterValue) => void
}

const sortLabels: Record<IdeaSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  updated: 'Recently updated',
  'pinned-first': 'Pinned first',
}

export function IdeaFilters({ categories, tags, value, onChange }: IdeaFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {categories.length > 0 && (
        <Select
          aria-label="Filter by category"
          value={value.category}
          onChange={(event) => onChange({ ...value, category: event.target.value })}
        >
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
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
          <option value="">All tags</option>
          {tags.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </Select>
      )}
      <Select
        aria-label="Sort ideas"
        value={value.sort}
        onChange={(event) => onChange({ ...value, sort: event.target.value as IdeaSort })}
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
