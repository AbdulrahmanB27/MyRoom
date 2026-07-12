import { Navigate, Route, Routes } from 'react-router-dom'
import { DefaultViewRoute } from '@/core/settings/DefaultViewRoute'
import { ideasSettingsDefaults, ideasViewPaths } from '../settings'
import { IdeaDetailView } from './IdeaDetailView'
import { IdeasAllView } from './IdeasAllView'
import { IdeasArchivedView } from './IdeasArchivedView'
import { IdeasCollectionsView } from './IdeasCollectionsView'
import { IdeasCompletedView } from './IdeasCompletedView'
import { IdeasFavoritesView } from './IdeasFavoritesView'
import { IdeasInboxView } from './IdeasInboxView'
import { IdeasLayout } from './IdeasLayout'

/**
 * Module root: owns all internal routing. Mounted by any shell at its
 * base path (/ideas standalone, /simple/ideas in the hub) — the module
 * neither knows nor cares which.
 */
export function IdeasModule() {
  return (
    <Routes>
      <Route element={<IdeasLayout />}>
        <Route
          index
          element={
            <DefaultViewRoute
              moduleId="ideas"
              defaults={ideasSettingsDefaults}
              pathsByView={ideasViewPaths}
              home={<IdeasInboxView />}
            />
          }
        />
        <Route path="all" element={<IdeasAllView />} />
        <Route path="collections" element={<IdeasCollectionsView />} />
        <Route path="collections/:collectionId" element={<IdeasCollectionsView />} />
        <Route path="favorites" element={<IdeasFavoritesView />} />
        <Route path="completed" element={<IdeasCompletedView />} />
        <Route path="archived" element={<IdeasArchivedView />} />
      </Route>
      <Route path="idea/:ideaId" element={<IdeaDetailView />} />
      <Route path="*" element={<Navigate to="." replace />} />
    </Routes>
  )
}
