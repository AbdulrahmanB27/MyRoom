import { IdeaList } from '../components/IdeaList'
import { useIdeasList } from '../hooks/useIdeas'

export function IdeasFavoritesView() {
  const { ideas, refresh } = useIdeasList({ view: 'favorites', sort: 'updated' })
  return (
    <IdeaList
      ideas={ideas}
      onChanged={refresh}
      showStatus
      emptyTitle="No pinned ideas"
      emptyDescription="Pin your most valuable ideas to keep them visible here."
    />
  )
}
