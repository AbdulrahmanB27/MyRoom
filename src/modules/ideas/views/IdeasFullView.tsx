import { ArrowUpRight } from 'lucide-react'
import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatDate } from '@/core/utils/formatDate'
import { IconButton, LoadingState, Panel, SummaryList, TitledPanel } from '@/design/components'
import { useFillHeight } from '@/design/hooks'
import { IdeasNumbers, IdeasWeeksChart } from '../insight/IdeasInsight'
import { capturedInTwelveWeeks } from '../insight/numbers'
import { useFolders, useIdeasInsight, useIdeasList } from '../hooks/useIdeas'
import { IdeasFavoritesView } from './IdeasFavoritesView'
import { IdeasInboxView } from './IdeasInboxView'
import type { Idea } from '../schema'

/** Below this the page scrolls as a whole rather than squeezing its lists. */
const MIN_HEIGHT = 560
const ideasWord = (count: number) => (count === 1 ? '1 idea' : `${count} ideas`)

/**
 * Ideas full screen (the manifest's fullView): the module's own dashboard.
 * The numbers lead, over the Inbox, with twelve weeks of captures beside
 * them. The Inbox to triage is the big list, Starred beside it, and the
 * rail holds what is in progress and the folders at a glance. Each list
 * scrolls on its own, the page fills the screen, and everything works as on
 * its own tab — activate, archive, star, a folder.
 */
export function IdeasFullView() {
  const ref = useRef<HTMLDivElement>(null)
  const height = useFillHeight(ref, MIN_HEIGHT)
  const insight = useIdeasInsight()
  // Every idea still in play, once, for what is in progress and the folders' counts.
  const { ideas: open } = useIdeasList({ view: 'all', sort: 'updated' })
  const captured = insight && capturedInTwelveWeeks(insight)

  return (
    <div ref={ref} style={{ height }} className="grid grid-cols-12 grid-rows-[auto_minmax(0,1fr)] gap-5">
      {/* One band on the page's own columns: the numbers over the Inbox, the weeks over Starred and the rail. */}
      <Panel className="col-span-12 grid grid-cols-subgrid items-center">
        <div className="col-span-5 min-w-0">
          {insight ? <IdeasNumbers insight={insight} className="grid-cols-3" /> : <LoadingState />}
        </div>
        <section
          aria-label="Captured each week"
          className="relative col-span-7 min-w-0 before:absolute before:inset-y-0 before:-left-2.5 before:w-px before:bg-line"
        >
          <p className="mb-2 flex items-baseline gap-2 pl-1">
            <span className="text-sm font-semibold">Captured each week</span>
            {captured !== undefined && captured > 0 && (
              <span className="text-xs text-ink-soft">{ideasWord(captured)} in twelve weeks</span>
            )}
          </p>
          {insight && captured ? (
            <IdeasWeeksChart insight={insight} height={56} />
          ) : (
            insight && <p className="pl-1 text-sm text-ink-soft">Jot an idea down and its week fills in here.</p>
          )}
        </section>
      </Panel>
      <div className="col-span-5 min-h-0">
        <IdeasInboxView column />
      </div>
      <div className="col-span-4 min-h-0">
        <IdeasFavoritesView column />
      </div>
      <div className="col-span-3 flex min-h-0 flex-col gap-5">
        <InProgress ideas={open} />
        <FoldersPanel ideas={open} />
      </div>
    </div>
  )
}

/** The ideas being worked on (Active), last touched first: one click back into each. */
function InProgress({ ideas }: { ideas: Idea[] | undefined }) {
  const navigate = useNavigate()
  const base = useModuleBasePath('ideas')
  const folders = useFolders()
  const active = ideas?.filter((idea) => idea.status === 'active')
  const colorOf = new Map((folders ?? []).map((folder) => [folder.id, folder.color]))
  return (
    <TitledPanel
      title="In progress"
      note={active && active.length > 0 ? active.length : undefined}
      fill
      className="flex-1"
      actions={
        <IconButton size="sm" label="Open All" tipAlign="end" onClick={() => navigate(`${base}/all`)}>
          <ArrowUpRight className="size-4" />
        </IconButton>
      }
    >
      {active === undefined ? (
        <LoadingState />
      ) : active.length === 0 ? (
        <p className="text-sm text-ink-soft">Nothing active. Activate an idea from the Inbox when you start on it.</p>
      ) : (
        <SummaryList
          items={active.map((idea) => ({
            id: idea.id,
            name: idea.title,
            color: idea.collectionId ? colorOf.get(idea.collectionId) : undefined,
            meta: formatDate(idea.updatedAt),
          }))}
          onOpen={(id) => navigate(`${base}/idea/${id}`)}
        />
      )}
    </TitledPanel>
  )
}

/** The folders at a glance: how many ideas each holds still in play, one click into its page. */
function FoldersPanel({ ideas }: { ideas: Idea[] | undefined }) {
  const navigate = useNavigate()
  const base = useModuleBasePath('ideas')
  const folders = useFolders()
  return (
    <TitledPanel
      title="Folders"
      note={folders && folders.length > 0 ? folders.length : undefined}
      fill
      // As tall as its folders, half the rail at most: what is in progress takes the rest.
      className="max-h-[50%] flex-none"
      actions={
        <IconButton size="sm" label="Open Folders" tipAlign="end" onClick={() => navigate(`${base}/collections`)}>
          <ArrowUpRight className="size-4" />
        </IconButton>
      }
    >
      {folders === undefined || ideas === undefined ? (
        <LoadingState />
      ) : folders.length === 0 ? (
        <p className="text-sm text-ink-soft">
          None yet. Folders keep related ideas together — a project, a hobby; make one under Folders.
        </p>
      ) : (
        <SummaryList
          items={folders.map((folder) => {
            const own = ideas.filter((idea) => idea.collectionId === folder.id).length
            return { id: folder.id, name: folder.name, color: folder.color, meta: own === 0 ? 'empty' : ideasWord(own) }
          })}
          onOpen={(id) => navigate(`${base}/collections/${id}`)}
        />
      )}
    </TitledPanel>
  )
}
