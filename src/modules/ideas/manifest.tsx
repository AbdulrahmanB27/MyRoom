import { Lightbulb } from 'lucide-react'
import type { ModuleManifest } from '@/core/types'
import { IdeasInsight, IdeasStat } from './insight/IdeasInsight'
import { createIdeasService } from './services/ideas.service'
import { ideasSettings } from './settings'
import { IDEA_COLLECTIONS_COLLECTION, IDEAS_COLLECTION } from './schema'
import { IdeasFullView } from './views/IdeasFullView'
import { IdeasModule } from './views/IdeasModule'
import { IdeasWidget } from './widget/IdeasWidget'
import type { Idea } from './schema'

const toItemRef = (idea: Idea) => ({
  id: idea.id,
  type: 'idea',
  title: idea.title,
  subtitle: idea.category || idea.quickNote || undefined,
  path: `idea/${idea.id}`,
})

export const ideasManifest: ModuleManifest = {
  id: 'ideas',
  name: 'Ideas',
  version: '0.3.0',
  description: 'Capture sparks before they fade.',
  icon: Lightbulb,
  accentColor: 'var(--color-ideas)',
  category: 'capture',
  supportsStandalone: true,
  supportsHub: true,
  basePath: 'ideas',
  collections: [IDEAS_COLLECTION, IDEA_COLLECTIONS_COLLECTION],
  navItems: [
    { id: 'inbox', label: 'Inbox', path: '' },
    { id: 'all', label: 'All', path: 'all' },
    // Folders keep the old 'collections' id and path: links and settings still reach them.
    { id: 'collections', label: 'Folders', path: 'collections' },
    { id: 'favorites', label: 'Starred', path: 'favorites' },
    { id: 'completed', label: 'Completed', path: 'completed' },
    { id: 'archived', label: 'Archived', path: 'archived' },
  ],
  fullView: { Component: IdeasFullView },
  View: IdeasModule,
  widget: {
    title: 'Ideas',
    size: 'medium',
    roomSlot: 'file-cabinet',
    Component: IdeasWidget,
  },
  insight: {
    title: 'Ideas, last twelve weeks',
    Component: IdeasInsight,
    Stat: IdeasStat,
  },
  settings: ideasSettings,
  capabilities: {
    async search(storage, text) {
      const service = createIdeasService(storage)
      const [open, completed] = await Promise.all([
        service.listIdeas({ view: 'all', search: text }),
        service.listIdeas({ view: 'completed', search: text }),
      ])
      return [...open, ...completed].map(toItemRef)
    },
    async resolveItem(storage, _type, id) {
      const idea = await createIdeasService(storage).getIdea(id)
      return idea && !idea.archived ? toItemRef(idea) : undefined
    },
    quickAdd: {
      placeholder: 'Capture an idea…',
      async add(storage, text) {
        await createIdeasService(storage).captureIdea({ text })
      },
    },
    /** The card box hints when the inbox needs sorting; silent when clear. */
    async roomCard(storage) {
      const { inboxCount } = await createIdeasService(storage).getOverview()
      if (inboxCount === 0) return undefined
      return { text: `${inboxCount} ${inboxCount === 1 ? 'idea' : 'ideas'} to sort` }
    },
    /** Every idea still open: what is in the box. */
    async roomCount(storage) {
      const { openCount } = await createIdeasService(storage).getOverview()
      return { count: openCount, label: openCount === 1 ? 'Idea' : 'Ideas' }
    },
  },
}
