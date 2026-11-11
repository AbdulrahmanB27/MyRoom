import { Folder, ListTodo } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { todayKey } from '@/core/utils/dates'
import { EmptyState, FolderGroup, LoadingState, ReorderGrip, type FolderChoice, folderColor } from '@/design/components'
import { useDragReorder } from '@/design/useDragReorder'
import { useFolders, useTasksService } from '../hooks/useTasks'
import { isOverdue } from '../services/tasks.service'
import { TaskCard } from './TaskCard'
import type { Task } from '../schema'

export interface TaskListProps {
  tasks: Task[] | undefined
  onChanged: () => void
  emptyTitle: string
  emptyDescription: string
  showLater?: boolean
  cardActions?: (task: Task) => ReactNode
  /** The list is in "My order": cards get grips and a drop reorders (reorderTasks). Never on a sorted list. */
  reorderable?: boolean
  /**
   * Shown in its folders — one FolderGroup each, by name, "No folder" last — under this list's name
   * ('today'), which keys each folder's folded state on this device. Flat without one.
   */
  groupedAs?: string
  /** Opens every folder while a search or filter is on: what it found is never folded away. */
  expandAll?: boolean
  /** One folder's own list (its page): its rows leave the folder chip off. */
  inFolder?: boolean
  /** Rows get the "⋯" menu — move to a folder, delete (default). Archived has its own actions instead. */
  menu?: boolean
}

export function TaskList({
  tasks,
  onChanged,
  emptyTitle,
  emptyDescription,
  showLater,
  cardActions,
  reorderable = false,
  groupedAs,
  expandAll = false,
  inFolder = false,
  menu = true,
}: TaskListProps) {
  const folders = useFolders()
  const choices = useMemo<FolderChoice[]>(
    () => (folders ?? []).map((folder) => ({ id: folder.id, name: folder.title, color: folder.color })),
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
  if (tasks === undefined || (groupedAs && folders === undefined)) return <LoadingState />
  if (tasks.length === 0) {
    return (
      <EmptyState icon={ListTodo} accent="var(--color-tasks)" title={emptyTitle} description={emptyDescription} />
    )
  }

  // A folder that is gone or archived is no folder: its tasks read as unfiled.
  const known = new Map(choices.map((choice) => [choice.id, choice]))
  const rows = { onChanged, showLater, cardActions, reorderable, folders: menu ? choices : undefined }
  if (!groupedAs) {
    return <TaskRows {...rows} tasks={tasks} folderOf={(task) => (inFolder ? undefined : known.get(task.projectId ?? ''))} />
  }

  const byFolder = new Map<string, Task[]>()
  for (const task of tasks) {
    const id = task.projectId && known.has(task.projectId) ? task.projectId : ''
    byFolder.set(id, [...(byFolder.get(id) ?? []), task])
  }
  const sections: FolderChoice[] = [
    ...choices.filter((choice) => byFolder.has(choice.id)),
    ...(byFolder.has('') ? [{ id: '', name: 'No folder' }] : []),
  ]
  const today = todayKey()
  return (
    <div className="space-y-2">
      {sections.map((section) => {
        const own = byFolder.get(section.id) ?? []
        const key = section.id || 'none'
        // Said on the header, so a folded folder never hides work that slipped.
        const overdue = own.filter((task) => isOverdue(task, today)).length
        return (
          <FolderGroup
            key={key}
            name={section.name}
            color={section.id ? folderColor(section.color) : undefined}
            icon={section.id ? undefined : Folder}
            count={own.length}
            alert={overdue > 0 ? `${overdue} overdue` : undefined}
            storageKey={`tasks.folder.${groupedAs}.${key}`}
            {...(expandAll && {
              open: !shut.includes(key),
              onOpenChange: (open: boolean) => setShut(open ? shut.filter((id) => id !== key) : [...shut, key]),
            })}
          >
            <div className="pt-1 pb-3">
              <TaskRows {...rows} tasks={own} folderOf={() => undefined} />
            </div>
          </FolderGroup>
        )
      })}
    </div>
  )
}

/** The rows of a list, or of one folder in it — each its own drag, since a drop only trades its own places. */
function TaskRows({
  tasks,
  onChanged,
  showLater,
  cardActions,
  reorderable,
  folders,
  folderOf,
}: {
  tasks: Task[]
  onChanged: () => void
  showLater?: boolean
  cardActions?: (task: Task) => ReactNode
  reorderable: boolean
  folders?: FolderChoice[]
  folderOf: (task: Task) => FolderChoice | undefined
}) {
  const service = useTasksService()
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const { order, itemProps, handleProps } = useDragReorder({
    ids: tasks.map((task) => task.id),
    disabled: !reorderable,
    onReorder: async (ids) => {
      await service.reorderTasks(ids)
      onChanged()
    },
  })
  return (
    <div className="space-y-2">
      {order.map((id) => {
        const task = byId.get(id)
        if (!task) return null
        return (
          <TaskCard
            key={id}
            task={task}
            onChanged={onChanged}
            showLater={showLater}
            folder={folderOf(task)}
            folders={folders}
            actions={cardActions?.(task)}
            item={reorderable ? itemProps(id) : undefined}
            grip={reorderable && <ReorderGrip name={task.title} className="-mx-1.5 h-5.5 w-5" {...handleProps(id)} />}
          />
        )
      })}
    </div>
  )
}
