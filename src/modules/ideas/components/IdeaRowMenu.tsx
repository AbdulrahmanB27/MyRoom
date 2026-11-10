import { Ellipsis, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { IconButton } from '@/design/components'
import { cn } from '@/design/cn'
import { showToast } from '@/design/toasts'
import { ideasChanged, useIdeasService } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'
import { FolderMenu, type FolderChoice } from './FolderMenu'
import { confirmDeleteIdea, focusAnchor, menuItem } from './menu'
import type { Idea } from '../schema'

/**
 * An idea row's "⋯": move it to a folder (or a new one), or delete it.
 * `open` is the row's, so its menu button stays lit while the menu is up.
 */
export function IdeaRowMenu({ idea, folders, open, onOpenChange, onChanged }: {
  idea: Idea
  folders: FolderChoice[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged: () => void
}) {
  const service = useIdeasService()
  const anchorRef = useRef<HTMLSpanElement>(null)

  async function move(folderId: string) {
    const was = idea.collectionId ?? ''
    await service.updateIdea(idea.id, { collectionId: folderId || undefined })
    onChanged()
    const name = folders.find((folder) => folder.id === folderId)?.name
    showToast({
      message: name ? `Moved ${toastTitle(idea.title)} to ${name}` : `Took ${toastTitle(idea.title)} out of its folder`,
      action: {
        label: 'Undo',
        run: async () => {
          await service.updateIdea(idea.id, { collectionId: was || undefined })
          ideasChanged()
        },
      },
    })
  }

  async function remove() {
    onOpenChange(false)
    // Back on the button first, so the question hands focus back to it if the answer is no.
    focusAnchor(anchorRef.current)
    if (!(await confirmDeleteIdea(idea.title))) return
    await service.deleteIdea(idea.id)
    onChanged()
  }

  return (
    <span ref={anchorRef} className="inline-flex">
      <IconButton
        size="sm"
        label="Move to a folder or delete"
        tipAlign="end"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More for ${idea.title}`}
        onClick={() => onOpenChange(!open)}
      >
        <Ellipsis className="size-4" />
      </IconButton>
      <FolderMenu
        open={open}
        anchorRef={anchorRef}
        onClose={() => onOpenChange(false)}
        label={`More for ${idea.title}`}
        heading="Move to folder"
        folders={folders}
        current={idea.collectionId && folders.some((folder) => folder.id === idea.collectionId) ? idea.collectionId : ''}
        onPick={(id) => void move(id)}
        onCreate={async (name) => {
          const folder = await service.createCollection(name)
          ideasChanged()
          return folder.id
        }}
      >
        <button
          type="button"
          role="menuitem"
          data-menu-item=""
          onClick={() => void remove()}
          className={cn(menuItem, 'text-danger')}
        >
          <Trash2 aria-hidden className="size-4 shrink-0" />
          Delete…
        </button>
      </FolderMenu>
    </span>
  )
}
