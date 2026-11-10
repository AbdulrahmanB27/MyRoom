import { Star } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatDate } from '@/core/utils/formatDate'
import { IconButton, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { useIdeasService } from '../hooks/useIdeas'
import { FolderMark, type FolderChoice } from './FolderMenu'
import { IdeaRowMenu } from './IdeaRowMenu'
import { IdeaStatusBadge } from './IdeaStatusBadge'
import type { Idea } from '../schema'

export interface IdeaCardProps {
  idea: Idea
  onChanged: () => void
  /** Show the status badge (useful in mixed lists like All). */
  showStatus?: boolean
  /** The folder's chip — left off where the list already says the folder (in its group, on its page). */
  folder?: FolderChoice
  /** The folders its "⋯" menu offers; without them the row has no menu (Archived has its own actions). */
  folders?: FolderChoice[]
  /** Extra view-specific actions rendered on the right. */
  actions?: ReactNode
  /** After the star toggles, with the idea as it now is (Starred offers an undo when one leaves). */
  onStarToggled?: (idea: Idea) => void
}

export function IdeaCard({ idea, onChanged, showStatus = false, folder, folders, actions, onStarToggled }: IdeaCardProps) {
  const navigate = useNavigate()
  const base = useModuleBasePath('ideas')
  const service = useIdeasService()
  const [menuOpen, setMenuOpen] = useState(false)
  const excerpt = idea.quickNote.trim() || idea.details.trim()
  const date = formatDate(idea.createdAt)
  // The chip row is drawn only when it has chips: a card with nothing but its date
  // carries the date beside the title instead, and stays one line tall (on a wide page).
  const badge = showStatus && (idea.archived || idea.status !== 'inbox')
  const chips = badge || Boolean(folder) || Boolean(idea.category) || idea.tags.length > 0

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
      <div
        className={cn(
          'grid grid-cols-1 gap-x-3 sm:grid-cols-[minmax(0,1fr)_auto]',
          // On a phone the title takes the whole width, the chips get a line of their own, and the date shares
          // the last line with the actions. From sm the actions sit beside the title and the chips (with the
          // date at their end) run under both.
          chips
            ? "[grid-template-areas:'main'_'meta'_'actions'] sm:[grid-template-areas:'main_actions'_'meta_meta']"
            : "[grid-template-areas:'main'_'actions'] sm:[grid-template-areas:'main_actions']",
        )}
      >
        <div className="min-w-0 [grid-area:main]">
          {/* A capture is often a whole sentence: two lines of it, never a clipped one. */}
          <h3 className="line-clamp-2 text-sm font-medium text-ink [overflow-wrap:anywhere]">{idea.title}</h3>
          {excerpt && <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{excerpt}</p>}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 [grid-area:actions] sm:mt-0 sm:justify-end sm:self-start">
          {/* With no chips to sit beside, the date rides beside the title instead of taking a row. */}
          <span className={cn('text-xs leading-5 text-ink-faint tabular-nums', chips && 'sm:hidden')}>{date}</span>
          {/* The negative margin centres the buttons on the line beside them without making the row taller.
              The menu's clicks come up through here too (a portal bubbles to its React parent): none may open
              the idea. */}
          <div
            className="-my-1.5 -mr-1.5 flex items-center gap-0.5 pointer-coarse:-my-2.5"
            onClick={(event) => event.stopPropagation()}
          >
            {actions}
            {/* Starring is for the ideas still in play — an archived one only gets restored or deleted. */}
            {!idea.archived && (
              <IconButton
                size="sm"
                label="Star idea"
                aria-pressed={idea.pinned}
                active={idea.pinned}
                accent="var(--color-ideas)"
                data-tip={idea.pinned ? 'Unstar' : 'Star — collects it under Starred'}
                tipAlign="end"
                onClick={toggleStar}
              >
                <Star className="size-4" fill={idea.pinned ? 'currentColor' : 'none'} />
              </IconButton>
            )}
            {folders && (
              <IdeaRowMenu idea={idea} folders={folders} open={menuOpen} onOpenChange={setMenuOpen} onChanged={onChanged} />
            )}
          </div>
        </div>
        {chips && (
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5 [grid-area:meta]">
            {showStatus && <IdeaStatusBadge idea={idea} />}
            {folder && (
              // A long folder name ends in an ellipsis rather than breaking inside its chip.
              <Tag className="min-w-0 max-w-full">
                <FolderMark color={folder.color} small />
                <span className="sr-only">Folder: </span>
                <span className="truncate">{folder.name}</span>
              </Tag>
            )}
            {idea.category && <Tag accent="var(--color-ideas)">{idea.category}</Tag>}
            {idea.tags.slice(0, 3).map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
            {idea.tags.length > 3 && <Tag>+{idea.tags.length - 3}</Tag>}
            <span className="ml-auto hidden text-xs text-ink-faint tabular-nums sm:inline">{date}</span>
          </div>
        )}
      </div>
    </div>
  )
}
