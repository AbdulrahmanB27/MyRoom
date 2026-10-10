import { Star } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatDate } from '@/core/utils/formatDate'
import { Card, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { useIdeasService } from '../hooks/useIdeas'
import { IdeaStatusBadge } from './IdeaStatusBadge'
import type { Idea } from '../schema'

export interface IdeaCardProps {
  idea: Idea
  onChanged: () => void
  /** Show the status badge (useful in mixed lists like All). */
  showStatus?: boolean
  /** Extra view-specific actions rendered on the right. */
  actions?: ReactNode
}

export function IdeaCard({ idea, onChanged, showStatus = false, actions }: IdeaCardProps) {
  const navigate = useNavigate()
  const base = useModuleBasePath('ideas')
  const service = useIdeasService()
  const excerpt = idea.quickNote.trim() || idea.details.trim()

  async function togglePin(event: React.MouseEvent) {
    event.stopPropagation()
    await service.togglePinned(idea.id)
    onChanged()
  }

  return (
    <Card
      interactive
      role="button"
      tabIndex={0}
      onClick={() => navigate(`${base}/idea/${idea.id}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) navigate(`${base}/idea/${idea.id}`)
      }}
      className="cursor-pointer p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{idea.title}</h3>
          {excerpt && <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{excerpt}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
          {actions}
          <button
            type="button"
            aria-label={idea.pinned ? 'Unpin idea' : 'Pin idea'}
            data-tip={idea.pinned ? 'Unpin' : 'Pin — keeps it at the top'} data-tip-align="end"
            onClick={togglePin}
            className={cn(
              'flex size-8 items-center justify-center rounded-control transition-colors duration-150 hover:bg-surface-2',
              idea.pinned ? 'text-[color:var(--color-ideas)]' : 'text-ink-soft/60',
            )}
          >
            <Star className="size-4" fill={idea.pinned ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {showStatus && <IdeaStatusBadge idea={idea} />}
        {idea.category && <Tag accent="var(--color-ideas)">{idea.category}</Tag>}
        {idea.tags.slice(0, 3).map((tag) => (
          <Tag key={tag}>{tag}</Tag>
        ))}
        {idea.tags.length > 3 && <Tag>+{idea.tags.length - 3}</Tag>}
        <span className="ml-auto text-xs text-ink-soft/70">{formatDate(idea.createdAt)}</span>
      </div>
    </Card>
  )
}
