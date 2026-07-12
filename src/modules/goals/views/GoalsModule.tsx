import { Navigate, Route, Routes } from 'react-router-dom'
import { DefaultViewRoute } from '@/core/settings/DefaultViewRoute'
import { goalsSettingsDefaults, goalsViewPaths } from '../settings'
import { GoalDetailView } from './GoalDetailView'
import { GoalsActiveView } from './GoalsActiveView'
import { GoalsArchivedView } from './GoalsArchivedView'
import { GoalsCompletedView } from './GoalsCompletedView'
import { GoalsLayout } from './GoalsLayout'
import { GoalsRoadmapsView } from './GoalsRoadmapsView'

/** Module root; mounted by any shell at its base path. */
export function GoalsModule() {
  return (
    <Routes>
      <Route element={<GoalsLayout />}>
        <Route index element={<DefaultViewRoute moduleId="goals" defaults={goalsSettingsDefaults} pathsByView={goalsViewPaths} home={<GoalsActiveView />} />} />
        <Route path="roadmaps" element={<GoalsRoadmapsView />} />
        <Route path="completed" element={<GoalsCompletedView />} />
        <Route path="archived" element={<GoalsArchivedView />} />
      </Route>
      <Route path="goal/:goalId" element={<GoalDetailView />} />
      <Route path="*" element={<Navigate to="." replace />} />
    </Routes>
  )
}
