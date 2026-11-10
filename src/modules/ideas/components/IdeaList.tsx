import { Folder, Lightbulb } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { EmptyState, FolderGroup, LoadingState } from '@/design/components'
import { useFolders } from '../hooks/useIdeas'
import { IdeaCard } from './IdeaCard'
import type { FolderChoice } from './FolderMenu'
import { folderColor } from './menu'
import type { Idea } from '../schema'

export interface IdeaListProps {
  ideas: Idea[] | undefined
  onChanged: () => void
  emptyTitle: string
  emptyDescription: string
  /** A way out of the empty state (clearing a search that found nothing). */
  emptyAction?: ReactNode
  showStatus?: boolean
  cardActions?: (idea: Idea) => ReactNode
  onStarToggled?: (idea: Idea) => void
  /**
   * Shown in its folders — one FolderGroup each, by name, "No folder" last — under this list's name
   * ('inbox'), which keys each folder's folded state on this device. Flat without one. Within a folder
   * the list keeps its own order.
   */
  groupedAs?: string
  /** Opens every folder while a search or filter is on: what it found is never folded away. */
  expandAll?: boolean
  /** One folder's own list (its page): its rows leave the folder chip off. */
  inFolder?: boolean
  /** Rows get the "⋯" menu — move to a folder, delete (default). Archived has its own actions instead. */
  menu?: boolean
}

export function IdeaList({
  ideas,
  onChanged,
  emptyTitle,
  emptyDescription,
  emptyAction,
  showStatus,
  cardActions,
  onStarToggled,
  groupedAs,
  expandAll = false,
  inFolder = false,
  menu = true,
}: IdeaListProps) {
  const folders = useFolders()
  const choices = useMemo<FolderChoice[]>(
    () => (folders ?? []).map((folder) => ({ id: folder.id, name: folder.name, color: folder.color })),
    [folders],
  )
  // Folded by hand during a search: a search opens every folder, and a click still folds one.
  const [shut, setShut] = useState<string[]>([])
  const [searching, setSearching] = useState(expandAll)
  if (searching !== expandAll) {
    setSearching(expandAll)
    setShut([])
  }

  // Grouped, the folders are needed before anything is placed: never everything under "No folder" first.
  if (ideas === undefined || (groupedAs && folders === undefined)) return <LoadingState />
  if (ideas.length === 0) {
    return (
      <EmptyState
        icon={Lightbulb}
        accent="var(--color-ideas)"
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    )
  }

  // A folder that is gone is no folder: its ideas read as unfiled.
  const known = new Map(choices.map((choice) => [choice.id, choice]))
  const rows = { onChanged, showStatus, cardActions, onStarToggled, folders: menu ? choices : undefined }
  if (!groupedAs) {
    return <IdeaRows {...rows} ideas={ideas} folderOf={(idea) => (inFolder ? undefined : known.get(idea.collectionId ?? ''))} />
  }

  const byFolder = new Map<string, Idea[]>()
  for (const idea of ideas) {
    const id = idea.collectionId && known.has(idea.collectionId) ? idea.collectionId : ''
    byFolder.set(id, [...(byFolder.get(id) ?? []), idea])
  }
  const sections: FolderChoice[] = [
    ...choices.filter((choice) => byFolder.has(choice.id)),
    ...(byFolder.has('') ? [{ id: '', name: 'No folder' }] : []),
  ]
  return (
    <div className="space-y-2">
      {sections.map((section) => {
        const own = byFolder.get(section.id) ?? []
        const key = section.id || 'none'
        return (
          <FolderGroup
            key={key}
            name={section.name}
            color={section.id ? folderColor(section.color) : undefined}
            icon={section.id ? undefined : Folder}
            count={own.length}
            storageKey={`ideas.folder.${groupedAs}.${key}`}
            {...(expandAll && {
              open: !shut.includes(key),
              onOpenChange: (open: boolean) => setShut(open ? shut.filter((id) => id !== key) : [...shut, key]),
            })}
          >
            <div className="pt-1 pb-3">
              <IdeaRows {...rows} ideas={own} folderOf={() => undefined} />
            </div>
          </FolderGroup>
        )
      })}
    </div>
  )
}

/** The rows of a list, or of one folder in it. */
function IdeaRows({
  ideas,
  onChanged,
  showStatus,
  cardActions,
  onStarToggled,
  folders,
  folderOf,
}: {
  ideas: Idea[]
  onChanged: () => void
  showStatus?: boolean
  cardActions?: (idea: Idea) => ReactNode
  onStarToggled?: (idea: Idea) => void
  folders?: FolderChoice[]
  folderOf: (idea: Idea) => FolderChoice | undefined
}) {
  return (
    <div className="space-y-2">
      {ideas.map((idea) => (
        <IdeaCard
          key={idea.id}
          idea={idea}
          onChanged={onChanged}
          showStatus={showStatus}
          folder={folderOf(idea)}
          folders={folders}
          actions={cardActions?.(idea)}
          onStarToggled={onStarToggled}
        />
      ))}
    </div>
  )
}
