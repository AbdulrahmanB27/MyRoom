import { Star } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatDate } from '@/core/utils/formatDate'
import { IconButton, Tag } from '@/design/components'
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
  /** After the star toggles, with the idea as it now is (Starred offers an undo when one leaves). */
  onStarToggled?: (idea: Idea) => void
}

export function IdeaCard({ idea, onChanged, showStatus = false, actions, onStarToggled }: IdeaCardProps) {
  const navigate = useNavigate()
  const base = useModuleBasePath('ideas')
  const service = useIdeasService()
  const excerpt = idea.quickNote.trim() || idea.details.trim()
  const date = formatDate(idea.createdAt)
  // The chip row is drawn only when it has chips: a card with nothing but its date
  // carries the date beside the title instead, and stays one line tall.
  const badge = showStatus && (idea.archived || idea.status !== 'inbox')
  const chips = badge || Boolean(idea.category) || idea.tags.length > 0

  async function toggleStar() {
    const updated = await service.togglePinned(idea.id)
    onChanged()
    onStarToggled?.(updated)
  }

  const open = () => navigate(`${base}/idea/${idea.id}`)

  return (
    // A list row, not a raised card: flat paper with a hairline that firms up on hover.
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        open()
      }}
      className="cursor-pointer rounded-panel border border-line bg-surface px-4 py-3 transition-colors duration-150 hover:border-line-strong"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {/* A capture is often a whole sentence: two lines of it, never a clipped one. */}
          <h3 className="line-clamp-2 text-sm font-medium text-ink [overflow-wrap:anywhere]">{idea.title}</h3>
          {excerpt && <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{excerpt}</p>}
          {/* On a phone the title needs the width; the date goes under it. */}
          {!chips && <p className="mt-0.5 text-xs text-ink-faint tabular-nums sm:hidden">{date}</p>}
        </div>
        {!chips && <span className="hidden shrink-0 text-xs leading-5 text-ink-faint tabular-nums sm:block">{date}</span>}
        {/* The negative margin centres the buttons on the title's first line without making the card taller. */}
        <div
          className="-my-1.5 -mr-1.5 flex shrink-0 items-center gap-0.5 pointer-coarse:-my-2.5"
          onClick={(event) => event.stopPropagation()}
        >
          {actions}
          <IconButton
            size="sm"
            label="Star idea"
            aria-pressed={idea.pinned}
            active={idea.pinned}
            accent="var(--color-ideas)"
            data-tip={idea.pinned ? 'Unstar' : 'Star — keeps it at the top'}
            tipAlign="end"
            onClick={toggleStar}
          >
            <Star className="size-4" fill={idea.pinned ? 'currentColor' : 'none'} />
          </IconButton>
        </div>
      </div>
      {chips && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {showStatus && <IdeaStatusBadge idea={idea} />}
          {idea.category && <Tag accent="var(--color-ideas)">{idea.category}</Tag>}
          {idea.tags.slice(0, 3).map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
          {idea.tags.length > 3 && <Tag>+{idea.tags.length - 3}</Tag>}
          <span className="ml-auto text-xs text-ink-faint tabular-nums">{date}</span>
        </div>
      )}
    </div>
  )
}
